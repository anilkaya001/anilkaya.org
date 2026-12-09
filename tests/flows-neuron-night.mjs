import assert from "node:assert/strict";
import * as LEAF from "../shared/flows-neuron-night.js";
import * as SERVER from "../server/neuron-night.js";
import * as NOW from "../server/neuron-now.js";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

import { S, BUILT, OPEN_NEXT, AT, row, LONG, SHORT, UNI, nightView } from "./lib/night-world.mjs";
import * as PAGES from "../shared/flows-pages.js";

const FIRST_RULE = "SYN101 ranks 1 on the Bullish board, new to the board since its previous build, with a score of 72 of 100. " +
  "In the session of Dec 8 it moved +2.31%, 1.4 of its typical daily moves, and its net premium was +$41.2M. " +
  "Its next earnings reaction session is the next session.";

function leafBattery(M) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const picks = M.nightPicks(LONG, SHORT);
  const ids = (picks || []).map((p) => p.side[0] + p.row.r + ":" + p.row.t + ":" + p.why);
  want(JSON.stringify(ids) === JSON.stringify(["l1:SYN101:leader", "l2:SYN102:leader", "l3:SYN103:leader", "l4:SYN104:leader", "l7:SYN107:climber",
    "s1:SYS201:leader", "s2:SYS202:leader", "s3:SYS203:leader", "s4:SYS204:leader", "s13:SYS213:climber"]),
    "each board's top four and its largest climber into the top fifteen, ten climbed places at least, the larger climb chosen over the higher rank, the tie of twenty-three places going to the higher rank, rank sixteen and a climb of nine left out, a bad row and a repeated name skipped (" + ids.join(" ") + ")");
  const small = M.nightPicks({ ...LONG, rows: LONG.rows.filter((r) => !["SYN107", "SYN112", "SYN116"].includes(r.t)) }, SHORT) || [];
  want(small.filter((p) => p.side === "long").length === 4, "a climb of nine places is not a climber, so that board gives its four leaders alone (" + small.length + ")");
  want(M.nightPicks(LONG, { ...SHORT, sessionDate: "2026-12-07" }) === null, "boards of two sessions give no picks");
  want(M.nightPicks(LONG, { ...SHORT, side: "long" }) === null, "a board filed under the other side gives no picks");
  want(M.nightPicks(null, SHORT) === null && M.nightPicks({ ...LONG, sessionDate: "2026-02-30" }, SHORT) === null, "a missing board or an impossible day gives no picks");
  const quiet = M.nightPicks({ ...LONG, rows: [] }, { ...SHORT, rows: [] });
  want(Array.isArray(quiet) && quiet.length === 0, "empty boards give an empty list, not a failure");
  want(M.changedSaid({ nw: true }) === "new to the board since its previous build", "a name new to its board");
  want(M.changedSaid({ nw: false, r0: 18, dr: 14 }) === "up 14 places from rank 18", "a climb names the places and the rank before");
  want(M.changedSaid({ nw: false, r0: 2, dr: -1 }) === "down 1 place from rank 2", "one place is singular");
  want(M.changedSaid({ nw: false, r0: 2, dr: 0 }) === "unchanged since its previous build", "a held rank");
  want(M.changedSaid({ nw: null, r0: null, dr: null }) === null, "a board with no memory says nothing about a change");
  want(M.reportSaid(1, null) === "the next session", "a stated report in the next session");
  want(M.reportSaid(3, null) === "3 sessions after the boards' session", "a stated report three sessions on");
  want(M.reportSaid(1, 2) === "the next session or the one after, its report time not stated", "an unstated report, next session or the one after");
  want(M.reportSaid(2, 3) === "2 or 3 sessions after the boards' session, its report time not stated", "an unstated report two or three sessions on");
  want(M.reportSaid(0, 1) === "the boards' session or the next one, its report time not stated", "an unstated report dated on the boards' session");
  want(M.reportSaid(0, null) === null && M.reportSaid(6, null) === null && M.reportSaid(2, 2) === null, "no report phrase for a stated report on the session itself, past five sessions, or a later candidate that is not later");
  const facts = (picks || []).map((p) => M.nightFacts(p, { session: S, universe: UNI }));
  const f0 = facts[0] || { slots: {} };
  want(f0.slots.score === "72 of 100" && f0.slots.rank === "1" && f0.slots.board === "the Bullish board", "the score carries its scale and the board its name (" + JSON.stringify(f0.slots) + ")");
  want(f0.slots.moved === "+2.31%" && f0.slots.typical === "1.4", "the move is the universe's, with its size in typical daily moves, ln(1.0231) / 0.0165 (" + f0.slots.moved + " " + f0.slots.typical + ")");
  want(f0.slots.premium === "+$41.2M" && f0.slots.ivRank === "94%" && f0.slots.report === "the next session" && f0.slots.session === "Dec 8", "premium, implied volatility rank, report and session (" + [f0.slots.premium, f0.slots.ivRank, f0.slots.report, f0.slots.session].join(" ") + ")");
  const f1 = facts[1] || { slots: {} };
  want(f1.slots.moved === "+0.40%" && !("typical" in f1.slots) && !("report" in f1.slots) && f1.slots.premium === "−$2.40M", "a name the universe lacks keeps the board's move and no typical size or report, and a negative premium keeps its minus (" + JSON.stringify(f1.slots) + ")");
  const f2 = facts[2] || { slots: {} };
  want(f2.slots.report === "3 or 4 sessions after the boards' session, its report time not stated" && f2.slots.moved === "−12.00%", "a report whose time is not stated takes its later candidate from the universe's map (" + f2.slots.report + ")");
  want(f2.slots.typical === "6.4", "a fall of twelve per cent is |ln(0.88)| / 0.02 = 6.4 typical daily moves, not the 6.0 a ratio of the change gives (" + f2.slots.typical + ")");
  const f3 = facts[3] || { slots: {} };
  want(f3.slots.report === "the boards' session or the next one, its report time not stated" && !("sector" in f3.slots) && !("typical" in f3.slots), "a report dated on the session with no stated time, a sector with markup dropped, no typical size without a scale (" + JSON.stringify(f3.slots) + ")");
  const s3 = facts[7] || { slots: {} };
  want(s3.slots.report === "4 or 5 sessions after the boards' session, its report time not stated", "a report past the map's horizon is taken as unstated (" + s3.slots.report + ")");
  const s4 = facts[8] || { slots: {} };
  want(!("changed" in s4.slots) && !("premium" in s4.slots) && !("ivRank" in s4.slots), "a cold memory, no premium and no rank say nothing (" + JSON.stringify(s4.slots) + ")");
  const stale = M.nightFacts(picks[0], { session: S, universe: { ...UNI, sessionDate: "2026-12-07" } });
  want(stale.slots.moved === "+1.99%" && !("typical" in stale.slots) && !("report" in stale.slots), "a universe of another session is not read (" + JSON.stringify(stale.slots) + ")");
  const rule = M.ruleNight(f0);
  want(rule && rule.text === FIRST_RULE, "the rule's note (" + (rule && rule.text) + ")");
  for (const f of facts) {
    const r = M.ruleNight(f);
    for (const s of r.raw.split(/(?<=[.])\s+/)) {
      const v = M.vetNightSentence(s, f);
      if (!v.ok) want(false, "the rule's own sentence passes the checks a model's must: " + s + " (" + v.why + " " + v.culprit + ")");
    }
  }
  const vet = (text, f = f0) => M.vetNight(JSON.stringify(text), f);
  const good = vet("{{ticker}} ranks {{rank}} on {{board}}, {{changed}}, with a score of {{score}}. In the session it moved {{moved}}, {{typical}} of its typical daily moves.");
  want(good.ok && good.text === "SYN101 ranks 1 on the Bullish board, new to the board since its previous build, with a score of 72 of 100. In the session it moved +2.31%, 1.4 of its typical daily moves.", "a slotted note is filled with the site's figures (" + (good.text || good.why) + ")");
  const article = vet("{{ticker}} sits on the {{board}} at rank {{rank}}, with a score of {{score}}.");
  want(article.ok && article.text === "SYN101 sits on the Bullish board at rank 1, with a score of 72 of 100.", "a board slot that already names the board is not given a second article (" + article.text + ")");
  want(M.NIGHT_SYSTEM.includes("never write the before it"), "the prompt tells the model the board slot carries its article");
  const implied = vet("{{ticker}} ranks {{rank}} on {{board}}, with a score of {{score}}. It moved {{moved}} on an implied volatility rank of {{ivRank}}.");
  want(implied.ok && implied.dropped.length === 0 && /implied volatility rank of 94%/.test(implied.text), "implied volatility is a measure the note may name (" + implied.text + " " + JSON.stringify(implied.dropped) + ")");
  const infers = vet("{{ticker}} ranks {{rank}} on {{board}}, with a score of {{score}}. That implied a move in {{premium}}.");
  want(infers.ok && infers.dropped.some((d) => d.why === "inference"), "implied as a claim is still dropped (" + JSON.stringify(infers.dropped) + ")");
  const typed = vet("SYN101 ranks {{rank}} on {{board}}, with a score of {{score}}.");
  want(typed.ok && typed.text === "SYN101 ranks 1 on the Bullish board, with a score of 72 of 100." && typed.dropped.length === 0, "the name typed bare is the name the slot prints (" + typed.text + ")");
  const other = vet("ZQX ranks {{rank}} on {{board}}, with a score of {{score}}.");
  want(other.ok === false && other.why === "entity", "another name typed bare is still refused (" + other.why + ")");
  const glued = vet("SYN1011 ranks {{rank}} on {{board}}, with a score of {{score}}.");
  want(glued.ok === false, "a name that only starts with the ticker is not read as it (" + glued.why + ")");
  want(M.ownTickerSlotted("XSYN101 ranks {{rank}} and SYN101X does not.", f0) === "XSYN101 ranks {{rank}} and SYN101X does not.", "a name inside a longer word is not read as the ticker (" + M.ownTickerSlotted("XSYN101 ranks {{rank}} and SYN101X does not.", f0) + ")");
  const one = { ...f0, slots: { ...f0.slots, ticker: "A" } };
  want(M.ownTickerSlotted("A name ranks {{rank}} on {{board}}.", one) === "A name ranks {{rank}} on {{board}}.", "a one-letter ticker is never matched in running text");
  const dotted = { ...f0, slots: { ...f0.slots, ticker: "BRK.B" } };
  want(M.ownTickerSlotted("BRK.B ranks {{rank}} and BRK.B.X does not.", dotted) === "{{ticker}} ranks {{rank}} and BRK.B.X does not.", "a dotted ticker is matched whole (" + M.ownTickerSlotted("BRK.B ranks {{rank}} and BRK.B.X does not.", dotted) + ")");
  const third = vet("{{ticker}} ranks {{rank}} on {{board}}, {{changed}}. Its score is {{score}}. Its sector is {{sector}}.");
  want(third.ok && third.dropped.some((d) => d.why === "extra") && !/sector/.test(third.text), "a third sentence is dropped");
  for (const [text, why] of [
    ["{{ticker}} ranks 1 on {{board}}, {{changed}}.", "digit"],
    ["{{ticker}} ranks {{rank}} on {{board}}, one of the leaders.", "number-word"],
    ["{{ticker}} ranks {{rank}} on {{board}} and rose {{moved}}.", "direction-typed"],
    ["{{ticker}} ranks {{rank}} on {{board}}, climbing from the middle.", "direction-typed"],
    ["{{ticker}} ranks {{rank}} on {{board}}, a bullish name.", "lean-typed"],
    ["{{ticker}} ranks {{rank}} on {{board}} and will lead the open.", "forecast"],
    ["{{ticker}} ranks {{rank}} on {{board}} with conviction.", "who"],
    ["{{ticker}} ranks {{rank}} on {{board}} beside Apple.", "entity"],
    ["{{ticker}} ranks {{rank}} on {{board}} with <b>{{score}}</b>.", "markup"],
    ["{{ticker}} ranks {{rank}} on {{board}} at {{price}}.", "unknown-slot"],
    ["{{ticker}} ranks {{rank}} on {{board}} with {{premium}} of premium.", null],
  ]) {
    const v = vet(text);
    if (why === null) want(v.ok, "a premium slot is fine: " + text + " (" + v.why + ")");
    else want(!v.ok && v.why === why, text + " is refused as " + why + " (" + v.why + ")");
  }
  const noRank = vet("{{ticker}} sits on {{board}} with a score of {{score}}.");
  want(!noRank.ok && noRank.why === "unanchored", "a note that never gives the rank is refused (" + noRank.why + ")");
  const empty = vet("{{ticker}} ranks {{rank}} on {{board}}, {{changed}}, reporting {{report}}.", facts[1]);
  want(!empty.ok && empty.why === "empty-slot", "a slot the facts do not hold is refused (" + empty.why + ")");
  want(M.vetNight("not json at all {", f0).ok === false, "an unparsable reply is refused");
  const notes = facts.map((f) => M.nightNote(f, { text: M.ruleNight(f).text, llm: false, guard: "rule-mode" }, AT));
  want(notes.every(M.validNight), "every rule note is a valid stored note");
  want(M.leadOf(notes) === 0, "the lead is the first name that is new or climbed");
  want(M.leadOf([notes[1], notes[3], notes[2]]) === 2, "a held and a fallen name are passed over for a climber (" + M.leadOf([notes[1], notes[3], notes[2]]) + ")");
  want(M.leadOf([notes[1], notes[3]]) === 0, "and with no change at all the lead is the first name");
  deep(M.changeTag({ nw: true }), { tone: "new", text: "New" });
  want(JSON.stringify([M.changeTag({ dr: 14 }), M.changeTag({ dr: -3 }), M.changeTag({ dr: 0 }), M.changeTag({ dr: null })]) ===
    JSON.stringify([{ tone: "up", text: "+14" }, { tone: "down", text: "−3" }, { tone: "held", text: "Held" }, null]), "the change tags");
  const view = { session: S, at: AT, picks: [{ llm: true, modelName: "Model A" }, { llm: false }] };
  want(M.nightSaid(view, () => "04:00 TRT") === "Overnight read of the boards built from the session of Dec 8, written 04:00 TRT. Model wording (Model A) for 1 of 2 names, the rule's own for the rest; every figure printed by the site.", "the provenance names both sources (" + M.nightSaid(view, () => "04:00 TRT") + ")");
  want(M.nightSaid({ ...view, picks: [{ llm: false }] }, () => "04:00 TRT").endsWith("Written from the boards' figures; no model."), "and says when no model wrote");
  want(M.nightChip({ picks: [1, 2, 3] }) === "Overnight · 3 names" && M.nightChip({ picks: [1] }) === "Overnight · 1 name", "the chip counts the names");
  want(M.nightMode({ FLOWS_NIGHT_READ: "model" }) === "model" && M.nightMode({ FLOWS_NIGHT_READ: " Rule " }) === "rule" && M.nightMode({}) === "off" && M.nightMode({ FLOWS_NIGHT_READ: "on" }) === "off", "the switch: model, rule, anything else off");
  return bad;
}

const leafBad = leafBattery(LEAF);
deep(leafBad, [], "THE LEAF: picks, facts, the vet, the rule's note and the wording");
checks += 50;

let seed = 7;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const fuzzBoard = (side) => ({ side, sessionDate: S, generatedAt: BUILT, rows: Array.from({ length: 30 }, (_, i) => {
  const nw = rand() < 0.4;
  const r0 = nw ? null : 1 + Math.floor(rand() * 70);
  return { t: (side === "long" ? "SYF" : "SYG") + String(100 + i), r: i + 1, s: Math.round(rand() * 100), nw, r0, dr: nw ? null : r0 - (i + 1),
    chg: rand() < 0.1 ? null : (rand() - 0.5) * 0.2, netPrem: rand() < 0.1 ? null : (rand() - 0.5) * 2e8, ivr: rand() < 0.1 ? null : rand(), sector: rand() < 0.5 ? "Energy" : "Real Estate" };
}) });
let fuzzed = 0;
for (let k = 0; k < 40; k++) {
  const picks = LEAF.nightPicks(fuzzBoard("long"), fuzzBoard("short"));
  for (const p of picks) {
    const f = LEAF.nightFacts(p, { session: S });
    const r = LEAF.ruleNight(f);
    for (const sentence of r.raw.split(/(?<=[.])\s+/)) {
      const v = LEAF.vetNightSentence(sentence, f);
      assert.ok(v.ok, "a random board's rule sentence passes the checks: " + sentence + " " + JSON.stringify(f.slots) + " " + v.why);
      fuzzed++;
    }
    assert.ok(r.text.length <= LEAF.NIGHT_READ.textMax, "and fits the stored length");
  }
}
checks += 1;

const planRows = (o = {}) => [
  { id: "meta", session: S, built: BUILT, ...(o.meta || {}) },
  { id: "board:long", session: S, built: BUILT, ...(o.long || {}) },
  { id: "board:short", session: S, built: BUILT, ...(o.short || {}) },
];

function seedStore(f, o = {}) {
  f.put("meta", { v: 1, sessionDate: o.session || S, generatedAt: BUILT });
  f.put("board:long", o.long || LONG);
  f.put("board:short", o.short || SHORT);
  f.put("universe", o.uni || UNI);
}
const rawRow = (f) => f.db.prepare("SELECT fingerprint, summary, ideas, llm, model, guard FROM flows_neuron WHERE scope = 'night'").get();
const nightRow = (f) => rawRow(f) || {};
const docOf = (f) => { const r = rawRow(f); let d = null; try { d = r ? JSON.parse(r.ideas) : null; } catch { d = null; } return d && typeof d === "object" ? { picks: [], ...d } : { picks: [] }; };

async function serverBattery(X) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  want(X.untilOf(S) === OPEN_NEXT, "the overnight read shows until the next session opens");
  want(X.untilOf("2026-12-11") === Date.parse("2026-12-14T14:30:00Z"), "a Friday's read shows until Monday's open");
  want(X.untilOf("2026-12-24") === Date.parse("2026-12-28T14:30:00Z"), "Christmas Eve's read shows over the holiday to the next open");
  want(X.untilOf("2026-07-02") === Date.parse("2026-07-06T13:30:00Z"), "in summer the open is 13:30 UTC, and the day before a holiday waits for the session after it");
  want(X.untilOf("nope") === null, "no day, no window");
  const p = (rows, row, at) => X.nightPlan(rows, row, { at });
  want(p(planRows(), null, AT).act === true && p(planRows(), null, AT).why === "new", "a landed nightly with no overnight row is due");
  want(p(planRows().slice(1), null, AT).why === "no-nightly", "no run record, nothing to read");
  want(p(planRows({ long: { session: "2026-12-07" } }), null, AT).why === "boards-behind", "a board of an earlier session waits");
  want(p(planRows({ short: { built: "2026-12-08T23:59:00.000Z" } }), null, AT).built === "2026-12-08T23:59:00.000Z", "the build stamp is the later of the two boards'");
  want(p(planRows(), null, OPEN_NEXT).why === "late" && p(planRows(), null, OPEN_NEXT - 1).act === true, "a nightly that lands after the next open is not read");
  const done = { fingerprint: S + "|" + BUILT, ideas: JSON.stringify({ v: 1, kind: "night", session: S, built: BUILT, picks: [] }) };
  want(p(planRows(), done, AT).why === "done", "a session already read is done");
  want(p(planRows({ long: { built: "2026-12-09T00:40:00.000Z" }, short: { built: "2026-12-09T00:40:00.000Z" } }), done, AT).why === "rebuilt", "a board rebuilt after the read is read again");

  const f = fakeD1({ latencyMs: 0 });
  seedStore(f);
  const env = { DB: f.D1, FLOWS_NIGHT_READ: "rule" };
  const asked = [];
  const say = async (facts) => { asked.push(facts.t); return { by: "model", text: "x" }; };
  const t0 = f.trips.length;
  const r1 = await X.nightReadTick(env, AT, { say, now: () => AT + 5000 });
  want(r1.wrote === true && r1.n === 10 && r1.model === 0, "the first firing after the nightly writes ten rule notes (" + JSON.stringify(r1) + ")");
  want(f.trips.length - t0 === 3, "in three trips: the plan, the load and the write (" + (f.trips.length - t0) + ")");
  want(asked.length === 0, "rule mode asks no model");
  const d1 = docOf(f);
  want(d1.session === S && d1.built === BUILT && d1.until === OPEN_NEXT && d1.lead === 0 && d1.picks.length === 10, "the row keeps the session, the build, the window and the lead (" + JSON.stringify(d1 && { s: d1.session, u: d1.until, l: d1.lead }) + ")");
  want(d1.picks.length > 0 && d1.picks[0].text === FIRST_RULE && d1.picks[0].guard === "rule-mode" && d1.picks[0].llm === false, "the first note is the rule's (" + (d1.picks[0] && d1.picks[0].text) + ")");
  want(nightRow(f).summary === FIRST_RULE && nightRow(f).guard === "10 of 10 by rule" && nightRow(f).fingerprint === S + "|" + BUILT, "the summary column holds the lead note");
  const t1 = f.trips.length;
  const r2 = await X.nightReadTick(env, AT + 1800000, { say, now: () => AT + 1800000 });
  want(r2.skipped === "done" && f.trips.length - t1 === 1, "the next firing reads the plan alone and stops (" + JSON.stringify(r2) + ")");

  const g = fakeD1({ latencyMs: 0 });
  seedStore(g);
  const gasked = [];
  await X.nightReadTick({ DB: g.D1, FLOWS_NIGHT_READ: "model" }, AT, {
    say: async (facts) => { gasked.push(facts); return facts.t === "SYS213" ? { by: "rule", guard: "night:refused" } : { by: "model", text: "Model text for " + facts.t + ".", model: "@cf/x/model", guard: null }; },
    now: () => AT,
  });
  const gd = docOf(g);
  want(gasked.length === 10 && gasked.every((x) => x.slots && x.slots.ticker === x.t), "model mode asks once a name, with its slots");
  want(gd.picks.filter((n) => n.llm).length === 9 && gd.picks.length === 10 && gd.picks[9].llm === false && gd.picks[9].guard === "night:refused", "a refused name keeps the rule's note and its reason");
  want(nightRow(g).llm === 1 && nightRow(g).model === "@cf/x/model" && nightRow(g).guard === "1 of 10 by rule", "the row says how many notes the rule wrote");

  const t = fakeD1({ latencyMs: 0 });
  seedStore(t);
  await X.nightReadTick({ DB: t.D1, FLOWS_NIGHT_READ: "model" }, AT, { say: async () => { throw new Error("boom"); }, now: () => AT });
  want(docOf(t).picks.length === 10 && docOf(t).picks.every((n) => n.llm === false && n.guard === "unreachable"), "a model that throws leaves the rule's notes with their reason");

  const c = fakeD1({ latencyMs: 0 });
  seedStore(c);
  let once = false;
  await X.nightReadTick({ DB: c.D1, FLOWS_NIGHT_READ: "model" }, AT, {
    say: async () => {
      if (!once) { once = true; c.db.prepare("INSERT INTO flows_neuron (scope, version, fingerprint, summary, ideas, llm, model, guard, generated_at) VALUES ('night', 1, 'other', 'theirs', '{}', 0, NULL, NULL, 'x')").run(); }
      return { by: "rule", guard: "x" };
    },
    now: () => AT,
  });
  want(nightRow(c).summary === "theirs", "a row another firing wrote while the model was asked is not overwritten");

  const late = fakeD1({ latencyMs: 0 });
  seedStore(late);
  const tl = late.trips.length;
  const rl = await X.nightReadTick({ DB: late.D1, FLOWS_NIGHT_READ: "rule" }, OPEN_NEXT, {});
  want(rl.skipped === "late" && late.trips.length - tl === 1 && !rawRow(late), "after the next open the plan stops before the load");

  const b = fakeD1({ latencyMs: 0 });
  seedStore(b, { long: { ...LONG, sessionDate: "2026-12-07" } });
  const rb = await X.nightReadTick({ DB: b.D1, FLOWS_NIGHT_READ: "rule" }, AT, {});
  want(rb.skipped === "boards-behind" && !rawRow(b), "a board left from an earlier session is not read (" + JSON.stringify(rb) + ")");

  const rebuilt = fakeD1({ latencyMs: 0 });
  seedStore(rebuilt);
  await X.nightReadTick({ DB: rebuilt.D1, FLOWS_NIGHT_READ: "rule" }, AT, { now: () => AT });
  const later = "2026-12-09T00:40:00.000Z";
  rebuilt.put("board:long", { ...LONG, generatedAt: later, rows: LONG.rows.slice(1).map((r, i) => ({ ...r, r: i + 1 })) });
  rebuilt.put("board:short", { ...SHORT, generatedAt: later });
  const rr = await X.nightReadTick({ DB: rebuilt.D1, FLOWS_NIGHT_READ: "rule" }, AT + 1800000, { now: () => AT + 1800000 });
  want(rr.wrote === true && rr.why === "rebuilt" && docOf(rebuilt).built === later && docOf(rebuilt).picks.length > 0 && docOf(rebuilt).picks[0].t === "SYN102", "a rebuilt board is read again (" + JSON.stringify(rr) + ")");

  const q = fakeD1({ latencyMs: 0 });
  seedStore(q, { long: { ...LONG, rows: [] }, short: { ...SHORT, rows: [] } });
  const rq = await X.nightReadTick({ DB: q.D1, FLOWS_NIGHT_READ: "model" }, AT, { say: async () => { throw new Error("not asked"); }, now: () => AT });
  want(rq.wrote === true && rq.n === 0 && docOf(q).picks.length === 0 && nightRow(q).guard === "quiet", "empty boards write a quiet row so the night is not read again");

  const o = fakeD1({ latencyMs: 0 });
  const before = o.trips.length;
  const off = await X.nightReadTick({ DB: o.D1 }, AT, {});
  want(off.skipped === "off" && o.trips.length === before, "with the switch off nothing is read");

  const label = (m) => "Label " + m;
  const body = X.nightBody(rawRow(g) || null, { mode: "model", at: AT + 60000, label });
  want(body.status === "ok" && body.show === true && body.picks.length === 10 && body.lead === 0 && body.until === OPEN_NEXT, "the body shows the read before the open (" + body.status + ")");
  want(body.picks.length === 10 && body.picks[0].modelName === "Label @cf/x/model" && body.picks[9].modelName === null && body.picks[4].why === "climber", "names the model by its label and keeps each name's reason");
  want(X.nightBody(rawRow(g) || null, { mode: "model", at: OPEN_NEXT, label }).show === false, "and stops showing it at the open");
  want(X.nightBody(null, { mode: "model", at: AT }).status === "pending" && X.nightBody(rawRow(g) || null, { mode: "off", at: AT }).status === "off", "pending before the first read, off with the switch off");
  want(X.nightBody(rawRow(q) || null, { mode: "rule", at: AT }).status === "quiet", "a quiet night is quiet, not ok");

  const m = fakeD1({ latencyMs: 0 });
  seedStore(m);
  await X.nightReadTick({ DB: m.D1, FLOWS_NIGHT_READ: "rule" }, AT, { now: () => AT });
  const tm = m.trips.length;
  const live = await NOW.readNowBody({ DB: m.D1, FLOWS_NIGHT_READ: "rule" }, { at: AT + 60000, label });
  want(live.status === "off" && live.night && live.night.status === "ok" && (live.night.picks || []).length === 10 && m.trips.length - tm === 1, "the Neuron's notes route carries the overnight read even with the live read off, in one trip (" + (live.night && live.night.status) + ")");
  const both = await NOW.readNowBody({ DB: m.D1, FLOWS_NIGHT_READ: "rule", FLOWS_NOW_READ: "rule" }, { at: AT + 60000, label });
  want(both.status === "pending" && both.night.status === "ok" && m.trips.length - tm === 2, "and beside the live note in the same batch");
  const none = await NOW.readNowBody({ DB: m.D1 }, { at: AT, label });
  want(none.status === "off" && none.night.status === "off" && m.trips.length - tm === 2, "with both switches off it reads nothing");
  m.fail(/flows_neuron/);
  const broke = await NOW.readNowBody({ DB: m.D1, FLOWS_NIGHT_READ: "rule" }, { at: AT, label });
  want(broke.night.status === "unavailable", "a store that cannot be read is unavailable, not pending");
  return bad;
}

deep(await serverBattery(SERVER), [], "THE SERVER: the plan, the tick, the write, the body and the notes route");
checks += 40;

const LEAF_PLANTS = [
  ["climbers taken from the leaders", [["filter((row) => !taken.has(row.t) && row.r <= NIGHT_READ.climbRank", "filter((row) => row.r <= NIGHT_READ.climbRank"]]],
  ["the climb line dropped", [["whole(row.dr) && row.dr >= NIGHT_READ.climbMin)", "whole(row.dr) && row.dr > 0)"]]],
  ["a doubled article printed", [[".replace(/\\b(the)\\s+the\\b/gi, \"$1\")", ""]]],
  ["the name typed bare refused", [["  const raw = ownTickerSlotted(parsed, facts);", "  const raw = parsed;"]]],
  ["a one-letter ticker matched in running text", [["slotTyped(raw, own, \"ticker\", { min: 2 })", "slotTyped(raw, own, \"ticker\", { min: 1 })"]]],
  ["a fifth leader", [["if (row.r > NIGHT_READ.leaders) break;", "if (row.r > NIGHT_READ.leaders + 1) break;"]]],
  ["the climber by rank alone", [[".sort((a, b) => (b.dr - a.dr) || (a.r - b.r) || tie(a, b))[0];", ".sort((a, b) => (a.r - b.r) || tie(a, b))[0];"]]],
  ["a typed direction kept", [["  if (dir) return { ok: false, why: \"direction-typed\", culprit: dir[0] };\n", ""]]],
  ["a note with no rank kept", [["  if (!used.has(\"ticker\") || !used.has(\"board\") || !used.has(\"rank\")) return { ok: false, why: \"unanchored\", culprit: [...used].join(\",\"), dropped };\n", ""]]],
  ["the later candidate ignored", [["  if (later === null || later === undefined) return ed === 0 ? null : count(ed);", "  if (true) return ed === 0 ? null : count(ed);"]]],
  ["the typical size without the log", [["formatFixed(Math.abs(Math.log(1 + chg) / sig), { dp: 1 })", "formatFixed(Math.abs(chg / sig), { dp: 1 })"]]],
  ["a universe of another session read", [["  if (universe.sessionDate !== session) return null;\n", ""]]],
  ["the climb's sign flipped", [["if (row.dr > 0) return \"up \" + places(row.dr) + \" from rank \" + row.r0;", "if (row.dr > 0) return \"down \" + places(row.dr) + \" from rank \" + row.r0;"]]],
  ["the lead taken last", [["return moved >= 0 ? moved : 0;", "return notes.length - 1;"]]],
  ["a sector with markup printed", [["typeof row.sector === \"string\" && SECTOR.test(row.sector.trim())", "typeof row.sector === \"string\""]]],
];
for (const [title, transforms] of LEAF_PLANTS) {
  const M = await loadMutated("shared/flows-neuron-night.js", transforms);
  ok(leafBattery(M).length > 0, "PLANTED (leaf): " + title + " must fail the leaf battery");
}

const SERVER_PLANTS = [
  ["no compare-and-set on the write", [["\"llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at \" +\n  \"WHERE flows_neuron.fingerprint = ?\";", "\"llm = excluded.llm, model = excluded.model, guard = excluded.guard, generated_at = excluded.generated_at\";"], [".bind(NIGHT_READ.v, w.fingerprint, w.summary, w.ideas, w.llm, w.model, w.guard, w.generatedAt, w.expect).run();", ".bind(NIGHT_READ.v, w.fingerprint, w.summary, w.ideas, w.llm, w.model, w.guard, w.generatedAt).run();"]]],
  ["a read session read again", [["  if (state.session === session && state.built === built) return { act: false, why: \"done\" };\n", ""]]],
  ["read after the open", [["  if (!(finite(at) && at < until)) return { act: false, why: \"late\" };\n", ""]]],
  ["a board of an earlier session read", [["  if (!long || !short || long.session !== session || short.session !== session) return { act: false, why: \"boards-behind\" };\n", ""], ["  if (!long || long.sessionDate !== plan.session) return { skipped: \"boards-behind\" };\n", ""]]],
  ["rule mode asks the model", [["const said = mode === \"model\" && typeof say === \"function\"", "const said = typeof say === \"function\""]]],
  ["the window ends at the board's own open", [["  const next = nextSession(session) || nextTradingDay(session);\n", "  const next = session;\n"]]],
  ["the body shown after the open", [["  const show = picks.length > 0 && finite(until) && finite(at) && at < until;", "  const show = picks.length > 0;"]]],
  ["a quiet night read as ok", [["status: picks.length ? \"ok\" : \"quiet\"", "status: \"ok\""]]],
];
for (const [title, transforms] of SERVER_PLANTS) {
  const X = await loadMutated("server/neuron-night.js", transforms);
  ok((await serverBattery(X)).length > 0, "PLANTED (server): " + title + " must fail the server battery");
}

{
  const SUM = { text: "Information Technology cleared $412.8M and leaned 68% to calls. Energy leaned the other way.", llm: true, model: "@cf/x/model", guard: null, generatedAt: "2026-12-08T21:41:07.000Z" };
  const now = Date.now();
  const open = nightView({ at: now - 3600000, until: now + 3600000 }, now);
  const evil = nightView({ at: now - 3600000, until: now + 3600000, text: (i) => (i === 0 ? "<script>x</script> & <b>" : "SYN ranks.") }, now);
  for (const design of [false, true]) {
    const label = design ? "design 2" : "the current design";
    const plain = PAGES.overviewPage({ username: "t", summary: SUM, net: false, design });
    const closed = PAGES.overviewPage({ username: "t", summary: { ...SUM, night: { ...open, until: now - 1 } }, net: false, design });
    eq(closed, plain, label + ": a read whose window has closed draws Home byte for byte as with no overnight read");
    eq(PAGES.overviewPage({ username: "t", summary: { ...SUM, night: { ...open, status: "quiet", picks: [] } }, net: false, design }), plain, label + ": and so does a quiet night");
    const html = PAGES.overviewPage({ username: "t", summary: { ...SUM, night: open }, net: false, design });
    ok(html.includes(' data-night="on" data-night-until="' + open.until + '"') && html.includes('<template id="hmSummaryTpl" data-llm="1">'), label + ": an open read marks the tile and keeps the summary in a template");
    ok(html.includes('<h2 class="hm-verdict-line">Information Technology cleared $412.8M and leaned 68% to calls.</h2>'), label + ": the template holds the summary's own headline");
    ok((html.match(/class="hm-night-i"/g) || []).length === 10 && html.includes('href="/flows/ticker/?t=SYN101"'), label + ": with ten names linked to their pages");
    const bad = PAGES.overviewPage({ username: "t", summary: { ...SUM, night: evil }, net: false, design });
    ok(bad.includes("&lt;script&gt;x&lt;/script&gt; &amp; &lt;b&gt;") && !bad.includes("<script>x</script>"), label + ": a note's markup is escaped");
  }
  ok(PAGES.nightShown({ night: open }, now) && !PAGES.nightShown({ night: open }, open.until) && !PAGES.nightShown({ night: { ...open, lead: 10 } }, now) && !PAGES.nightShown({}, now), "the page draws a read only while its window is open and its lead is a real pick");
}

{
  const G = await import("./lib/ai-guard.mjs");
  deep(G.checkModelCalls(G.modelCallReport()), [], "the overnight read's model call passes the static guard: one capped binding, the broker's aiDeps, a spend reader");
}

console.log(`✓ flows-neuron-night: ${checks} checks — the Neuron's overnight read: after the nightly lands, each half-hourly firing reads the run record and both boards' stamps, and the first one after a new build reads the boards and the universe, picks each board's top ${LEAF.NIGHT_READ.leaders} and its largest climber into the top ${LEAF.NIGHT_READ.climbRank} (${LEAF.NIGHT_READ.climbMin} places at least), and writes one note a name with slots and the site's figures (the move against its typical daily moves, the net premium, the implied volatility rank, the next earnings reaction session by the universe's own rule); no direction, lean, share, entity, number word or forecast is typed; the rule's note stands when the model is refused, unreachable, out of its ${LEAF.NIGHT_READ.share * 100}% share or switched off; ${fuzzed} sentences of random boards pass the checks; a compare-and-set write, the window to the next open, the notes route, and ${LEAF_PLANTS.length + SERVER_PLANTS.length} planted wrong builds that each fail`);
