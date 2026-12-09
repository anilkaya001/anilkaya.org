import assert from "node:assert/strict";
import * as LEAF from "../shared/flows-neuron-now.js";
import * as SERVER from "../server/neuron-now.js";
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

const FIRST_TEXT = "From 17:30 TRT to 17:35 TRT, 4 flagged windows drew $4.00M, led by SYX101 at $2.50M. The larger side was 80% calls, and the largest window was SYX101 call at the $130 strike for $2.00M. The premium with a stated side was 85% bullish by convention. This was 31% of the session's flagged premium so far.";

function leafBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const f = M.nowFacts(record(ALL), { fromMs: OPEN, toMs: ms("14:35:00"), session: DAY });
  const s = f.slots;
  want(f.n === 4, "the stretch holds the four windows that arrived after the open and by its end, by first-seen time (" + f.n + ")");
  want(s.from === "17:30 TRT" && s.to === "17:35 TRT", "the stretch's ends in TRT (" + s.from + " " + s.to + ")");
  want(s.windows === "4" && s.premium === "$4.00M", "count and premium (" + s.windows + " " + s.premium + ")");
  want(s.rightSaid === "80% calls", "the larger right and its share (" + s.rightSaid + ")");
  want(s.leanSaid === "85% bullish by convention", "puts on the bid side count as bullish: 2.85M of 3.35M sided (" + s.leanSaid + ")");
  want(s.sided === "84%", "the sided share, 3.35M of 4.00M (" + s.sided + ")");
  want(s.sweepShare === "80%" && s.openingShare === "50%" && s.shortShare === "58%", "sweep, opening and within-the-week shares, half away from zero (" + s.sweepShare + " " + s.openingShare + " " + s.shortShare + ")");
  want(s.name1 === "SYX101" && s.name1Premium === "$2.50M" && s.name1Windows === "2" && s.name1Right === "calls" && s.name1Lean === "bullish", "the first name (" + [s.name1, s.name1Premium, s.name1Windows, s.name1Right, s.name1Lean].join(" ") + ")");
  want(s.name2 === "SYX202" && s.name2Premium === "$1.20M" && s.name3 === "SYX303" && s.name3Premium === "$300K", "names by premium (" + [s.name2, s.name2Premium, s.name3, s.name3Premium].join(" ") + ")");
  want(!("name3Lean" in s), "a name with no stated side has no lean slot");
  want(s.big === "SYX101" && s.bigRight === "call" && s.bigStrike === "$130" && s.bigExpiry === "2026-12-12" && s.bigPremium === "$2.00M", "the largest window");
  want(s.dayWindows === "5" && s.dayPremium === "$13.0M", "the session so far counts the window before the open too (" + s.dayWindows + " " + s.dayPremium + ")");
  const g = M.nowFacts(record(ALL), { fromMs: ms("14:35:00"), toMs: ms("14:45:00"), session: DAY });
  want(g.n === 2 && g.slots.name1 === "SYX202" && g.slots.name2 === "SYX404", "the next stretch starts after the last one's end (" + g.n + ")");
  want(g.slots.leanSaid === "87% bullish by convention", "a stretch of a bid-side put and an ask-side call: 0.7M + 0.3M bullish of 1.15M sided (" + g.slots.leanSaid + ")");
  const prevNote = { v: M.NOW_READ.v, session: DAY, from: OPEN, to: ms("14:35:00"), at: ms("14:35:00") + 1000, n: f.n, premium: f.premium, tickers: f.tickers.slice(0, 3), text: "x.", llm: false, model: null, guard: null };
  const h = M.nowFacts(record(ALL), { fromMs: ms("14:35:00"), toMs: ms("14:45:00"), session: DAY, prev: prevNote });
  want(h.slots.dayShare === "9%", "the stretch's share of the session so far, 1.3M of 14.3M (" + h.slots.dayShare + ")");
  want(h.slots.vsPrev === "0.3x the premium of the stretch before", "against the stretch before, 1.3M over 4.0M (" + h.slots.vsPrev + ")");
  want(h.slots.carry === "SYX202 also led the stretch before", "a leading name that led before is named (" + h.slots.carry + ")");
  want(h.slots.bigShare === "69%" && !("topShare" in h.slots), "the largest window's share; no top-three share under four windows (" + h.slots.bigShare + ")");
  want(!("dayLeanSaid" in h.slots), "the session's lean is withheld while too little of its premium has a stated side (the 9M window before the open states none)");
  const sided = M.nowFacts(record(ALL.filter((r) => r !== W.pre)), { fromMs: ms("14:35:00"), toMs: ms("14:45:00"), session: DAY, prev: prevNote });
  want(/ by convention$/.test(sided.slots.dayLeanSaid || ""), "the session's lean by the same convention once enough is sided (" + sided.slots.dayLeanSaid + ")");
  want(s.dayShare === "31%" && !("vsPrev" in s) && !("carry" in s), "a first stretch is compared with the session before it only: its share, no earlier stretch (" + s.dayShare + ")");
  const alone = M.nowFacts(record([W.w1]), { fromMs: OPEN, toMs: ms("14:35:00"), session: DAY });
  want(!("dayShare" in alone.slots) && !("dayLeanSaid" in alone.slots), "with nothing held before the stretch there is no share of the session to say");
  const lvl = M.nowFacts(record(ALL), { fromMs: ms("14:35:00"), toMs: ms("14:45:00"), session: DAY, prev: { ...prevNote, premium: 1250000 } });
  want(lvl.slots.vsPrev === "level with the stretch before in premium", "within a quarter of the stretch before is level (" + lvl.slots.vsPrev + ")");
  const other = M.nowFacts(record(ALL), { fromMs: ms("14:35:00"), toMs: ms("14:45:00"), session: DAY, prev: { ...prevNote, session: "2026-12-07" } });
  want(!("vsPrev" in other.slots) && !("carry" in other.slots), "a note of another session is no comparison");
  want(M.vetNow("From {{from}} to {{to}}, {{windows}} windows drew {{premium}}. {{carry}}. The stretch carried {{dayShare}} of the session so far; this was {{vsPrev}}.", h).ok, "a context sentence made of the context slots passes the vet");
  const ctxRule = M.ruleNow(h);
  want(ctxRule && /^From 17:35 TRT to 17:45 TRT, 2 flagged windows drew \$1\.30M, 0\.3x the premium of the stretch before, led by SYX202 at \$900K\./.test(ctxRule.text) && /This was 9% of the session's flagged premium so far; SYX202 also led the stretch before\.$/.test(ctxRule.text) && M.vetNow(ctxRule.raw, h).ok, "the rule's note leads with the comparison and the leader, carries the context and passes the vet (" + (ctxRule && ctxRule.text) + ")");
  const lone = M.vetNow("From {{from}} to {{to}}, {{windows}} flagged windows drew {{premium}}, led by {{name1}} at {{name1Premium}}. {{carry}}", h);
  want(lone.ok && /SYX202 also led the stretch before\.$/.test(lone.text), "a carry slot left without its full stop is closed (" + lone.text + ")");
  want(M.NOW_SYSTEM.includes("never more than four") && M.NOW_SYSTEM.includes("led by {{name1}} at {{name1Premium}}") && M.NOW_SYSTEM.includes("{{vsPrev}}") && M.NOW_SYSTEM.includes("Put the full stop right after the last slot"), "the prompt asks for four sentences at most, a first sentence that can be read alone and its frames");
  const one = M.nowFacts(record([win({ prem: 2000000 })]), { fromMs: OPEN, toMs: ms("14:35:00"), session: DAY });
  want(/^From 17:30 TRT to 17:35 TRT, 1 flagged window drew \$2\.00M/.test(M.ruleNow(one).text), "one window is said in the singular (" + M.ruleNow(one).text + ")");
  want(M.nowNote(h, { text: "x.", llm: false }, 1).premium === h.premium, "the note keeps its premium for the next stretch");
  const even = M.nowFacts(record([win({ t: "SYX707", prem: 1000000, askPrem: 520000, bidPrem: 480000 })]), { fromMs: OPEN, toMs: ms("14:35:00"), session: DAY });
  want(even.slots.leanSaid === "evenly by convention" && even.slots.name1Lean === "balanced", "a 52% share is inside the margin and read as even (" + even.slots.leanSaid + ")");
  const past = M.nowFacts(record([win({ t: "SYX808", exp: "2026-12-05" }), win({ t: "SYX809", exp: "2026-12-15" })]), { fromMs: OPEN, toMs: ms("14:35:00"), session: DAY });
  want(past.slots.shortShare === "50%", "an expiry dated before the session is not counted within the week, one seven days on is (" + past.slots.shortShare + ")");
  const q = M.nowFacts(record(ALL), { fromMs: ms("14:52:00"), toMs: ms("15:00:00"), session: DAY });
  want(q.n === 0 && !("windows" in q.slots) && !("premium" in q.slots), "an empty stretch prints no count and no premium");
  const due = (facts, prev, at, sent = 0) => M.nowDue(facts, prev, { at, sent });
  want(due(f, null, ms("14:35:00")).why === "flow", "four windows and $4M are due as flow");
  want(due(f, null, ms("14:35:00"), M.NOW_READ.dayMax).why === "day-max", "the day's cap stops a read");
  want(due(q, null, ms("15:00:00")).why === "quiet", "a quiet stretch is not read");
  const thin = M.nowFacts(record(ALL), { fromMs: ms("14:45:00"), toMs: ms("14:55:00"), session: DAY });
  want(thin.n === 1 && due(thin, { to: ms("14:45:00") }, ms("14:55:00")).why === "thin", "one small window ten minutes after the last read waits");
  want(due(thin, { to: ms("14:45:00") }, ms("15:15:00")).why === "interval", "and is read once thirty minutes have passed since the last read");
  const vet = (text) => M.vetNow(JSON.stringify(text), f);
  const good = vet("From {{from}} to {{to}}, {{windows}} flagged windows drew {{premium}}, {{rightSaid}}. Most of the premium sat in {{name1}} {{name1Right}}.");
  want(good.ok === true && good.dropped.length === 1 && good.dropped[0].why === "share-typed" && !/premium sat/.test(good.text), "a sentence with a share in words is dropped and the rest kept: the share slots carry every share (" + JSON.stringify(good.dropped) + ")");
  const clean = vet("From {{from}} to {{to}}, {{windows}} flagged windows drew {{premium}}, {{rightSaid}}. The largest single window was {{big}} {{bigRight}} at {{bigStrike}} for {{bigPremium}}.");
  want(clean.ok && clean.text === "From 17:30 TRT to 17:35 TRT, 4 flagged windows drew $4.00M, 80% calls. The largest single window was SYX101 call at $130 for $2.00M.", "a slotted note is filled with the site's figures and the largest-single idiom is read as one word (" + (clean.text || clean.why) + ")");
  for (const [text, why] of [
    ["From {{from}} to {{to}}, 4 windows drew {{premium}}, {{rightSaid}}.", "digit"],
    ["From {{from}} to {{to}}, four windows drew {{premium}}, {{rightSaid}}.", "number-word"],
    ["From {{from}} to {{to}}, {{windows}} windows drew {{premium}} and buyers will chase {{name1}}.", "forecast"],
    ["Insiders sent {{premium}} into {{name1}} from {{from}} to {{to}} across {{windows}} windows.", "who"],
    ["From {{from}} to {{to}}, {{windows}} windows drew {{premium}}, a bullish tilt in {{name1}}.", "lean-typed"],
    ["From {{from}} to {{to}}, {{windows}} windows drew {{premium}} in {{nameNine}}.", "unknown-slot"],
    ["From {{from}} to {{to}}, {{windows}} windows drew {{premium}} in {{name3Lean}}.", "empty-slot"],
    ["From {{from}} to {{to}}, {{windows}} windows drew {{premium}} in NVDA.", "entity"],
    ["From {{from}} to {{to}}, {{windows}} windows drew {{premium}}", "unfinished"],
  ]) {
    const v = vet(text);
    want(v.ok === false && v.why === why, "refused as " + why + ": " + text.slice(0, 60) + " (" + v.why + ")");
  }
  const thinNote = vet("{{premium}} was flagged.");
  want(thinNote.ok === false && thinNote.why === "ungrounded", "a note that prints fewer than three figures is ungrounded (" + thinNote.why + ")");
  const four = vet("From {{from}} to {{to}}, {{windows}} windows drew {{premium}}. {{name1}} led with {{name1Premium}}. {{name2}} followed with {{name2Premium}}. {{name3}} drew {{name3Premium}}. {{big}} had the largest window.");
  want(four.ok && four.dropped.length === 1 && four.dropped[0].why === "extra" && !/largest window/.test(four.text) && /SYX303/.test(four.text), "a fifth sentence is dropped as extra");
  const rule = M.ruleNow(f);
  want(rule && rule.text === FIRST_TEXT, "the rule's note (" + (rule && rule.text) + ")");
  want(rule && M.vetNow(rule.raw, f).ok, "and passes the checks a model's wording must pass");
  const note = (session, to, text = "x.") => ({ v: M.NOW_READ.v, session, from: to - 300000, to, at: to + 1000, n: 3, tickers: [], text, llm: false, model: null, guard: "rule-mode" });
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
  const yday = { v: 1, kind: "now", session: "2026-12-07", lastTo: ms("20:55:00", "2026-12-07"), sent: LEAF.NOW_READ.dayMax, ring: [] };
  n.db.prepare("INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) VALUES ('now', 1, ?, 'y', ?, 0, NULL, NULL, 'x')").run("2026-12-07|" + yday.lastTo, JSON.stringify(yday));
  liveRow(n, ALL.map((w) => ({ ...w, firstAt: w.firstAt.replace(DAY, NEXT), spanStart: w.spanStart.replace(DAY, NEXT) })), ms("14:35:00", NEXT), NEXT);
  const rn = await S.nowReadTick({ DB: n.D1, FLOWS_NOW_READ: "rule" }, ms("14:36:00", NEXT), { now: () => ms("14:36:05", NEXT) });
  const dn = docOf(n);
  want(rn.wrote === true && dn.session === NEXT && dn.sent === 1 && dn.ring.length === 1 && dn.ring[0].from === Date.parse(NEXT + "T14:30:00Z"), "a new session starts from its own open with a fresh count (" + JSON.stringify(rn) + ")");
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
  ["a note with too few figures kept", [["  if (used.size < NOW_READ.slotsMin) return { ok: false, why: \"ungrounded\", culprit: [...used].join(\",\"), dropped };\n", ""]]],
  ["the ring keeps other sessions", [["filter((n) => validNow(n) && n.session === session)", "filter((n) => validNow(n))"]]],
  ["the thin rule reads every stretch", [["  if (since >= NOW_READ.quietMs) return { due: true, why: \"interval\" };\n  return { due: false, why: \"thin\" };", "  return { due: true, why: \"interval\" };"]]],
  ["a note of another session read as the stretch before", [["const before = prev && prev.session === session && Array.isArray(prev.tickers)", "const before = prev && Array.isArray(prev.tickers)"], ["put(\"vsPrev\", prev && prev.session === session ? versus(premium, prev) : null);", "put(\"vsPrev\", prev ? versus(premium, prev) : null);"]]],
  ["the comparison upside down", [["const r = premium / prev.premium;", "const r = prev.premium / premium;"]]],
  ["a share of the session with nothing held before", [["const earlier = held.length > rows.length;", "const earlier = true;"]]],
  ["a lone carry slot left without its full stop", [["    const s = /^\\{\\{\\s*carry\\s*\\}\\}$/.test(part) ? part + \".\" : part;", "    const s = part;"]]],
  ["one window said in the plural", [[".replace(/\\b1 (flagged )?windows\\b/g, \"1 $1window\")", ""]]],
  ["the comparison left out of the rule's first sentence", [["(s.vsPrev ? \", {{vsPrev}}\" : \"\") + (s.name1", "(s.name1"]]],
  ["the lean margin dropped", [["if (read.share >= 0.5 + NOW_READ.leanMargin) return \"bullish\";", "if (read.share >= 0.5) return \"bullish\";"]]],
  ["the week counted from the expiry backwards", [["exp >= base && (exp - base) / 86400000 <= NOW_READ.shortDays", "(exp - base) / 86400000 <= NOW_READ.shortDays"]]],
];
for (const [title, transforms] of LEAF_PLANTS) {
  const M = await loadMutated("shared/flows-neuron-now.js", transforms);
  const got = leafBattery(M);
  ok(got.length > 0, "PLANTED (leaf): " + title + " must fail the leaf battery");
}

const SERVER_PLANTS = [
  ["every stretch from the open", [["const fromMs = same && state.lastTo !== null ? state.lastTo : open;", "const fromMs = open;"]]],
  ["no compare-and-set on the write", [["\"llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at \" +\n  \"WHERE flows_neuron.fingerprint = ?\";", "\"llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at\";"], [".bind(NOW_READ.v, w.fingerprint, w.summary, w.ideas, w.llm, w.model, w.guard, w.generatedAt, w.expect).run();", ".bind(NOW_READ.v, w.fingerprint, w.summary, w.ideas, w.llm, w.model, w.guard, w.generatedAt).run();"]]],
  ["yesterday's count carried into a new session", [["const sent = same ? state.sent : 0;", "const sent = state.sent;"]]],
  ["the route gives the oldest note first", [["const notes = state.ring.slice().reverse().map", "const notes = state.ring.slice().map"]]],
  ["the model's note dropped", [["if (said && said.by === \"model\" && typeof said.text === \"string\" && said.text) {", "if (false) {"]]],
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
    const w = world("From {{from}} to {{to}}, {{windows}} flagged windows drew {{premium}}, {{rightSaid}}. The largest window was {{big}} {{bigRight}} at the {{bigStrike}} strike for {{bigPremium}}.");
    liveRow(w.f, ALL, ms("14:35:00"));
    await w.fire(at);
    const r = w.row();
    ok(r && r.llm === 1 && r.model === MODEL && r.guard === null && r.summary === "From 17:30 TRT to 17:35 TRT, 4 flagged windows drew $4.00M, 80% calls. The largest window was SYX101 call at the $130 strike for $2.00M.",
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
    const w = world("From {{from}} to {{to}}, insiders sent {{premium}} into {{name1}} across {{windows}} windows.");
    liveRow(w.f, ALL, ms("14:35:00"));
    await w.fire(at);
    const r = w.row();
    ok(r.llm === 0 && r.guard === "now:refused" && r.summary === FIRST_TEXT, "a reply that names who traded is refused and the rule's note stands (" + r.guard + ")");
    deep(w.outcomes(), [{ surface: "now", outcome: "refused", reason: "now:refused", n: 1 }], "recorded as refused");
  }
  {
    const w = world("From {{from}} to {{to}}, {{windows}} flagged windows drew {{premium}}, {{rightSaid}}. Buyers will chase {{name1}}.");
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
    const w = world("From {{from}} to {{to}}, {{windows}} flagged windows drew {{premium}}.");
    liveRow(w.f, ALL, ms("14:35:00"));
    w.spend(share - hold);
    await w.fire(at);
    ok(w.calls.length === 1 && w.row().llm === 1, "THE SHARE: with the day's spend under " + LEAF.NOW_READ.share * 100 + "% of the cap by exactly the hold, the model is asked");
    const v = world("From {{from}} to {{to}}, {{windows}} flagged windows drew {{premium}}.");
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

console.log(`✓ flows-neuron-now: ${checks} checks — the Neuron's live read: each session firing reads the windows the feed flagged since the last read, by first-seen time, as a stretch of counts, premium, the larger right, the lean by the one convention, the leading names and the largest window; a read is due on flow (three windows and $1M), after thirty minutes on anything, and never past ${LEAF.NOW_READ.dayMax} a session; the model writes slots and the site prints every figure, refused sentence by sentence; the rule's note stands when the model is refused, unreachable, out of its ${LEAF.NOW_READ.share * 100}% share or switched off; a compare-and-set write, the route newest first, and ${LEAF_PLANTS.length + SERVER_PLANTS.length} planted wrong builds that each fail`);
