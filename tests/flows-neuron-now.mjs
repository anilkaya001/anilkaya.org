import assert from "node:assert/strict";
import * as LEAF from "../shared/flows-neuron-now.js";
import * as SERVER from "../server/neuron-now.js";
import * as STORY from "../shared/flows-now-story.js";
import { holdMilli, modelInput } from "../shared/flows-ai.js";
import { fakeD1 as plainD1 } from "./lib/d1-fake.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const DAY = "2026-12-08";
const NEXT = "2026-12-09";
const iso = (hhmmss, day = DAY) => day + "T" + hhmmss + "Z";
const ms = (hhmmss, day = DAY) => Date.parse(iso(hhmmss, day));
const OPEN = ms("14:30:00");

const win = (o) => ({ t: "SYX101", cp: "C", k: 130, exp: "2026-12-12", prem: 2000000, askPrem: 1500000, bidPrem: 300000,
  sweep: true, opening: true, spanStart: iso("14:31:00"), firstAt: iso("14:32:00"), oc: "SYX101261212C00130000", ...o });

const W = Object.freeze({
  pre: win({ t: "SYX909", cp: "C", k: 10, prem: 9000000, askPrem: null, bidPrem: null, spanStart: iso("13:00:00"), firstAt: iso("13:01:00"), oc: "PRE" }),
  w1: win({}),
  w2: win({ cp: "P", k: 120, exp: "2026-12-19", prem: 500000, askPrem: 100000, bidPrem: 350000, sweep: false, opening: false, firstAt: iso("14:33:00"), oc: "W2" }),
  w3: win({ t: "SYX202", k: 55.5, exp: "2027-01-15", prem: 1200000, askPrem: 1000000, bidPrem: 100000, opening: false, spanStart: iso("14:20:00"), firstAt: iso("14:34:00"), oc: "W3" }),
  w4: win({ t: "SYX303", cp: "P", k: 40, exp: "2026-12-10", prem: 300000, askPrem: null, bidPrem: null, sweep: false, opening: false, firstAt: iso("14:35:00"), oc: "W4" }),
  w5: win({ t: "SYX202", cp: "P", k: 50, exp: "2026-12-11", prem: 900000, askPrem: 100000, bidPrem: 700000, sweep: false, opening: true, firstAt: iso("14:41:00"), oc: "W5" }),
  w6: win({ t: "SYX404", cp: "C", k: 22, exp: "2027-03-19", prem: 400000, askPrem: 300000, bidPrem: 50000, sweep: false, opening: false, firstAt: iso("14:43:00"), oc: "W6" }),
  w7: win({ t: "SYX505", cp: "C", k: 8, exp: "2027-03-19", prem: 50000, askPrem: 50000, bidPrem: 0, sweep: false, opening: false, firstAt: iso("14:52:00"), oc: "W7" }),
  w8: win({ t: "SYX606", cp: "P", k: 5, exp: "2027-03-19", prem: 60000, askPrem: 0, bidPrem: 60000, sweep: false, opening: false, firstAt: iso("15:10:00"), oc: "W8" }),
});
const record = (rows, session = DAY) => ({ v: 2, key: "live:alerts", session, rows });
const ALL = [W.pre, W.w1, W.w2, W.w3, W.w4, W.w5, W.w6, W.w7, W.w8];

const FIRST_TEXT = "One window of SYX101 calls carried 50% of the premium in the first 5 minutes. The stretch leaned bullish, 85% of what was sided.";
const tideOf = (nets, start = OPEN) => ({ t: nets.map((_, i) => new Date(start + (i + 1) * 300000).toISOString()), net: nets.map((x) => x * 1000000) });

function storyBattery(S) {
  const bad = [];
  const want = (cond, msg) => { if (!cond && !bad.includes(msg)) bad.push(msg); };
  const T0 = OPEN, at = (n) => T0 + n * 300000;
  const calm = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 9, 8, 6];
  const r = S.tideRead(tideOf(calm), at(12), at(14)) || {};
  want(r.net === 6000000 && r.move === -3000000, "the tide's move over the stretch: 9M at its start to 6M at its end (" + r.move + ")");
  want(r.usual === 2000000 && r.ratio === 1.5 && r.edge === null, "against its usual two-step move of 2M (" + r.usual + ", " + r.ratio + ")");
  want((S.tideRead(tideOf([5, 4, 3, 4, 5, 6, 5, 4, 5, 4, 3, 2, 1, 0]), at(12), at(14)) || {}).edge === "low", "a tide at its lowest reading is at its low of the day");
  want((S.tideRead(tideOf([5, 4, 3, 4, 5, 6, 5, 4, 5, 6, 7, 8, 9, 10]), at(12), at(14)) || {}).edge === "high", "and at its highest at its high");
  want(S.tideRead(tideOf(calm.slice(0, 11)), at(9), at(11)) === null, "a tide of under twelve steps says nothing");
  want(S.tideRead(tideOf(calm), at(12), at(18)) === null, "nor one whose last step is more than fifteen minutes old");
  want(S.tideRead(null, 0, 1) === null && S.tideRead({ t: ["x"], net: [1] }, 0, 1) === null, "nor one that cannot be read");
  want((S.tideRead({ t: [...tideOf(calm).t, new Date(at(16)).toISOString()], net: [...tideOf(calm).net, 99000000] }, at(12), at(14)) || {}).net === 6000000, "a step after the stretch is not read");
  const base = { windows: 6, lean: null, dayLean: null, tide: null, pace: 1, price: null, bigShare: 0.1, short: 0, opening: 0, sweep: 0 };
  const ids = (o) => S.findingsOf({ ...base, ...o }).map((x) => x.id);
  const weight = (o, id) => { const x = S.findingsOf({ ...base, ...o }).find((y) => y.id === id); return x ? x.weight : null; };
  want(ids({}).length === 0, "nothing stands out of a plain stretch");
  want(ids({ lean: 0.7, dayLean: 0.4 })[0] === "turn" && ids({ lean: 0.3, dayLean: 0.6 })[0] === "turn", "a lean against the day's is a turn");
  want(ids({ lean: 0.59, dayLean: 0.4 })[0] === "even", "a stretch under sixty per cent one way is even");
  want(ids({ lean: 0.7, dayLean: 0.54 })[0] === "lean", "a day under fifty-five per cent has no side to turn against");
  want(ids({ lean: 0.8, dayLean: 0.68 })[0] === "harder" && ids({ lean: 0.8, dayLean: 0.7 })[0] === "lean", "twelve points past the day is harder, ten is not");
  want(ids({ lean: 0.2, dayLean: 0.4 })[0] === "harder", "and so on the bearish side");
  want(weight({ lean: 0.9, dayLean: 0.4, windows: 1 }, "turn") < weight({ lean: 0.9, dayLean: 0.4 }, "turn") / 2, "a turn on one window weighs less than half of one on six");
  want(weight({ lean: 0.9, dayLean: 0.4, pace: 0.1 }, "turn") < weight({ lean: 0.9, dayLean: 0.4 }, "turn"), "and less on a thin stretch");
  want(ids({ tide: { edge: "low", ratio: 1 } })[0] === "edge" && ids({ tide: { edge: null, ratio: 2 } })[0] === "tide" && ids({ tide: { edge: null, ratio: 1.9 } }).length === 0, "the tide speaks at an edge of its day or at twice its usual step");
  want(ids({ windows: 3, bigShare: 0.35 })[0] === "one" && ids({ windows: 2, bigShare: 0.9 }).length === 0 && ids({ windows: 1, bigShare: 1 })[0] === "only", "one window stands out of three or more, and is the whole of one");
  want(ids({ pace: 2 })[0] === "busy" && ids({ pace: 0.5 })[0] === "quiet" && ids({ pace: 1.9 }).length === 0 && ids({ pace: null }).length === 0, "twice the day's pace is busy, half is thin");
  want(ids({ price: { t: "A", word: "bullish", move: -0.02 } })[0] === "price", "premium against the price stands out");
  want(ids({ short: 0.6 })[0] === "short" && ids({ short: 0.59 }).length === 0 && ids({ short: 1, windows: 1 })[0] === "only" && ids({ short: 1, windows: 1 }).length === 1, "sixty per cent inside the week, and never of one window");
  want(ids({ opening: 0.75 })[0] === "opening" && ids({ sweep: 0.75 })[0] === "sweep", "three quarters opening, or swept");
  const many = S.findingsOf({ ...base, lean: 0.9, dayLean: 0.3, tide: { edge: "high", ratio: 3 }, pace: 3, bigShare: 0.8, price: { move: 0.05 }, short: 1, opening: 1, sweep: 1 });
  want(many.length === 3 && many.every((x, i) => !i || many[i - 1].weight >= x.weight) && many.every((x) => x.weight >= 0 && x.weight <= 1), "three at most, the weightiest first");
  return bad;
}

deep(storyBattery(STORY), [], "THE FINDINGS: what stands out of a stretch, at each line from both sides");

function leafBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const at = (from, to, o = {}, rows = ALL) => M.nowFacts(record(rows), { fromMs: from, toMs: to, session: DAY, ...o });
  const f = at(OPEN, ms("14:35:00"));
  const s = f.slots;
  want(f.n === 4, "the stretch holds the four windows that arrived after the open and by its end, by first-seen time (" + f.n + ")");
  want(s.stretch === "the first 5 minutes" && s.premium === "$4.00M", "the stretch and its premium (" + s.stretch + ", " + s.premium + ")");
  want(s.leanWord === "bullish" && s.leanShare === "85%", "puts on the bid side count as bullish: 2.85M of 3.35M sided (" + s.leanWord + " " + s.leanShare + ")");
  want(s.sweepShare === "80%" && s.openingShare === "50%" && s.shortShare === "58%", "sweep, opening and within-the-week shares, half away from zero (" + [s.sweepShare, s.openingShare, s.shortShare].join(" ") + ")");
  want(s.name1 === "SYX101" && s.name1Premium === "$2.50M", "the first name, its two windows together (" + s.name1 + " " + s.name1Premium + ")");
  want(s.big === "SYX101" && s.bigRights === "calls" && s.bigPremium === "$2.00M" && s.bigShare === "50%", "the largest window");
  want(!("dayLeanWord" in s), "the day's lean is withheld while too little of its premium has a stated side (the 9M window before the open states none)");
  want(!("pace" in s), "a first stretch has no pace to be compared with");
  want(f.findings.map((x) => x.id).join() === "one,lean,sweep", "what stands out, the weightiest first (" + f.findings.map((x) => x.id).join() + ")");
  const g = at(ms("14:35:00"), ms("14:45:00"));
  want(g.n === 2 && g.slots.stretch === "the last 10 minutes" && g.slots.name1 === "SYX202" && g.slots.bigShare === "69%", "the next stretch starts after the last one's end (" + g.n + ")");
  want(g.slots.leanWord === "bullish" && g.slots.leanShare === "87%", "a bid-side put and an ask-side call: 0.7M and 0.3M bullish of 1.15M sided (" + g.slots.leanShare + ")");
  const rest = ALL.filter((r) => r !== W.pre);
  const h = at(ms("14:35:00"), ms("14:45:00"), {}, rest);
  want(h.slots.dayLeanWord === "bullish" && h.slots.dayLeanShare === "86%", "the day's lean once enough of it is sided: 3.85M of 4.5M (" + h.slots.dayLeanShare + ")");
  const text = (x) => { const r = M.ruleNow(x); return r ? r.text : null; };
  want(text(f) === FIRST_TEXT, "the rule's note of the first stretch (" + text(f) + ")");
  want(text(g) === "69% of the premium in the last 10 minutes expires within the week. SYX202 led with $900K of $1.30M. The stretch leaned bullish, 87% of what was sided.", "and of the second (" + text(g) + ")");
  const stay = (session) => at(ms("14:35:00"), ms("14:45:00"), { prev: { session, tickers: ["SYX202", "SYX101"] } });
  want(/SYX202 led again, with \$900K of \$1\.30M\./.test(text(stay(DAY))), "a name that led the stretch before led again (" + text(stay(DAY)) + ")");
  want(!/again/.test(text(stay("2026-12-07"))), "a note of another session is no stretch before");
  const moves = new Map([["SYX202", -0.021], ["SYX404", 0.02]]);
  const p = at(ms("14:35:00"), ms("14:45:00"), { moves }, rest);
  want(text(p) === "SYX202 drew bullish premium while the stock is down 2.1% today. 69% of the premium in the last 10 minutes expires within the week.", "premium against the price (" + text(p) + ")");
  want(!("priceName" in at(ms("14:35:00"), ms("14:45:00"), { moves: new Map([["SYX202", 0.021]]) }, rest).slots), "premium with the price is not news");
  want(!("priceName" in at(ms("14:35:00"), ms("14:45:00"), { moves: new Map([["SYX202", -0.009]]) }, rest).slots), "nor is a move under one per cent");
  const late = record([W.w1, W.w2, W.w3, W.w4, win({ firstAt: iso("15:36:00"), prem: 400000, askPrem: 40000, bidPrem: 360000 })]);
  const q = M.nowFacts(late, { fromMs: ms("15:30:00"), toMs: ms("15:40:00"), session: DAY, tide: tideOf([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, -20]) });
  want(q.slots.pace === "0.6x", "the pace: 40K a minute against 4M over the hour before it, 66.7K (" + q.slots.pace + ")");
  want(q.slots.tideNet === "\u2212$20.0M" && q.slots.tideEdge === "its low of the day", "the tide at its low (" + q.slots.tideNet + ")");
  want(text(q) === "The market's net tide is at its low of the day, \u2212$20.0M. One window of SYX101 calls, $400K, was all the flow in the last 10 minutes. The stretch leaned bearish, against a bullish day.", "the tide first, then the flow (" + text(q) + ")");
  const even = at(OPEN, ms("14:35:00"), {}, [win({ t: "SYX707", prem: 1000000, askPrem: 520000, bidPrem: 480000 })]);
  want(!("leanWord" in even.slots) && even.findings.some((x) => x.id === "even"), "a 52% share is read as even");
  const past = at(OPEN, ms("14:35:00"), {}, [win({ t: "SYX808", exp: "2026-12-05" }), win({ t: "SYX809", exp: "2026-12-15" })]);
  want(past.slots.shortShare === "50%", "an expiry dated before the session is not counted within the week, one seven days on is (" + past.slots.shortShare + ")");
  const none = at(ms("14:52:00"), ms("15:00:00"));
  want(none.n === 0 && !Object.keys(none.slots).length && !none.findings.length && M.ruleNow(none) === null, "an empty stretch prints nothing");
  want(M.nowNote(h, { text: "x.", llm: false }, 1).premium === h.premium, "the note keeps its premium for the next stretch");
  const due = (facts, prev, when, sent = 0) => M.nowDue(facts, prev, { at: when, sent });
  want(due(f, null, ms("14:35:00")).why === "flow", "four windows and $4M are due as flow");
  want(due(f, null, ms("14:35:00"), M.NOW_READ.dayMax).why === "day-max", "the day's cap stops a read");
  want(due(none, null, ms("15:00:00")).why === "quiet", "a quiet stretch is not read");
  const thin = at(ms("14:45:00"), ms("14:55:00"));
  want(thin.n === 1 && due(thin, { to: ms("14:45:00") }, ms("14:55:00")).why === "thin", "one small window ten minutes after the last read waits");
  want(due(thin, { to: ms("14:45:00") }, ms("15:15:00")).why === "interval", "and is read once thirty minutes have passed since the last read");
  const ask = M.nowPrompt(f);
  want(ask.user === "Points:\n1. One window of {{big}} {{bigRights}} carried {{bigShare}} of the premium in {{stretch}}.\n2. The stretch leaned {{leanWord}}, {{leanShare}} of what was sided.\n\nWhat the slots will print:\n" +
    "{{big}}: SYX101, the name of the largest window\n{{bigRights}}: calls, that window's side, calls or puts\n{{bigShare}}: 50%, the share of the stretch's premium that one window carried\n" +
    "{{stretch}}: the first 5 minutes, the stretch this note covers, a whole phrase\n{{leanWord}}: bullish, the way that premium leaned, bullish or bearish\n{{leanShare}}: 85%, how much of the premium with a stated side leaned that way",
    "the model is shown the points and only the slots they use (" + ask.user + ")");
  want(M.NOW_SYSTEM.includes("under forty words") && M.NOW_SYSTEM.includes("Add no fact and no cause"), "and asked for one thought in two sentences");
  const vet = (x) => M.vetNow(JSON.stringify(x), f);
  const good = vet("Premium turned {{leanWord}} in {{stretch}}, {{leanShare}} of what was sided. It rests on one window of {{big}} {{bigRights}}, {{bigShare}} of the total.");
  want(good.ok && good.text === "Premium turned bullish in the first 5 minutes, 85% of what was sided. It rests on one window of SYX101 calls, 50% of the total.", "a slotted note is filled with the site's figures and one window may be typed (" + good.text + ")");
  const lower = vet("{{stretch}} leaned {{leanWord}}, on {{leanShare}} of what was sided. {{big}} led.");
  want(lower.ok && /^The first 5 minutes leaned/.test(lower.text), "a slot that opens a sentence is given its capital (" + lower.text + ")");
  const kept = vet("Premium in {{stretch}} leaned {{leanWord}}, {{leanShare}} of what was sided. Most of the premium sat in {{name1}}.");
  want(kept.ok && kept.dropped.length === 1 && kept.dropped[0].why === "share-typed" && !/sat/.test(kept.text), "a sentence with a share in words is dropped and the rest kept (" + JSON.stringify(kept.dropped) + ")");
  for (const [x, why] of [
    ["Premium in {{stretch}} was {{premium}} across 4 windows, {{leanShare}} of it {{leanWord}}.", "digit"],
    ["Premium in {{stretch}} was {{premium}} across four windows of {{big}}.", "number-word"],
    ["Premium in {{stretch}} was {{premium}} and buyers will chase {{name1}}.", "forecast"],
    ["Insiders sent {{premium}} into {{name1}} in {{stretch}}.", "who"],
    ["Premium in {{stretch}} was {{premium}}, a bullish tilt in {{name1}}.", "lean-typed"],
    ["Premium in {{stretch}} was {{premium}} in {{nameNine}}.", "unknown-slot"],
    ["Premium in {{stretch}} was {{premium}} against {{dayLeanWord}}.", "empty-slot"],
    ["Premium in {{stretch}} was {{premium}} in NVDA.", "entity"],
    ["Premium in {{stretch}} was {{premium}} in {{big}}", "unfinished"],
    ["Of {{premium}}, {{name1}} took {{name1Premium}}, {{bigShare}} of it in one window, {{leanShare}} of it {{leanWord}}.", "dense"],
  ]) {
    const v = vet(x);
    want(v.ok === false && v.why === why, "refused as " + why + ": " + x.slice(0, 60) + " (" + v.why + ")");
  }
  const bare = vet("{{premium}} was flagged.");
  want(bare.ok === false && bare.why === "ungrounded", "a note that prints fewer than two slots is ungrounded (" + bare.why + ")");
  const four = vet("{{big}} led. {{stretch}} leaned {{leanWord}}. {{name1}} took {{name1Premium}}. {{big}} had the largest window.");
  want(four.ok && four.dropped.length === 1 && four.dropped[0].why === "extra" && !/largest window/.test(four.text), "a fourth sentence is dropped as extra");
  for (const [name, x] of [["first", f], ["second", g], ["against the price", p], ["at the low", q]]) {
    const v = M.vetNow((M.ruleNow(x) || { raw: "" }).raw, x);
    want(v.ok && !v.dropped.length, "the rule's own note passes the checks a model's wording must pass: " + name + " " + JSON.stringify(v.dropped));
  }
  for (const [id, forms] of Object.entries(M.NOW_SAYS)) want(forms.length === 2 && forms.every((x) => /\.$/.test(x) && [...x.matchAll(/\{\{([^}]*)\}\}/g)].every((m) => Object.hasOwn(M.NOW_SLOTS, m[1]))), "every point is a sentence of known slots: " + id);
  const note = (session, to, x = "x.") => ({ v: M.NOW_READ.v, session, from: to - 300000, to, at: to + 1000, n: 3, tickers: [], text: x, llm: false, model: null, guard: "rule-mode" });
  const ring = M.ringOf([note("2026-12-07", ms("20:55:00", "2026-12-07")), note(DAY, ms("14:35:00"))], note(DAY, ms("14:40:00")), DAY);
  want(ring.length === 2 && ring.every((n) => n.session === DAY), "the ring keeps the session's own notes only");
  const long = Array.from({ length: 12 }, (_, i) => note(DAY, OPEN + (i + 1) * 300000));
  want(M.ringOf(long, note(DAY, OPEN + 13 * 300000), DAY).length === M.NOW_READ.ring, "and at most " + M.NOW_READ.ring + " of them");
  want(M.nowMode({ FLOWS_NOW_READ: "model" }) === "model" && M.nowMode({ FLOWS_NOW_READ: " Rule " }) === "rule" && M.nowMode({}) === "off" && M.nowMode({ FLOWS_NOW_READ: "on" }) === "off", "the switch: model, rule, anything else off");
  return bad;
}

const leafBad = leafBattery(LEAF);
deep(leafBad, [], "THE LEAF: the stretch's facts, the due rule, the vet and the rule's note");
checks += 40;

function liveRow(f, rows, readAt, session = DAY) {
  f.db.prepare("INSERT INTO flows_live (id, payload, read_at, session, cadence_s, source, writer, updated_at) VALUES ('live:alerts', ?, ?, ?, 300, 'worker', 'w', ?) " +
    "ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, read_at = excluded.read_at, session = excluded.session, updated_at = excluded.updated_at").run(JSON.stringify(record(rows, session)), readAt, session, readAt);
}
const nowRow = (f) => f.db.prepare("SELECT fingerprint, summary, ideas, llm, model, guard FROM flows_neuron WHERE scope = 'now'").get();
const docOf = (f) => { const r = nowRow(f); return r ? JSON.parse(r.ideas) : null; };

async function serverBattery(S) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const f = plainD1();
  const said = [];
  const say = async (facts) => { said.push(facts); return { by: "rule", guard: "now:refused" }; };
  const env = { DB: f.D1, FLOWS_NOW_READ: "rule" };
  liveRow(f, ALL, ms("14:35:00"));
  const t0 = f.trips.length;
  const r1 = await S.nowReadTick(env, ms("14:36:00"), { say, now: () => ms("14:36:05") });
  want(r1.wrote === true && r1.by === "rule", "the session's first read writes a note (" + JSON.stringify(r1) + ")");
  want(f.trips.length - t0 === 2, "in two trips: one read batch and one write (" + (f.trips.length - t0) + ")");
  want(said.length === 0, "rule mode asks no model");
  const d1 = docOf(f);
  want(d1 && d1.session === DAY && d1.lastTo === ms("14:35:00") && d1.sent === 1 && d1.ring.length === 1, "the row keeps the session, the stretch's end and the count (" + JSON.stringify(d1 && { s: d1.session, to: d1.lastTo, sent: d1.sent }) + ")");
  want(d1 && d1.ring[0].text === FIRST_TEXT && d1.ring[0].from === OPEN && d1.ring[0].n === 4, "the first stretch starts at the open (" + (d1 && d1.ring[0].text) + ")");
  want(nowRow(f).summary === FIRST_TEXT && nowRow(f).llm === 0 && nowRow(f).guard === "rule-mode", "the summary column holds the latest note");
  const r2 = await S.nowReadTick(env, ms("14:41:00"), { say, now: () => ms("14:41:05") });
  want(r2.skipped === "no-new-read", "a firing with no new read writes nothing (" + JSON.stringify(r2) + ")");
  liveRow(f, ALL, ms("14:45:00"));
  const r3 = await S.nowReadTick(env, ms("14:46:00"), { say, now: () => ms("14:46:05") });
  want(r3.skipped === "thin" && docOf(f).lastTo === ms("14:35:00") && docOf(f).ring.length === 1, "two windows ten minutes after the last read wait, keeping the stretch's start (" + JSON.stringify(r3) + ")");
  liveRow(f, ALL, ms("14:55:00"));
  const r4 = await S.nowReadTick(env, ms("14:56:00"), { say, now: () => ms("14:56:05") });
  const d4 = docOf(f);
  want(r4.wrote === true && r4.why === "flow" && d4.ring.length === 2 && d4.ring[1].from === ms("14:35:00") && d4.ring[1].n === 3 && d4.sent === 2, "a third window makes the stretch due, read from where the last read ended (" + JSON.stringify(d4.ring[1] && { from: d4.ring[1].from, n: d4.ring[1].n }) + ")");
  liveRow(f, ALL, ms("15:00:00"));
  const r5q = await S.nowReadTick(env, ms("15:01:00"), { say, now: () => ms("15:01:05") });
  want(r5q.skipped === "quiet", "a stretch with nothing new is quiet (" + JSON.stringify(r5q) + ")");
  liveRow(f, ALL, ms("15:30:00"));
  const r5 = await S.nowReadTick(env, ms("15:31:00"), { say, now: () => ms("15:31:05") });
  const d5 = docOf(f);
  want(r5.wrote === true && r5.why === "interval" && d5.ring[2].from === ms("14:55:00") && d5.ring[2].n === 1, "and one small window is read once thirty minutes have passed since the last read (" + JSON.stringify(r5) + ")");
  const body = await S.readNowBody(env, { at: ms("15:32:00"), label: (m) => "Label " + m });
  want(body.status === "ok" && body.notes.length === 3 && body.notes[0].from === ms("14:55:00") && body.notes[2].text === FIRST_TEXT, "the read route gives the newest note first (" + body.status + ")");
  want(body.sent === 3 && body.session === DAY && body.mode === "rule", "with the count, the session and the mode");
  const g = plainD1();
  const genv = { DB: g.D1, FLOWS_NOW_READ: "model" };
  liveRow(g, ALL, ms("14:35:00"));
  const asked = [];
  await S.nowReadTick(genv, ms("14:36:00"), { say: async (facts) => { asked.push(facts.n); return { by: "model", text: "Model text.", model: "@cf/x/model", guard: "now:trimmed:1" }; }, now: () => ms("14:36:05") });
  const gr = nowRow(g);
  want(asked.length === 1 && gr.llm === 1 && gr.model === "@cf/x/model" && gr.guard === "now:trimmed:1" && gr.summary === "Model text.", "model mode asks once and stores the model's note with its model and guard");
  const gb = await S.readNowBody(genv, { at: ms("14:37:00"), label: (m) => "Label " + m });
  want(gb.notes[0].llm === true && gb.notes[0].modelName === "Label @cf/x/model", "the route names the model by its label");
  const t = plainD1();
  liveRow(t, ALL, ms("14:35:00"));
  await S.nowReadTick({ DB: t.D1, FLOWS_NOW_READ: "model" }, ms("14:36:00"), { say: async () => { throw new Error("boom"); }, now: () => ms("14:36:05") });
  want(nowRow(t).llm === 0 && nowRow(t).guard === "unreachable" && nowRow(t).summary === FIRST_TEXT, "a model call that throws leaves the rule's note with its reason");
  const c = plainD1();
  liveRow(c, ALL, ms("14:35:00"));
  await S.nowReadTick({ DB: c.D1, FLOWS_NOW_READ: "model" }, ms("14:36:00"), {
    say: async () => {
      c.db.prepare("INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) VALUES ('now', 1, 'other', 'theirs', '{}', 0, NULL, NULL, 'x')").run();
      return { by: "rule", guard: "x" };
    },
    now: () => ms("14:36:05"),
  });
  want(nowRow(c).summary === "theirs", "a row another firing wrote while the model was asked is not overwritten");
  const n = plainD1();
  liveRow(n, ALL, ms("20:55:00", "2026-12-07"), "2026-12-07");
  const yday = { v: LEAF.NOW_READ.v, kind: "now", session: "2026-12-07", lastTo: ms("20:55:00", "2026-12-07"), sent: LEAF.NOW_READ.dayMax, ring: [] };
  n.db.prepare("INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) VALUES ('now', 1, ?, 'y', ?, 0, NULL, NULL, 'x')").run("2026-12-07|" + yday.lastTo, JSON.stringify(yday));
  liveRow(n, ALL.map((w) => ({ ...w, firstAt: w.firstAt.replace(DAY, NEXT), spanStart: w.spanStart.replace(DAY, NEXT) })), ms("14:35:00", NEXT), NEXT);
  const rn = await S.nowReadTick({ DB: n.D1, FLOWS_NOW_READ: "rule" }, ms("14:36:00", NEXT), { now: () => ms("14:36:05", NEXT) });
  const dn = docOf(n);
  want(rn.wrote === true && dn.session === NEXT && dn.sent === 1 && dn.ring.length === 1 && dn.ring[0].from === Date.parse(NEXT + "T14:30:00Z"), "a new session starts from its own open with a fresh count (" + JSON.stringify(rn) + ")");
  const beside = async (rows, set) => {
    const b = plainD1();
    liveRow(b, rows, ms("15:40:00"));
    for (const [id, body, readAt] of set) b.db.prepare("INSERT INTO flows_live (id, payload, read_at, session, cadence_s, source, writer, updated_at) VALUES (?, ?, ?, ?, 300, 'worker', 'w', ?)").run(id, typeof body === "string" ? body : JSON.stringify(body), readAt, DAY, readAt);
    b.db.prepare("INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) VALUES ('now', ?, 'f', 'y', ?, 0, NULL, NULL, 'x')").run(LEAF.NOW_READ.v, JSON.stringify({ v: LEAF.NOW_READ.v, kind: "now", session: DAY, lastTo: ms("15:30:00"), sent: 1, ring: [] }));
    await S.nowReadTick({ DB: b.D1, FLOWS_NOW_READ: "rule" }, ms("16:01:00"), { now: () => ms("16:01:05") });
    return nowRow(b).summary;
  };
  const late = [W.w1, W.w3, win({ t: "SYX202", firstAt: iso("15:36:00"), prem: 3000000, askPrem: 2700000, bidPrem: 100000 })];
  const low = { session: DAY, tide: tideOf([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, -20]) };
  const strips = { session: DAY, fields: ["px", "chg"], rows: { SYX202: [55, -0.031], SYX101: [1, null] } };
  const with1 = await beside(late, [["live:market", low, ms("15:40:00")], ["live:strips", strips, ms("15:39:00")]]);
  want(/^The market's net tide is at its low of the day, \u2212\$20\.0M\./.test(with1) && /SYX202 drew bullish premium while the stock is down 3\.1% today\./.test(with1), "THE SERVER reads the tide and the prices beside the windows (" + with1 + ")");
  const old = await beside(late, [["live:market", low, ms("15:24:00")], ["live:strips", { ...strips, session: "2026-12-07" }, ms("15:39:00")]]);
  want(!/tide/.test(old) && !/stock/.test(old), "a tide read sixteen minutes before the windows, and prices of another session, are left out (" + old + ")");
  const torn = await beside(late, [["live:market", "{", ms("15:40:00")], ["live:strips", { session: DAY, rows: {} }, ms("15:40:00")]]);
  want(torn === old, "and a row that cannot be read changes nothing (" + torn + ")");
  const o = plainD1();
  const before = o.trips.length;
  const off = await S.nowReadTick({ DB: o.D1 }, ms("14:36:00"), {});
  want(off.skipped === "off" && o.trips.length === before, "with the switch off nothing is read");
  const ob = await S.readNowBody({ DB: o.D1 }, { at: 1 });
  want(ob.status === "off" && o.trips.length === before, "and the route says off without a read");
  const p = plainD1();
  const pb = await S.readNowBody({ DB: p.D1, FLOWS_NOW_READ: "model" }, { at: 1 });
  want(pb.status === "pending" && pb.notes.length === 0, "before the first note the route is pending");
  p.fail(/flows_neuron/);
  const ub = await S.readNowBody({ DB: p.D1, FLOWS_NOW_READ: "model" }, { at: 1 });
  want(ub.status === "unavailable" && ub.why === "store", "a store that cannot be read is unavailable, not pending (" + ub.status + ")");
  return bad;
}

deep(await serverBattery(SERVER), [], "THE SERVER: stretches, the write, the route body and the switch");
checks += 24;

const LEAF_PLANTS = [
  ["puts counted like calls", [["addEntry(bull, right === \"call\" ? e : { ...e, A: e.B, B: e.A });", "addEntry(bull, e);"]]],
  ["arrival read from the window's start", [["  const t = msOf(row && row.firstAt);\n  if (Number.isFinite(t)) return t;\n", ""]]],
  ["a window at the stretch's end left out", [["if (at === null || at <= fromMs || at > toMs) continue;", "if (at === null || at <= fromMs || at >= toMs) continue;"]]],
  ["the day's cap ignored", [["  if (sent >= NOW_READ.dayMax) return { due: false, why: \"day-max\" };\n", ""]]],
  ["a typed digit kept", [["  if (DIGIT.test(bare)) return { ok: false, why: \"digit\", culprit: (/\\S*[0-9]\\S*/.exec(bare) || [\"\"])[0] };\n", ""]]],
  ["a typed lean kept", [["  if (lean) return { ok: false, why: \"lean-typed\", culprit: lean[0] };\n", ""]]],
  ["a typed share kept", [["  if (share) return { ok: false, why: \"share-typed\", culprit: share[0] };\n", ""]]],
  ["a crowded sentence kept", [["  if (figures.length > NOW_READ.figuresEach) return { ok: false, why: \"dense\", culprit: figures.join(\",\") };\n", ""]]],
  ["words counted as figures", [["k !== \"stretch\" && /\\d/.test(facts.slots[k])", "true"]]],
  ["one window refused as a number", [[".replace(ONE_WINDOW, \"$1\")", ""]]],
  ["a note with too few slots kept", [["  if (used.size < NOW_READ.slotsMin) return { ok: false, why: \"ungrounded\", culprit: [...used].join(\",\"), dropped };\n", ""]]],
  ["the ring keeps other sessions", [["filter((n) => validNow(n) && n.session === session)", "filter((n) => validNow(n))"]]],
  ["the thin rule reads every stretch", [["  if (since >= NOW_READ.quietMs) return { due: true, why: \"interval\" };\n  return { due: false, why: \"thin\" };", "  return { due: true, why: \"interval\" };"]]],
  ["a note of another session read as the stretch before", [["prev && prev.session === session && Array.isArray(prev.tickers) && prev.tickers[0]", "prev && Array.isArray(prev.tickers) && prev.tickers[0]"]]],
  ["the lean margin dropped", [["if (read.share >= 0.5 + NOW_READ.leanMargin) return \"bullish\";", "if (read.share >= 0.5) return \"bullish\";"]]],
  ["the week counted from the expiry backwards", [["exp >= base && (exp - base) / 86400000 <= NOW_READ.shortDays", "(exp - base) / 86400000 <= NOW_READ.shortDays"]]],
  ["the day's lean read from the stretch", [["dayLean = held.length > rows.length ? leanOf(held) : null;", "dayLean = leanOf(rows);"]]],
  ["premium with the price said to be against it", [["if ((word === \"bullish\") !== move > 0) return", "if ((word === \"bullish\") === move > 0) return"]]],
  ["any move called a move", [["Math.abs(move) < STORY.price", "Math.abs(move) < 0"]]],
  ["the pace upside down", [["(premium / (toMs - fromMs)) / (premiumOf(early) / (fromMs - open))", "(premiumOf(early) / (fromMs - open)) / (premium / (toMs - fromMs))"]]],
  ["every stretch called the last", [["(finite(open) && fromMs === open ? \"the first \" : \"the last \")", "\"the last \""]]],
  ["the model shown every slot", [["for (const k of shown) lines.push", "for (const k of Object.keys(facts.slots)) lines.push"]]],
  ["a slot that opens a sentence left small", [["return text.replace(/(^|[.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase());", "return text;"]]],
  ["the leader's return not said", [["facts.stayed ? \"stayed\" : \"led\"", "\"led\""]]],
  ["shares rounded from a ratio", [["formatFixed((100 * premiumOf(rows.filter(test))) / total, { dp: 0, suffix: \"%\" })", "percent(premiumOf(rows.filter(test)) / total)"]]],
];
for (const [title, transforms] of LEAF_PLANTS) {
  const M = await loadMutated("shared/flows-neuron-now.js", transforms);
  const got = leafBattery(M);
  ok(got.length > 0, "PLANTED (leaf): " + title + " must fail the leaf battery");
}

const STORY_PLANTS = [
  ["a lean with the day called a turn", [["if (side && day && side !== day) add(\"turn\"", "if (side && day) add(\"turn\""]]],
  ["any lean past the day's called harder", [["own(side, s) - own(side, d) >= STORY.harder", "own(side, s) >= own(side, d)"]]],
  ["the flow behind a finding not weighed", [["  const mass = Math.min(1, read.windows / STORY.windows) * (finite(read.pace) ? Math.min(1, 0.4 + read.pace) : 1);", "  const mass = 1;"]]],
  ["the tide read past the stretch", [[" && at <= toMs && (!pts.length", " && (!pts.length"]]],
  ["an old tide read as now", [["  if (toMs - last.at > 15 * 60000) return null;\n", ""]]],
  ["the low called the high", [["<= STORY.edge * span ? \"low\"", "<= STORY.edge * span ? \"high\""]]],
  ["the usual step read as the largest", [["const usual = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;", "const usual = sorted[sorted.length - 1];"]]],
  ["one of two windows called the one", [["read.windows >= STORY.windows && finite(read.bigShare)", "finite(read.bigShare)"]]],
  ["a single window's expiry called a pattern", [["if (read.windows > 1 && finite(read.short)", "if (finite(read.short)"]]],
  ["the lightest first", [["b.weight - a.weight", "a.weight - b.weight"]]],
  ["no limit to what stands out", [[".slice(0, STORY.most)", ""]]],
  ["a missing pace read as thin", [["finite(read.pace) && read.pace <= STORY.quiet", "read.pace <= STORY.quiet"]]],
];
for (const [title, transforms] of STORY_PLANTS) {
  const M = await loadMutated("shared/flows-now-story.js", transforms);
  ok(storyBattery(M).length > 0, "PLANTED (findings): " + title + " must fail the findings' battery");
}

const SERVER_PLANTS = [
  ["every stretch from the open", [["const fromMs = same && state.lastTo !== null ? state.lastTo : open;", "const fromMs = open;"]]],
  ["no compare-and-set on the write", [["\"llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at \" +\n  \"WHERE flows_neuron.fingerprint = ?\";", "\"llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at\";"], [".bind(NOW_READ.v, w.fingerprint, w.summary, w.ideas, w.llm, w.model, w.guard, w.generatedAt, w.expect).run();", ".bind(NOW_READ.v, w.fingerprint, w.summary, w.ideas, w.llm, w.model, w.guard, w.generatedAt).run();"]]],
  ["yesterday's count carried into a new session", [["const sent = same ? state.sent : 0;", "const sent = state.sent;"]]],
  ["the route gives the oldest note first", [["const notes = state.ring.slice().reverse().map", "const notes = state.ring.slice().map"]]],
  ["the model's note dropped", [["if (said && said.by === \"model\" && typeof said.text === \"string\" && said.text) {", "if (false) {"]]],
  ["an old tide laid beside new windows", [["!(Math.abs(Number(row.read_at) - live.toMs) <= NOW_BESIDE_MS)", "false"]]],
  ["another session's prices read as today's", [["body && typeof body === \"object\" && body.session === live.session ? body : null", "body && typeof body === \"object\" ? body : null"]]],
  ["the tide not read", [["tide: market && market.tide", "tide: null"]]],
  ["rule mode asks the model", [["if (mode === \"model\" && typeof say === \"function\") {", "if (typeof say === \"function\") {"]]],
  ["a store fault read as pending", [["  } catch {\n    return { ...(mode === \"off\" ? nowBody(null, { mode, at, label }) : { v: NOW_READ.v, mode, status: \"unavailable\", why: \"store\", session: null, notes: [], sent: 0, debrief: null }),\n      night: night ? nightUnread(nm) : nightBody(null, { mode: nm, at, label }) };\n  }", "  } catch {\n    got = {};\n  }"]]],
];
for (const [title, transforms] of SERVER_PLANTS) {
  const S = await loadMutated("server/neuron-now.js", transforms);
  const got = await serverBattery(S);
  ok(got.length > 0, "PLANTED (server): " + title + " must fail the server battery");
}

{
  const H = await import("./dossier-harness.mjs");
  const G = await import("./lib/ai-guard.mjs");
  deep(G.checkModelCalls(G.modelCallReport()), [], "the live read's model call passes the static guard: one capped binding, the broker's aiDeps, a spend reader");
  const Wk = (await import("../worker.js?neuronnow=1")).default;
  const MODEL = "@cf/deepseek-ai/deepseek-v4.1-flash-1017";
  const ASK = "@cf/zai-org/glm-4.7-flash";
  const today = new Date().toISOString().slice(0, 10);
  const world = (reply, extra = {}) => {
    const f = H.fakeD1();
    const calls = [];
    const ai = { reply, run: async (model, input) => { calls.push({ model, input }); return { response: ai.reply, usage: { prompt_tokens: 700, completion_tokens: 90 } }; } };
    const env = { DB: f.D1, AI: G.guardAi(ai), FLOWS_ASK_MODEL: ASK, FLOWS_ASK_FALLBACK_MODEL: "", FLOWS_ASK_NEURONS: "5500,36400", FLOWS_READ_MODEL: MODEL, FLOWS_READ_NEURONS: "1600,3200",
      FLOWS_AI_DAILY_CAP_NEURONS: "1000", FLOWS_NOW_READ: "model", FLOWS_LIVE_MODE: "off", ...extra };
    const fire = async (at) => {
      const background = [];
      await Wk.scheduled({ cron: "1-59/5 13-21 * * MON-FRI", scheduledTime: at }, env, { waitUntil: (p) => background.push(Promise.resolve(p)) });
      await Promise.allSettled(background);
    };
    const outcomes = () => f.db.prepare("SELECT surface, outcome, reason, n FROM flows_ai_outcome WHERE surface = 'now' ORDER BY outcome").all().map((r) => ({ ...r }));
    const spend = (milli) => f.db.prepare("INSERT INTO flows_ai_meter (day, model, calls, tokens_in, milli) VALUES (?, ?, 1, 1000, ?)").run(today, MODEL, milli);
    const row = () => f.db.prepare("SELECT summary, llm, model, guard FROM flows_neuron WHERE scope = 'now'").get();
    return { f, ai, calls, env, fire, outcomes, spend, row };
  };
  const at = ms("14:36:00");
  const before = G.aiGuardStats().allowed;
  const facts = LEAF.nowFacts(record(ALL), { fromMs: OPEN, toMs: ms("14:35:00"), session: DAY });
  {
    const w = world("Premium in {{stretch}} leaned {{leanWord}}, {{leanShare}} of what was sided, with one window of {{big}} {{bigRights}} carrying {{bigShare}} of it.");
    liveRow(w.f, ALL, ms("14:35:00"));
    await w.fire(at);
    const r = w.row();
    ok(r && r.llm === 1 && r.model === MODEL && r.guard === null && r.summary === "Premium in the first 5 minutes leaned bullish, 85% of what was sided, with one window of SYX101 calls carrying 50% of it.",
      "THE SESSION FIRING: after the pass, the Neuron reads the new windows and its vetted note is stored with the site's figures (" + JSON.stringify(r) + ")");
    ok(w.calls.length === 1 && w.calls[0].model === MODEL, "the reading's own model is asked first, once");
    ok(w.calls[0].input.messages[0].content === LEAF.NOW_SYSTEM && w.calls[0].input.messages[1].content === LEAF.nowPrompt(facts).user, "with the leaf's own prompt");
    deep(w.outcomes(), [{ surface: "now", outcome: "clean", reason: "", n: 1 }], "and the outcome is recorded under its own surface");
    eq(w.f.db.prepare("SELECT count(*) AS n FROM flows_ai_hold").get().n, 0, "its hold is dropped once the spend is settled");
    const route = await H.client(w.f.D1, { FLOWS_NOW_READ: "model", FLOWS_READ_MODEL: MODEL, FLOWS_ASK_MODEL: ASK });
    const got = await route("/api/flows/neuron-live");
    ok(got.res.status === 200 && got.body.status === "ok" && got.body.notes.length === 1 && got.body.notes[0].llm === true && /deepseek/i.test(got.body.notes[0].modelName || ""),
      "THE ROUTE: a member reads the note, newest first, with the model's name (" + JSON.stringify(got.body).slice(0, 200) + ")");
    eq(got.res.headers.get("cache-control"), "no-store", "and it is never cached");
    const post = await route("/api/flows/neuron-live", { method: "POST" });
    eq(post.res.status, 405, "a POST is refused");
    const anon = await (await import("../worker.js?neuronnow=2")).default.fetch(new Request("https://anilkaya.org/api/flows/neuron-live"), { DB: w.f.D1, SESSION_SECRET: H.SESSION_SECRET }, { waitUntil() {} });
    eq(anon.status, 401, "and a reader with no session gets nothing");
  }
  {
    const w = world("Insiders sent {{bigShare}} of it into {{big}} in {{stretch}}.");
    liveRow(w.f, ALL, ms("14:35:00"));
    await w.fire(at);
    const r = w.row();
    ok(r.llm === 0 && r.guard === "now:refused" && r.summary === FIRST_TEXT, "a reply that names who traded is refused and the rule's note stands (" + r.guard + ")");
    deep(w.outcomes(), [{ surface: "now", outcome: "refused", reason: "now:refused", n: 1 }], "recorded as refused");
  }
  {
    const w = world("Premium in {{stretch}} leaned {{leanWord}}, {{leanShare}} of what was sided, with one window of {{big}} {{bigRights}} carrying {{bigShare}} of it. Buyers will chase {{big}}.");
    liveRow(w.f, ALL, ms("14:35:00"));
    await w.fire(at);
    const r = w.row();
    ok(r.llm === 1 && r.guard === "now:trimmed:1" && !/chase/.test(r.summary), "a reply with one failing sentence keeps the rest (" + r.guard + ")");
    deep(w.outcomes(), [{ surface: "now", outcome: "trimmed", reason: "now:trimmed:N", n: 1 }], "recorded as trimmed");
  }
  {
    const p = LEAF.nowPrompt(facts);
    const hold = holdMilli({ FLOWS_ASK_MODEL: ASK, FLOWS_ASK_NEURONS: "5500,36400", FLOWS_READ_MODEL: MODEL, FLOWS_READ_NEURONS: "1600,3200" }, MODEL,
      modelInput(MODEL, [{ role: "system", content: p.system }, { role: "user", content: p.user }], { maxTokens: LEAF.NOW_READ.maxTokens, temperature: LEAF.NOW_READ.temperature }));
    const share = Math.floor(1000 * LEAF.NOW_READ.share) * 1000;
    ok(hold > 0 && hold < share, "THE LIVE READ'S HOLD: a call reserves at most " + Math.ceil(hold / 1000) + " neurons before the model is asked");
    const w = world("Premium in {{stretch}} leaned {{leanWord}}, {{leanShare}} of what was sided, with one window of {{big}} {{bigRights}} carrying {{bigShare}} of it.");
    liveRow(w.f, ALL, ms("14:35:00"));
    w.spend(share - hold);
    await w.fire(at);
    ok(w.calls.length === 1 && w.row().llm === 1, "THE SHARE: with the day's spend under " + LEAF.NOW_READ.share * 100 + "% of the cap by exactly the hold, the model is asked");
    const v = world("Premium in {{stretch}} leaned {{leanWord}}, {{leanShare}} of what was sided, with one window of {{big}} {{bigRights}} carrying {{bigShare}} of it.");
    liveRow(v.f, ALL, ms("14:35:00"));
    v.spend(share - hold + 1);
    await v.fire(at);
    ok(v.calls.length === 0 && v.row().llm === 0 && /budget/.test(String(v.row().guard)), "and one milli-neuron more is refused, the rule's note standing (" + v.row().guard + ")");
  }
  for (const [mode, label] of [[undefined, "unset"], ["off", "off"]]) {
    const w = world("x", { FLOWS_NOW_READ: mode });
    liveRow(w.f, ALL, ms("14:35:00"));
    await w.fire(at);
    ok(w.calls.length === 0 && !w.row(), "with the switch " + label + " no model is asked and nothing is written");
  }
  {
    const w = world("x", { FLOWS_NOW_READ: "rule" });
    liveRow(w.f, ALL, ms("14:35:00"));
    await w.fire(at);
    ok(w.calls.length === 0 && w.row().summary === FIRST_TEXT, "rule mode writes the rule's note and asks no model");
  }
  ok(G.aiGuardStats().allowed - before === 4 && G.aiGuardStats().refused === 0, "every model call went through cappedAi (" + JSON.stringify(G.aiGuardStats()).slice(0, 80) + ")");
}

console.log(`✓ flows-neuron-now: ${checks} checks — the Neuron's live read: what stands out of a stretch of flagged windows (a turn against the day, the tide at an edge of its day, one window, a thin or heavy pace, premium against the price) weighed by the flow behind it, two or three points joined by a model that writes slots and never a figure, refused sentence by sentence; the same points stand when the model is refused, unreachable, out of its 90% share or switched off; one read batch, a compare-and-set write, the route newest first, and ${LEAF_PLANTS.length + STORY_PLANTS.length + SERVER_PLANTS.length} planted wrong builds that each fail`);
