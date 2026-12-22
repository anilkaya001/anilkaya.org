import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as PAGES from "../shared/flows-pages.js";
import * as ROUTES from "../server/routes/flows-pages.js";
import { bootLux } from "./lib/lux-boot.mjs";
import { ROOT, loadMutated } from "./truth/mutants.mjs";
import { T, cardJudge, dayBody, judgedDay, newsBody, newsRow } from "./lib/judge-day.mjs";

let checks = 0;
const plain = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const ok = (value, why) => { checks++; assert.ok(value, why); };
const eq = (a, b, why) => { checks++; assert.deepEqual(plain(a), plain(b), why); };
const near = (a, b, why, e = 1e-9) => { checks++; assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${why}: ${a} against ${b}`); };
const js = (name) => readFileSync(path.join(ROOT, "assets/js", name), "utf8");

const KIT = (win) => { win.FlowsUI = Object.freeze({ ...win.FlowsUI, marketKit: Object.freeze({ view() {}, pair: () => null, trace() {}, open: (t) => "/flows/ticker/?t=" + t, phone: () => false }) }); };
const FILES = ["flows-lux-table.js", "flows-market-model.js", KIT, "flows-market-flow.js", "flows-story.js"];
const boot = (more = {}) => { const { "flows-lux.js": kit = [], ...rest } = more, { UI } = bootLux(kit, { files: FILES, more: rest }); return { UI, L: UI.lux, S: UI.story, W: UI.marketFlow, F: UI.F }; };

const OPEN = T("2026-08-24T17:00:00Z"), SHUT = T("2026-08-24T22:00:00Z"), SESSION = "2026-08-24", MIN = 60000, at = (now, min) => new Date(now - min * MIN).toISOString();
let seed = 20261222;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

function kit({ L }) {
  const block = (o = {}) => ({ status: "ok", session: SESSION, asOf: at(OPEN, 1), ...o });
  for (const status of ["pending", "stale", "", undefined]) eq(L.judged(block({ status }), null, OPEN), null, "a block that is not ok is not read: " + status);
  eq([L.judged(null, null, OPEN), L.judged(undefined, null, OPEN)], [null, null], "no block is no block");
  const fine = block();
  ok(L.judged(fine, null, OPEN) === fine && L.judged(fine, SESSION, OPEN) === fine, "a fresh block of the session asked for is read as it is");
  eq(L.judged(fine, "2026-08-21", OPEN), null, "a block of another session never stands beside a figure of this one");
  eq([59, 60, 61].map((m) => Boolean(L.judged(block({ asOf: at(OPEN, m) }), null, OPEN))), [true, false, false], "on an open page a block leaves after an hour while the market trades");
  ok(L.judged(block({ asOf: at(SHUT, 600) }), null, SHUT) !== null, "after the close the day's last block stays");
  const line = (m, now) => ({ line: { state: "after", said: "x", asOf: at(now, m), before: 0, after: 0.01 } });
  eq([44, 45, 46].map((m) => Boolean(L.measured(line(m, OPEN), OPEN))), [true, false, false], "a measured line leaves after forty-five minutes while the market trades");
  ok(L.measured(line(900, SHUT), SHUT) !== null, "after the close the last line stays");
  eq([L.measured({ line: null }, OPEN), L.measured(null, OPEN)], [null, null], "a headline that was not measured has no line");
  eq([[1, 3], [3, 1], [0, 2], [-2, 1], [2, -2], [0, 0]].map(([b, a]) => Math.round(1000 * L.afterShare({ before: b, after: a }))), [750, 250, 1000, 333, 500, 0], "the light of the part after is its share of both parts by size");
  eq([["within", 0.01], ["after", 0.01], ["late", -0.01], ["gap", 0.02], ["still", -0.02], ["after", 0]].map(([state, after]) => L.litTone({ state, after })).concat(L.litTone(null)), ["white", "up", "down", "up", "down", "white", "white"], "the part after has a colour only where it went beyond the usual move, and then its own");
  const paths = { from: at(OPEN, 60), m: [0, 5], of: { SYA101: [1, 2] } };
  eq([L.pathFrom(paths, "SYA101"), L.pathFrom(paths, "SYB202"), L.pathFrom(null, "SYA101")], [{ from: paths.from, m: [0, 5], bp: [1, 2] }, null, null], "a name's own path is read by its name");
  const single = { from: paths.from, m: [0, 5], bp: [1, 2] };
  ok(L.pathFrom(single, "SYA101") === single, "a card's one path is that name's");
  for (let i = 0; i < 240; i++) {
    const n = 3 + Math.floor(rnd() * 60), step = 1 + Math.floor(rnd() * 9), m = Array.from({ length: n }, (_, k) => k * step), bp = m.map(() => (rnd() < 0.12 ? null : Math.round((rnd() - 0.5) * 900))), from = OPEN - 300 * MIN, path1 = { from: new Date(from).toISOString(), m, bp };
    const pts = m.map((x, k) => [x, bp[k]]).filter((q) => q[1] !== null), when = (rnd() * 1.4 - 0.2) * m[n - 1], cut = L.splitOf(path1, new Date(from + Math.round(when * MIN)).toISOString());
    if (pts.length < 2) { eq(cut, null, "one read is no path"); continue; }
    const t = Math.min(pts[pts.length - 1][0], Math.max(pts[0][0], Math.round(when * MIN) / MIN)), held = [...pts].reverse().find((q) => q[0] <= t)[1];
    near(cut.node[0], t, "the headline stands at its own minute, inside the path");
    eq(cut.node[1], held, "at the last price stored before it, which is where its move is measured from");
    eq(cut.since, [...pts].reverse().find((q) => q[0] <= t)[0], "and from that price's own minute");
    eq([cut.before.slice(0, -1).length + cut.after.slice(1).length, cut.before.slice(0, -1).every((q) => q[0] < t), cut.after.slice(1).every((q) => q[0] > t)], [pts.filter((q) => q[0] !== t).length, true, true], "and no read is lost, doubled or put on the wrong side");
  }
}

function sheet({ S }) {
  const said = [
    ["Corvane wins a $900 million order", "Corvane wins a $900 million order"], ["Lunaro &amp; Vestel agree  terms", "Lunaro & Vestel agree terms"], ["Brelic Q3 update https://t.co/abc1", "Brelic Q3 update"],
    ["Brelic Q3 update https://t.co/abc1 www.x.test/2", "Brelic Q3 update"], ["Corvane names a chair -", "Corvane names a chair"], ["Corvane names a chair \u2014 https://x.test/a", "Corvane names a chair"], ["https://x.test/only", "https://x.test/only"], ["  Lunaro  ", "Lunaro"],
    ["Is www.vestel.test down? Yes", "Is www.vestel.test down? Yes"], ["<b>Corvane</b> wins", "<b>Corvane</b> wins"],
    ["Corvane \u202eadds a line\u202c", "Corvane adds a line"], ["Lun\u200bar\u00ado\u2066 opens\u2069 a\u0007 plant", "Lunaro opens a plant"], ["Vestel\u00a0sells\ta unit", "Vestel sells a unit"], ["\ufeffBrelic posts \u20ac5 million", "Brelic posts \u20ac5 million"],
  ];
  for (const [raw, want] of said) eq(S.tidy(raw), want, "a headline is shown without its tail: " + raw);
  eq([0, 1, 2, 3, 11].map(S.toldSaid), ["", "", "told twice", "told 3 times", "told 11 times"], "how often it was told is said from two on");
  for (const [first, bell] of [["2026-08-24T13:35:00Z", "2026-08-24T13:30:00Z"], ["2026-12-21T14:41:00Z", "2026-12-21T14:30:00Z"], ["2026-12-21T14:30:00Z", "2026-12-21T14:30:00Z"]]) eq(new Date(S.bellOf(first)).toISOString(), new Date(bell).toISOString(), "the session opens on the half hour its first read falls in");
  for (let i = 0; i < 300; i++) {
    const n = 2 + Math.floor(rnd() * 70), size = [3, 40, 400, 4000][i % 4], bp = Array.from({ length: n }, () => (rnd() < 0.1 ? null : (i % 5 ? 0 : 700) + Math.round((rnd() - 0.45) * size))), path1 = { bp: bp.some((v) => v !== null) ? bp : [0, 1] }, band = i % 3 ? [rnd() * 60, -rnd() * 60] : [], sc = S.scaleOf(path1, band), all = path1.bp.filter((v) => v !== null).concat(band);
    ok(sc.lo < Math.min(0, ...all) && sc.hi > Math.max(0, ...all), "the scale holds every read, the band and the last close");
    ok(sc.ticks.length >= 1 && sc.ticks.length <= 7 && sc.ticks.every((v) => v % sc.step === 0 && v >= sc.lo && v <= sc.hi) && sc.ticks.includes(0), "its rules stand on round steps, the last close among them");
    ok(sc.hi - sc.lo >= 80, "a quiet name is not blown up past four fifths of a percent");
  }
  for (let i = 0; i < 300; i++) {
    const n = 1 + Math.floor(rnd() * 8), W = 300 + rnd() * 600, xs = Array.from({ length: n }, () => rnd() * W).sort((a, b) => a - b), wide = xs.map(() => 30 + rnd() * 70), out = S.seats(xs, wide, W);
    const held = out.map((x, k) => [x, wide[k]]).filter((q) => q[0] !== null);
    ok(out[0] !== null && held.every(([x, w]) => x >= 0 && x + w <= W + 1e-9), "a label stays inside the picture, and the first always has its seat");
    ok(held.every(([x], k) => !k || x >= held[k - 1][0] + held[k - 1][1] + 8 - 1e-9), "and no two labels touch");
  }
  const heads = [{ id: "a", line: null }, { id: "b", line: { said: "x" } }, { id: "c", line: { said: "y" } }];
  eq([S.best(heads, { id: "c" }), S.best(heads, null), S.best(heads, { id: "gone" }), S.best(heads.slice(0, 1), null)], [2, 1, 1, 0], "the sheet opens on the headline the move can be read beside, else the first measured, else the newest");
  const path1 = { from: "2026-08-24T13:35:00Z", m: [0, 5, 60] };
  eq(["2026-08-24T10:00:00Z", "2026-08-24T14:35:00Z", "2026-08-24T14:36:00Z"].map((from) => S.inDay({ from }, path1)), [true, true, false], "a headline after the last read is not in the picture yet");
}

function scales({ L, S, F }) {
  const usual = 0.02, half = (m) => 1e4 * Math.expm1(usual * Math.sqrt(m / 390)), day = judgedDay({ now: LONG, step: 15, late: () => 0, names: { SYA101: { prev: 5000, beta: 1.5, usual, own: (m) => 0.012 * m / 390 } }, market: (m) => -0.004 * m / 390, headlines: [{ at: RINGS + 100 * MIN, text: "Corvane opens a plant", kind: "product", level: "real", names: ["SYA101"] }] }), path1 = cardJudge(day, "SYA101", LONG).path;
  for (const m of [5, 11, 30, 97, 240, 390]) near(S.coneAt(path1, 0, m, 1), half(m), "the cone's upper edge is one usual move over the same time, " + m + " minutes", 0.005);
  near(S.coneAt(path1, 500, 97.5, 1), 1e4 * (1.05 * Math.exp(usual / 2) - 1), "from a price five percent up it is that much of that price", 0.005); near(S.coneAt(path1, 500, 97.5, -1), 1e4 * (1.05 * Math.exp(-usual / 2) - 1), "and the lower edge the same move the other way", 0.005);
  eq([S.coneAt(path1, 0, 0, 1), S.coneAt(path1, 0, -3, -1), S.coneAt({ ...path1, usual: null }, 0, 30, 1)], [0, 0, null], "it opens from the price it is measured from, and there is none without a usual day");
  const met = { in: 0, out: 0, dawn: 0 };
  for (let i = 0; i < 400; i++) {
    const born = i % 8 === 0 ? RINGS - 60 * MIN : RINGS + (16 + Math.floor(rnd() * 340)) * MIN, start = (born - RINGS) / MIN, lift = (rnd() - 0.5) * 0.06, run = (rnd() - 0.5) * 0.05, own = (m) => (m < start ? lift : lift + run * Math.min(1, (m - start) / 40)), one = judgedDay({ now: LONG, step: 15, names: { SYA101: { prev: 50000, beta: 1, usual, own } }, headlines: [{ at: born, text: "Corvane opens a plant", kind: "product", level: "real", names: ["SYA101"] }] }), card = cardJudge(one, "SYA101", LONG), line = card.heads[0].line;
    if (!line) continue;
    const dawn = born < RINGS, cut = L.splitOf(card.path, card.heads[0].from), last = card.path.bp.length - 1, end = card.path.bp[last], level = dawn ? 0 : cut.node[1], way = end < level ? -1 : 1, edge = S.coneAt(card.path, level, dawn ? 390 : card.path.m[last] - cut.since, way);
    if (Math.abs(end - edge) < 2.5) continue;
    met[line.state === "within" ? "in" : "out"]++; met.dawn += Number(dawn);
    eq(way * (end - edge) > 0, line.state !== "within", `the picture's cone and the sentence say the same of a move: ${line.said} (${end} against ${edge.toFixed(1)})`);
  }
  ok(met.in > 60 && met.out > 60 && met.dawn > 20, "on both sides of the edge, by day and before the bell: " + JSON.stringify(met));
  near(path1.usual, 1e4 * Math.expm1(usual), "the usual day of its own part travels with it", 0.01);
  const w = S.workings(path1), last = (day.at[day.at.length - 1] - RINGS) / MIN, whole = Math.exp(0.012 * last / 390 - 1.5 * 0.004 * last / 390) - 1;
  near(w.whole, whole, "the day is the price's own change since the last close", 0.02);
  near(w.own, Math.expm1(0.012 * last / 390), "the own part is what the picture ends at", 0.02);
  ok(w.market < 0 && Math.abs((1 + w.market) * (1 + w.own) - 1 - w.whole) < 1e-12, "and the market's part is what is left, so the three multiply out: " + [w.whole, w.market, w.own].map((v) => F.pct(v, 2, true)).join(" "));
  eq([S.workings(null), S.workings({ ...path1, whole: null }), S.workings({ ...path1, bp: path1.bp.map(() => null) })], [null, null, null], "no workings without every one of them");
}

function beheld({ S }) {
  const x = (id, cls, line = null, more = {}) => ({ id, class: cls, line, ...more }), l = (state) => ({ state }), at = (heads, moved = null) => { const y = S.beheld({ heads, moved }, (z) => z.line || null); return y && y.id; };
  eq([at([x("a", "real"), x("b", "major", l("after"))], x("b", "major", l("after"))), at([x("a", "real", l("after")), x("b", "major", l("late"))]), at([x("a", "minor", l("after")), x("b", null, l("after"))])], ["b", null, null], "beside a move stands the headline the site's one rule puts there, no other that was measured, and never a minor or an unsure one");
  eq([at([x("a", "minor"), x("b", "real"), x("c", "major")]), at([x("a", "real", l("within"))]), at([])], ["b", null, null], "a name without stored prices keeps its newest headline of weight, with no figure");
}

function sameWords(source) {
  const one = (text) => { const m = /const tidy = (\(text\) => .*?);\r?\n/.exec(text); assert.ok(m, "a tidy rule stands in the file"); return m[1]; };
  eq(one(source), one(js("flows-lux-home.js")), "Home and the sheet shorten a headline by one rule");
}

const RULED = ["shared/flows-reaction.js", "shared/flows-judge-lines.js", "shared/flows-judge-view.js", "shared/flows-judge-story.js", "server/judge.js", "assets/js/flows-story.js", "assets/js/flows-lux.js", "assets/js/flows-lux-home.js", "assets/js/flows-market-flow.js", "assets/js/flows-moves.js"];
function oneRule(files) {
  for (const [name, text] of files) ok(!/\bfloorOf\b|\bUNIT_MIN\b|\bpaths?\.floor\b|\b5 \/ (?:390|SESSION|REACTION)/.test(text), name + " holds no second floor under which a price had not moved");
  eq(files.filter(([, text]) => /\busualMove = /.test(text)).map(([name]) => name), ["shared/flows-reaction.js"], "one function says what a usual move is");
  eq(files.filter(([, text]) => /\bUSUAL: /.test(text)).map(([name, text]) => [name, /\bUSUAL: ([\d.]+)/.exec(text)[1]]), [["shared/flows-reaction.js", "1"]], "and one constant how many of them a move must reach");
}

const NAMES = { SYA101: { prev: 100, beta: 1.2, r2: 0.3, usual: 0.02, own: (m) => (m < 92 ? 0.004 : 0.031) }, SYB202: { prev: 40, beta: 0.8, r2: 0.2, usual: 0.03, own: (m) => (m < 32 ? -0.001 : -0.04) }, SYC303: { prev: 250, beta: 1, r2: 0.5, usual: 0.015, own: () => 0.0002 } };
const HEADS = [
  { at: T("2026-08-24T15:01:00Z"), text: "Corvane wins a $900 million order", kind: "deal", level: "real", names: ["SYA101"], told: 2 },
  { at: T("2026-08-24T15:30:00Z"), text: "Corvane opens a second plant &amp; hires", kind: "product", level: "major", names: ["SYA101"] },
  { at: T("2026-08-24T14:01:00Z"), text: "Lunaro cuts its outlook for the year", kind: "results", level: "major", names: ["SYB202"] },
  { at: T("2026-08-24T14:40:00Z"), text: "Brelic to speak at a forum", kind: "other", level: "minor", names: ["SYC303"] },
  { at: T("2026-08-24T16:59:00Z"), text: "Vestel and Brelic sign a pact", kind: "deal", level: "real", names: ["SYC303", "SYD404"] },
];
const DAY = judgedDay({ now: OPEN, reads: OPEN - 5 * MIN, names: NAMES, market: (m) => 0.00002 * m, headlines: HEADS });

const LONG = T("2026-12-21T21:30:00Z"), RINGS = T("2026-12-21T14:30:00Z");
function cuts({ L, S, F }) {
  const count = {}, is = (k) => { count[k] = (count[k] || 0) + 1; };
  for (let i = 0; i < 360; i++) {
    const wobble = Array.from({ length: 30 }, () => Math.floor(rnd() * 60)), first = i % 9 < 2 ? 4 : 0, k = 2 + Math.floor(rnd() * 22), from = i % 3 === 0 ? RINGS + (k * 15 + 7) * MIN + Math.floor(rnd() * 60) * 1000 : i % 9 === 1 ? RINGS - Math.floor(rnd() * 3600) * 1000 - 1000 : RINGS + Math.floor((rnd() * 1.15 - 0.1) * 390 * 60) * 1000, kind = (from - RINGS) / MIN;
    const sign = rnd() < 0.5 ? -1 : 1, parts = i % 3 === 0 ? [0.3 + rnd() * 0.1, 0.3 + rnd() * 0.1, 0.3 + rnd() * 0.1] : [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], own = (m) => (first && m < first * 15 + 12 ? null : sign * 0.05 * (parts[0] * (m >= Math.max(0, kind - 40)) + parts[1] * (m > kind) + parts[2] * (m > kind + 16)));
    const day = judgedDay({ now: LONG, step: 15, late: (n) => wobble[n] - 240, names: { SYA101: { prev: 5000, beta: 1, usual: 0.01, own } }, headlines: [{ at: from, text: "Corvane opens a plant", kind: "product", level: "real", names: ["SYA101"] }] });
    const block = cardJudge(day, "SYA101", LONG), x = block.heads[0], line = x.line, reads = day.at.map((t, n) => [t, block.path.bp[n]]), had = reads.filter(([, v]) => v !== null);
    eq(block.path.m.map((m) => F.time(L.readAt(block.path, m))), day.at.map((t) => F.time(t)), "a read is printed at the minute it was stored in");
    if (line) {
      is(from < RINGS ? "dawn" : "line");
      if (from >= RINGS) near(L.splitOf(block.path, x.from).node[1] / 1e4, line.before, "the picture parts the day at the price its figures part it at", 0.00012);
      continue;
    }
    const why = S.reasonOf(x, block.path, S.ringsAt(block.session, block.path)), prior = had.filter(([t]) => t <= from).pop(), next = had.find(([t]) => t > from);
    is(why);
    if (why === "Not measured yet.") { eq(next, undefined, "a headline waits only while no price has come after it"); continue; }
    if (why === "The day\u2019s first price came too late to measure it.") { ok(from < RINGS && had[0][0] - RINGS > 15 * MIN, "a headline from before the bell is set against the first price, unless that came late"); continue; }
    if (why === "No price of the day was stored before it.") { ok(from >= RINGS, "a headline from before the bell needs none before it"); eq(prior, undefined, "a sentence about the prices before a headline is true of them"); continue; }
    eq(why, "The move came on both sides of it.", "there is no other reason");
    ok(prior && next, "a move stands on both sides only where a price does");
    const at2 = ([t]) => own((t - RINGS) / MIN), all = at2(had[had.length - 1]), before = at2(prior) / all, after = (all - at2(next)) / all;
    ok(before > 1e-4 && after > 1e-4, "part of the move was made before it and part after: " + [before, after].map((v) => v.toFixed(3)).join(", "));
    ok(Math.min(after, 1 - before) < 0.5001 && Math.max(after, 1 - before) > 0.4999, "and which side did more is left open only where the step around it leaves it open: " + [after, 1 - before].map((v) => v.toFixed(3)).join(" to "));
  }
  for (const [day, bell] of [["2026-12-21", "2026-12-21T14:30:00Z"], ["2026-08-24", "2026-08-24T13:30:00Z"], ["2026-11-02", "2026-11-02T14:30:00Z"], ["2026-10-30", "2026-10-30T13:30:00Z"]]) for (const late of [5, 11, 47, 130]) eq(S.ringsAt(day, { from: new Date(T(bell) + late * MIN).toISOString() }), T(bell), "the session opens when it opens, however late its first price was stored: " + day + ", " + late + " minutes");
  eq(S.ringsAt(null, { from: "2026-12-21T14:41:00Z" }), RINGS, "and on the half hour of its first read where the day is not said");
  for (const k of ["line", "dawn", "Not measured yet.", "The day\u2019s first price came too late to measure it.", "No price of the day was stored before it.", "The move came on both sides of it."]) ok(count[k] >= 5, "the invented days reach it: " + k + ", " + (count[k] || 0));
  const path1 = { from: "2026-12-21T14:41:00Z", m: [0, 15], bp: [10, 20] }, told = { from: "2026-12-21T14:50:00Z" };
  eq([S.reasonOf({ ...told, wait: true }, null, null), S.reasonOf(told, null, null), S.reasonOf(told, { ...path1, bp: [null, null] }, RINGS)], ["Not measured yet.", "The stored prices do not measure it.", "The stored prices do not measure it."], "a name without a path is told apart from one whose prices have not come yet");
  const young = judgedDay({ now: LONG, step: 15, late: () => 0, names: { SYA101: { prev: 5000, beta: 1, usual: null, own: (m) => m * 1e-4 } }, headlines: [{ at: RINGS + 100 * MIN, text: "Corvane opens a plant", kind: "product", level: "real", names: ["SYA101"] }] }), its = cardJudge(young, "SYA101", LONG);
  ok(young.prices.of("SYA101") === null && young.at.length > 20 && its.path === null && !its.heads[0].wait, "a name whose prices are stored and whose usual day is not known has no path");
  ok(!/\bstored for it\b|No prices/.test(S.reasonOf(its.heads[0], its.path, null)), "and is never told that it has no prices: " + S.reasonOf(its.heads[0], its.path, null));
}

function market({ W, L, S, F }) {
  const J = dayBody(DAY, OPEN), got = W.storiesBy(J, (x) => L.measured(x, OPEN), S.tidy), of = (t) => got.of.get(t), bare = W.storiesBy(dayBody(judgedDay({ now: OPEN, reads: OPEN - 5 * MIN, names: NAMES, market: () => 0, headlines: [{ at: T("2026-08-24T15:10:00Z"), text: "Ovrane sells a unit", kind: "deal", level: "real", names: ["SYE505"] }] }), OPEN), (x) => L.measured(x, OPEN), S.tidy);
  eq([got.day, [...got.of.keys()].sort()], [SESSION, ["SYA101", "SYB202", "SYC303", "SYD404"]], "every company a headline of weight names has its row, for the session it speaks of");
  eq([of("SYA101").h, of("SYA101").what], ["Corvane wins a $900 million order", "Deal, " + F.time("2026-08-24T15:01:00Z")], "a name with two headlines keeps the one its price moved after");
  near(of("SYA101").after, Math.exp(0.031 - 0.004) - 1, "with the move that came after it", 2e-3);
  near(of("SYB202").after, Math.exp(-0.04 + 0.001) - 1, "and a fall is a fall", 2e-3);
  ok(/came (?:after|around) it\.$/.test(of("SYB202").said), "the row's words are the site's own line: " + of("SYB202").said);
  eq([of("SYC303").after, of("SYC303").said, of("SYC303").wait], [null, null, true], "a headline the prices have not passed yet carries no figure, and waits for one");
  eq([bare.of.get("SYE505").after, bare.of.get("SYE505").said, bare.of.get("SYE505").wait], [null, null, false], "a name with no stored prices waits for nothing");
  const row = (id, near, after, day, more = {}) => ({ class: "real", names: ["SYF606"], of: "SYF606", h: id, from: at(OPEN, 30), line: { state: "after", said: id, near, after, day }, ...more }), stand = (...stories) => { const y = W.storiesBy({ session: SESSION, stories }, (x) => x.line || null, S.tidy).of.get("SYF606"); return y ? y.h : null; };
  eq([stand(row("a", 0.03, -0.01, 0.02), row("b", 0.01, 0.02, 0.03)), stand(row("a", 0.03, 0.02, -0.01), row("b", 0.01, 0.02, 0.03)), stand(row("a", 0.03, -0.01, 0.02))], ["b", "b", null], "beside a move stands the headline with the largest step after it, if what came since and the day went the same way; one the price ran against does not, and then the name has none");
  eq([stand(row("a", 0.02, 0.02, 0.03), row("b", 0.02, 0.02, 0.03, { class: "major" })), stand(row("a", 0.02, 0.02, 0.03), row("b", 0.02, 0.02, 0.03, { from: at(OPEN, 20) })), stand(row("a", 0.01, 0.03, 0.03), row("b", -0.02, -0.02, -0.03))], ["b", "b", "b"], "of two alike the heavier, then the newer; a fall counts by its size");
  eq([["within", 0.01], ["after", 0.01], ["after", -0.01]].map(([state, after]) => W.storiesBy({ session: SESSION, stories: [row("a", after, after, after, { line: { state, said: "x", near: after, after, day: after } })] }, (x) => x.line, S.tidy).of.get("SYF606").tone), ["flat", "up", "down"], "a move within its usual one has no colour");
  eq(W.storiesBy(null, () => null, S.tidy), null, "a day that is not judged gives nothing");
  eq([...W.storiesBy({ session: SESSION, stories: [{ class: "minor", names: ["SYC303"], h: "x", from: at(OPEN, 5) }, { class: null, names: ["SYA101"], h: "y", from: at(OPEN, 5) }] }, () => null, S.tidy).of], [], "a minor or an unread headline is not put beside a move");
}

const PLAN = { ticker: () => PAGES.tickerPage({ username: "u", design: true }), moves: () => PAGES.movesPage({ username: "u" }), market: () => PAGES.marketPage({ username: "u" }), overview: () => PAGES.overviewPage({ username: "u", design: true }), long: () => PAGES.sidePage({ username: "u", side: "long" }), login: () => PAGES.loginPage() };
const MARK = /<i hidden data-defer="story" data-src="\/assets\/js\/flows-story\.js\?v=\d+" data-css="\/assets\/css\/flows-story\.css\?v=\d+"><\/i>\n/g;
function shell({ storyShell, designShell }) {
  for (const [name, make] of Object.entries(PLAN)) {
    const bare = make(), worn = designShell(bare, true), wears = ["ticker", "moves", "market"].includes(name);
    ok(storyShell(worn, false) === worn && storyShell(bare, true) === bare, name + ": a reader without the judge, and the old look, get the page they had, byte for byte");
    const told = storyShell(worn, true);
    eq((told.match(MARK) || []).length, wears ? 1 : 0, name + (wears ? ": the group is declared once" : ": a page that draws no headline declares nothing"));
    ok(told.replace(MARK, () => "") === worn && storyShell(told, true) === told, name + ": and nothing else on the page changes, once or twice");
  }
}

function doors({ dressed }) {
  const page = PLAN.moves(), has = (env, owner) => /data-defer="story"/.test(dressed(page, { FLOWS_DESIGN: "2", ...env }, owner));
  const seen = Object.fromEntries([undefined, "off", "owner", "on", " on ", "ON", "yes", "true"].map((v) => [String(v), [has({ FLOWS_JUDGE: v }, false), has({ FLOWS_JUDGE: v }, true)]]));
  eq(seen, { undefined: [false, false], off: [false, false], owner: [false, true], on: [true, true], " on ": [true, true], ON: [false, false], yes: [false, false], true: [false, false] }, "the pages ask for headlines only from a reader the judge is open to");
  ok(!/data-defer="story"/.test(dressed(page, { FLOWS_JUDGE: "on" }, true)), "and never on the old look");
}

const WORDS = /\b(?:because|why|explains?|explained|due to|caused?|causes|driven|drove|triggered|led to|thanks to|will|would|should|could(?! not be read)|might|expect\w*|likely|forecast\w*|predict\w*|target\w*|tapes?|unusual|vendor)\b/i;
function copy(files) {
  for (const [name, text] of files) {
    const strings = [...text.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map((m) => JSON.parse('"' + m[1] + '"')).filter((s) => /[a-z] [a-z]/i.test(s) && !/[{}<>#=]|^[.\[]|\.flows|lx-|hl-|ls-|\bst\b/.test(s));
    ok(strings.length > 6, name + " has words to read");
    for (const s of strings) for (const line of s.split(/(?<=[.:;])\s+/)) {
      ok(!WORDS.test(line), `${name} never says why a price moved or what it will do: ${line}`);
      ok(line.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length <= 14, `${name} keeps a sentence short: ${line}`);
    }
  }
}

const good = boot(), STORY = js("flows-story.js");
kit(good);
sheet(good);
sameWords(STORY);
cuts(good);
scales(good);
beheld(good);
market(good);
shell(PAGES);
doors(ROUTES);
copy([["flows-story.js", STORY]]);
const RULED_BY = RULED.map((f) => [f, readFileSync(path.join(ROOT, f), "utf8")]);
oneRule(RULED_BY);
ok(/^FLOWS_JUDGE = "owner"$/m.test(readFileSync(path.join(ROOT, "wrangler.toml"), "utf8")), "the judge ships to the owner first");
{
  const mine = cardJudge(DAY, "SYA101", OPEN), news = newsBody(DAY, HEADS.map(newsRow), OPEN);
  eq([mine.status, mine.moved.h, mine.path.bp.length, news.judge.count, news.judge.stories.length], ["ok", HEADS[0].text, DAY.at.length, 5, 5], "the synthetic day goes through the Worker's own leaves");
}

const HOLD = "__planted__";
const PLANTS = [
  { name: "a stale block is read", by: kit, with: { "flows-lux.js": [['(block && block.status === "ok" && ', "(block && "]] } },
  { name: "any session will do", by: kit, with: { "flows-lux.js": [["(session === null || block.session === session)", "true"]] } },
  { name: "an open page never drops its headlines", by: kit, with: { "flows-lux.js": [["!gone(block.asOf, JUDGE.READ, now)", "true"]] } },
  { name: "a line grows old on an open page", by: kit, with: { "flows-lux.js": [["!gone(story.line.asOf, JUDGE.LINE, now)", "true"]] } },
  { name: "yesterday's block leaves after the close", by: kit, with: { "flows-lux.js": [["UI.freshness.market(new Date(now)).open && ", ""]] } },
  { name: "the light is the part before", by: kit, with: { "flows-lux.js": [["return a + b > 0 ? a / (a + b) : 0;", "return a + b > 0 ? b / (a + b) : 0;"]] } },
  { name: "the headline stands on the next read", by: kit, with: { "flows-lux.js": [["v = pts[k][1];", "v = pts.find((q) => q[0] >= t)[1];"]] } },
  { name: "the headline stands between two reads", by: kit, with: { "flows-lux.js": [["v = pts[k][1];", "i = pts.findIndex((q) => q[0] >= t), a = pts[Math.max(0, i - 1)], b = pts[i], v = b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);"]] } },
  { name: "the day is parted at a read of the same minute, taken after the headline", by: cuts, with: { "flows-lux.js": [["readAt(path, q[0]) <= Date.parse(at))", "Math.floor(readAt(path, q[0]) / 60000) <= Math.floor(Date.parse(at) / 60000))"]] } },
  { name: "a read is printed a minute early", by: cuts, with: { "flows-lux.js": [["Math.round(m * 60) * 1000", "Math.floor(m) * 60000"]] } },
  { name: "a move on both sides of its headline is said to have no price before it", by: cuts, with: { "flows-story.js": [['told < Date.parse(path.from) + Math.round(path.m[k] * 60) * 1000 ? ', "story.from ? "]] } },
  { name: "a headline before the first price is said to have the move on both sides", by: cuts, with: { "flows-story.js": [['told < Date.parse(path.from) + Math.round(path.m[k] * 60) * 1000 ? ', "!story.from ? "]] } },
  { name: "the bell is moved to the half hour of a late first price", by: cuts, with: { "flows-story.js": [["return o === null ? bellOf(path.from)", "return o !== null ? bellOf(path.from)"]] } },
  { name: "a headline from before the bell is told that no price stood before it", by: cuts, with: { "flows-story.js": [["if (told < bell) return", "if (told < 0) return"]] } },
  { name: "a name without a usual day is said to have no prices", by: cuts, with: { "flows-story.js": [['if (k < 0) return "The stored prices do not measure it.";', 'if (k < 0) return "No prices through the day are stored for it.";']] } },
  { name: "a headline whose prices have not come is said to have none", by: cuts, with: { "flows-story.js": [['if (story.wait) return "Not measured yet.";', ""]] } },
  { name: "every headline without a figure waits for one", by: market, with: { "flows-market-flow.js": [["wait: x.wait === true", "wait: !line"]] } },
  { name: "a missing read is a zero", by: kit, with: { "flows-lux.js": [["path.m.map((m, i) => [m, isNum(path.bp[i])]).filter((q) => q[1] !== null)", "path.m.map((m, i) => [m, path.bp[i] || 0])"]] } },
  { name: "the link stays on the headline", by: sheet, with: { "flows-story.js": [[".replace(/(?:\\s+(?:https?:\\/\\/|www\\.)\\S*)+$/i, \"\")", ""]] } },
  { name: "a headline that is only a link is emptied", by: sheet, with: { "flows-story.js": [["|| String(text).trim();", ";"], ["(?:\\s+(?:https?:\\/\\/|www\\.)\\S*)+$/i", "(?:\\s*(?:https?:\\/\\/|www\\.)\\S*)+$/i"]] } },
  { name: "told once is said", by: sheet, with: { "flows-story.js": [['n === 2 ? "told twice" : ""', 'n === 2 ? "told twice" : "told once"']] } },
  { name: "the session opens at its first read", by: sheet, with: { "flows-story.js": [["Math.floor(Date.parse(iso) / HALF_HOUR) * HALF_HOUR", "Date.parse(iso)"]] } },
  { name: "the last close leaves the picture", by: sheet, with: { "flows-story.js": [["path.bp.map(num).concat(levels).filter((v) => v !== null).concat(0)", "path.bp.map(num).concat(levels).filter((v) => v !== null)"]] } },
  { name: "a quiet name is blown up", by: sheet, with: { "flows-story.js": [["Math.max(80, hi - lo)", "Math.max(8, hi - lo)"]] } },
  { name: "labels run into each other", by: sheet, with: { "flows-story.js": [["at >= end + gap ? at : null", "at"]] } },
  { name: "the sheet opens on the newest headline", by: sheet, with: { "flows-story.js": [["return i >= 0 ? i : Math.max(0, heads.findIndex((x) => x.line));", "return i >= 0 ? i : 0;"]] } },
  { name: "a headline the prices have not reached is drawn", by: sheet, with: { "flows-story.js": [["return t <= a + path.m[path.m.length - 1] * MIN;", "return t <= a + 1e9 * MIN;"]] } },
  { name: "the cone is as wide as after five minutes, whatever the time", by: scales, with: { "flows-story.js": [["Math.sqrt(Math.max(0, minutes) / SESSION)", "Math.sqrt(5 / SESSION)"]] } },
  { name: "the cone is two usual moves and is called one", by: scales, with: { "flows-story.js": [["Math.log1p(path.usual / 10000) * Math.sqrt", "2 * Math.log1p(path.usual / 10000) * Math.sqrt"]] } },
  { name: "the cone grows with time and not with its root", by: scales, with: { "flows-story.js": [["Math.sqrt(Math.max(0, minutes) / SESSION)", "(Math.max(0, minutes) / SESSION)"]] } },
  { name: "the market's part is the difference of two returns", by: scales, with: { "flows-story.js": [["(1 + whole / 10000) / (1 + own / 10000) - 1", "whole / 10000 - own / 10000"]] } },
  { name: "the cone starts at the headline and not at the price its move is measured from", by: scales, with: { "flows-lux.js": [["since: pts[k][0]", "since: t"]] } },
  { name: "the cone's edges are added to the price and not taken of it", by: scales, with: { "flows-story.js": [["((1 + level / 10000) * Math.exp(way * Math.log1p(path.usual / 10000) * Math.sqrt(Math.max(0, minutes) / SESSION)) - 1) * 10000", "level + way * path.usual * Math.sqrt(Math.max(0, minutes) / SESSION)"]] } },
  { name: "a move within its usual one is lit in colour", by: kit, with: { "flows-lux.js": [["line && line.state !== \"within\" ? toneOf", "line ? toneOf"]] } },
  { name: "beside a move stands any headline that was measured", by: beheld, with: { "flows-story.js": [["? J.moved : J.heads.find((x) => heavy(x) && !x.line)", "? J.moved : J.heads.find((x) => heavy(x) && measured(x)) || J.heads.find((x) => heavy(x) && !x.line)"]] } },
  { name: "a headline the price ran against stands beside the move", by: market, with: { "flows-market-flow.js": [["l.near * l.after > 0 && l.after * l.day > 0", "true"]] } },
  { name: "a headline no price measures is kept from its name's move", by: beheld, with: { "flows-story.js": [["J.moved : J.heads.find((x) => heavy(x) && !x.line) || null", "J.moved : null"]] } },
  { name: "a minor headline is put beside a move", by: beheld, with: { "flows-story.js": [['x.class === "major" || x.class === "real"', "true"]] } },
  { name: "the weightiest headline wins the row whatever the price did", by: market, with: { "flows-market-flow.js": [["if (!had || size(y) - size(had) > 0 ||", "if (!had ||"]] } },
  { name: "a minor headline stands beside a move", by: market, with: { "flows-market-flow.js": [['if (!x || x.class !== "major" && x.class !== "real") continue;', "if (!x) continue;"]] } },
  { name: "one company's line is lent to another", by: market, with: { "flows-market-flow.js": [["const line = x.of === t ? measured(x) : null", "const line = measured(x) || { said: \"" + HOLD + "\", after: 0, near: 0 }"]] } },
];
let killed = 0;
for (const p of PLANTS) {
  const wrong = boot(p.with);
  assert.throws(() => p.by(wrong), assert.AssertionError, "the planted build passes: " + p.name);
  killed++;
}
const pages = async (transforms) => loadMutated("shared/flows-pages.js", transforms);
for (const [name, transforms] of [
  ["every page declares the group", [["if (!STORY_PAGES.includes(designPageOf(html)) || html.split", "if (html.split"]]],
  ["the group is declared for everyone", [["export function storyShell(html, on) {\n  if (on !== true || ", "export function storyShell(html, on) {\n  if ("]]],
  ["the group is declared twice", [[" || html.includes('data-defer=\"story\"')) return html;\n  if (!STORY_PAGES", ") return html;\n  if (!STORY_PAGES"]]],
]) { const wrong = await pages(transforms); assert.throws(() => shell(wrong), assert.AssertionError, "the planted build passes: " + name); killed++; }
{
  const wrong = await loadMutated("server/routes/flows-pages.js", [["storyShell(designShell(page, designOn(env, owner)), judgeOpen(env, owner))", "storyShell(designShell(page, designOn(env, owner)), judgeOpen(env, true))"]]);
  assert.throws(() => doors(wrong), assert.AssertionError, "the planted build passes: a member is asked for headlines the route refuses");
  killed++;
}
assert.throws(() => sameWords(STORY.replace("&amp;/g", "&amp;/")), assert.AssertionError, "a second rule for a headline's tail passes");
for (const [f, more] of [["shared/flows-judge-view.js", "\nconst least = usual * Math.sqrt(5 / 390);\n"], ["assets/js/flows-story.js", "\nconst usualMove = (path) => path.usual;\n"], ["server/judge.js", "\nconst BAR = { USUAL: 2 };\n"]]) { assert.throws(() => oneRule(RULED_BY.map(([name, text]) => [name, name === f ? text + more : text])), assert.AssertionError, "a second floor passes in " + f); killed++; }
assert.throws(() => copy([["planted", STORY.replace("Not measured yet.", "It moved because of this.")]]), assert.AssertionError, "a sentence that says why passes");
killed += 2;

console.log(`\u2713 flows-judge-client: ${checks} assertions and ${killed} planted wrong builds - the kit's ages, sessions and split, the sheet's words, scale and seats, Market's row, and the group that only a reader of the judge is given`);
