import assert from "node:assert/strict";
import * as LEAF from "../shared/flows-fall-debrief.js";
import * as DAYSTORE from "../server/fall-day.js";
import * as NOW from "../server/neuron-now.js";
import { compactDp, formatScaled } from "../shared/flows-display-round.js";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };

const DAY = "2026-12-04";
const CLOSE = Date.parse("2026-12-04T21:00:00Z");
const MIN = 60000;
const money = (cents) => formatScaled(cents / 100, compactDp, "$");

const C = (o) => ({ id: o.t + "|" + (o.r || "c") + "|2026-12-18", t: "SYX101", r: "c", e: "2026-12-18", s: 80, pc: 5000000, n: 3, nb: 0, na: null, z: null, ivg: null, sw: 0, ...o });
const DOC = (clusters, session = DAY) => ({ v: 1, session, clusters });
const FOUR = [
  C({ t: "SYX101", pc: 410000000, s: 91, na: 34, nb: 0, z: 2.4, ivg: 6.1, sw: 2 }),
  C({ t: "SYX202", r: "p", pc: 120000000, s: 85, z: 1.99, ivg: 4.99 }),
  C({ t: "SYX303", pc: 51000000, s: 95, na: 12, nb: 2, z: 2, ivg: 5 }),
  C({ t: "SYX101", r: "p", pc: 2000000, s: 75, nb: null, na: 12 }),
];
const REC = (o = {}) => ({ v: 1, sessions: 12, through: DAY, minSessions: 10, cells: [
  { h: 0, band: "all", n: 40, g: 12, status: "ok", hit: 0.55, hitCi: [0.44, 0.66], beyond: { n: 30, g: 12, status: "ok", hit: 0.5, hitCi: [0.38, 0.62] } },
  { h: 1, band: "all", n: 38, g: 11, status: "ok", hit: 0.62, hitCi: [0.52, 0.71], beyond: { n: 36, g: 11, status: "ok", hit: 0.61, hitCi: [0.51, 0.7] }, ...o },
] });

function leafBattery(M) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const f = M.debriefFacts(DOC(FOUR));
  const s = f ? f.slots : {};
  want(f && f.n === 4 && f.counts.calls === 2 && f.counts.puts === 2, "FACTS: the strong clusters by right (" + JSON.stringify(f && f.counts) + ")");
  want(s.day === "Fri 4 Dec" && s.clusters === "4 clusters" && s.names === "3 names", "the day, the count and the names (" + [s.day, s.clusters, s.names].join(" | ") + ")");
  want(s.split === "2 on calls bought and 2 on puts bought", "what was bought (" + s.split + ")");
  want(s.premium === money(410000000 + 120000000 + 51000000 + 2000000), "the premium in all (" + s.premium + ")");
  want(s.leaders === "SYX101 calls at " + money(410000000) + ", then SYX202 puts at " + money(120000000) + " and SYX303 calls at " + money(51000000), "the three leaders by premium, not by score (" + s.leaders + ")");
  want(f && f.counts.followed === 3 && s.followed === "a headline on their name came after the first print of 3 of them, the soonest 12 minutes after, for SYX303 calls", "the clusters a headline followed after their first print, and the soonest, the larger premium on a tie (" + s.followed + ")");
  want(!s.unfollowed, "no clause that none was followed when some were");
  want(f && f.counts.quiet === 1 && s.quiet === "1 of them had no headline on its name in the 2 hours before its first print and none after", "quiet only with no headline before and none after, an unknown count before not quiet (" + s.quiet + ")");
  want(f && f.counts.far === 2 && f.counts.rich === 2 && s.far === "2 of them had a best strike 2 typical moves or more from the price" && s.rich === "2 of them carried a best print priced 5 volatility points or more above the name's 30-day level" && !s.calm, "two typical moves and five points are the lines, inclusive, written by the site (" + s.far + " | " + s.rich + ")");
  want(s.sweeps === "1 of them held a print that swept several exchanges", "the clusters that swept (" + s.sweeps + ")");
  const one = M.debriefFacts(DOC([C({ t: "SYX505", pc: 9000000, z: 3 })]));
  want(one && one.slots.clusters === "1 cluster" && one.slots.split === "on calls bought" && one.slots.far === "it had a best strike 2 typical moves or more from the price"
    && one.slots.quiet === "it had no headline on its name in the 2 hours before its first print and none after" && !one.slots.unfollowed, "one cluster is it, never 1 of 1, and no second clause that it was not followed (" + JSON.stringify(one && one.slots) + ")");
  const loud = M.debriefFacts(DOC([C({ t: "SYX505", nb: 3 }), C({ t: "SYX606", nb: 0 })]));
  want(loud && loud.slots.unfollowed === "no headline on a strong cluster's name came after its first print" && loud.slots.quiet, "none followed is said when not every cluster was quiet before (" + JSON.stringify(loud && loud.slots) + ")");
  const oneLed = M.debriefFacts(DOC([C({ t: "SYX505", na: 0 })]));
  want(oneLed && oneLed.slots.followed === "a headline on its name came under a minute after the first print of SYX505 calls", "a single followed cluster is named with how soon (" + (oneLed && oneLed.slots.followed) + ")");
  const allPuts = M.debriefFacts(DOC([C({ t: "SYX505", r: "p" }), C({ t: "SYX606", r: "p" })]));
  want(allPuts && allPuts.slots.split === "all on puts bought" && allPuts.slots.quiet === "all 2 of them had no headline on their name in the 2 hours before their first print and none after", "all of one right (" + JSON.stringify(allPuts && allPuts.slots) + ")");
  const calm = M.debriefFacts(DOC([C({ t: "SYX505", z: 1, ivg: 2 }), C({ t: "SYX606", z: 0.4, ivg: -1 })]));
  want(calm && calm.slots.calm === "none had a best strike 2 typical moves or more from the price or a best print priced 5 volatility points or more above the name's 30-day level", "none far and none rich is said when every cluster's measures are known (" + (calm && calm.slots.calm) + ")");
  const unmeasured = M.debriefFacts(DOC([C({ t: "SYX505", z: 1, ivg: 2 }), C({ t: "SYX606", z: null, ivg: null })]));
  want(unmeasured && !unmeasured.slots.calm, "and never when a cluster's distance or volatility was not measured");
  const unknown = M.debriefFacts(DOC([C({ t: "SYX707", nb: null })]));
  want(unknown && unknown.counts.quiet === 0 && !unknown.slots.quiet, "a cluster whose headlines before were not counted is never called quiet");
  const unheard = M.debriefFacts(DOC([C({ t: "SYX707", nb: 0, nau: 1 }), C({ t: "SYX808", nb: 2 })]));
  want(unheard && unheard.counts.quiet === 0 && !unheard.slots.quiet && !unheard.slots.unfollowed, "nor one whose headlines after were not heard, and then no clause says none came after (" + JSON.stringify(unheard && unheard.slots) + ")");
  const none = M.debriefFacts(DOC([]));
  want(none && none.n === 0 && Object.keys(none.slots).join() === "day", "no strong cluster: the day alone");
  want(M.debriefFacts(null) === null && M.debriefFacts({ session: "x", clusters: [] }) === null, "no document, no facts");

  const rule = M.ruleDebrief(f);
  const vet = rule ? M.vetDebrief(rule.raw, f) : null;
  want(rule && rule.text.startsWith("4 clusters scored strong on Fri 4 Dec, 2 on calls bought and 2 on puts bought, ") && rule.text.includes("The most premium went to SYX101 calls"), "RULE: the count, the day, the split and the leaders (" + (rule && rule.text) + ")");
  want(rule && rule.text.includes("A headline on their name came after the first print of 3 of them, the soonest 12 minutes after, for SYX303 calls, and 1 of them had no headline on its name in the 2 hours before its first print and none after."), "and the first two features in order (" + (rule && rule.text) + ")");
  want(vet && vet.ok && vet.text === rule.text, "the rule's debrief passes the model's own vet");
  const r1 = M.ruleDebrief(one);
  want(r1 && r1.text === "1 cluster scored strong on Fri 4 Dec: SYX505 calls at " + money(9000000) + ". It had no headline on its name in the 2 hours before its first print and none after, and it had a best strike 2 typical moves or more from the price.", "one cluster (" + (r1 && r1.text) + ")");
  const p1 = M.debriefPrompt(one);
  const copyable = Object.values(M.FALL_DEBRIEF_SLOTS).join(" ") + " " + p1.user.split("\n").filter((l) => !l.startsWith("{{")).join(" ");
  want(p1.user.includes("write about it alone") && !/[0-9]/.test(M.DEBRIEF_SYSTEM + copyable) && !/\b(one|two|three|four|five|ten|twenty|thirty)\b/i.test(copyable), "PROMPT: one cluster is written about alone, and no slot meaning or context line holds a figure the model could copy (" + (copyable.match(/[0-9]+|\b(one|two|three|four|five|ten|twenty|thirty)\b/gi) || []).join(",") + ")");
  const r0 = M.ruleDebrief(none);
  want(r0 && r0.text === "No cluster scored strong on Fri 4 Dec.", "none");

  const good = "{{clusters}} scored strong on {{day}}, {{split}}, {{premium}} in all, led by {{leaders}}. What stood out: {{followed}}, and {{far}}.";
  const v1 = M.vetDebrief(good, f);
  want(v1.ok && v1.text.startsWith("4 clusters scored strong on Fri 4 Dec") && v1.dropped.length === 0, "VET: a reply that writes every figure as a slot is kept (" + JSON.stringify(v1) + ")");
  const mixed = good + " Volume ran 3 times the open interest.";
  const v2 = M.vetDebrief(mixed, f);
  want(v2.ok && v2.dropped.length === 1 && v2.dropped[0].why === "digit", "a sentence with a typed digit is dropped, the rest kept");
  const refused = [
    ["{{clusters}} scored strong, led by {{tickers}}.", "unknown-slot"],
    ["{{clusters}} scored strong on {{day}} for {{premium}}, and {{rich}} paid up while NVDA led.", "entity"],
    ["NVDA led the {{clusters}} that scored strong on {{day}}, {{premium}} in all.", "entity"],
    ["{{clusters}} scored strong on {{day}}, {{premium}} in all, from insiders.", "who"],
    ["{{clusters}} scored strong on {{day}}, {{premium}} in all, and the stock will rise.", "forecast"],
    ["{{clusters}} scored strong on {{day}}, <b>{{premium}}</b> in all.", "markup"],
    ["{{day}} was busy.", "ungrounded"],
    ["{{split}}, {{premium}} in all on {{day}}.", "incomplete"],
  ];
  for (const [text, why] of refused) {
    const v = M.vetDebrief(text, f);
    want(!v.ok && (v.why === why || (v.dropped[0] && v.dropped[0].why === why)), "a reply refused for " + why + " (" + JSON.stringify(v) + ")");
  }
  const noLead = M.debriefFacts(DOC([C({ t: "SYX505" }), C({ t: "SYX606", na: null })]));
  want(!M.vetDebrief("{{clusters}} scored strong on {{day}}, {{premium}} in all; a headline followed {{followed}}.", noLead).ok, "a slot the facts do not hold is refused, never filled with nothing");

  const line = M.recordLine(REC());
  want(line === "So far 61% (51% to 70%) of 36 strong clusters over 11 sessions moved the flagged way beyond the market by the next close.", "RECORD: the next close beyond the market (" + line + ")");
  const raw = M.recordLine(REC({ beyond: { n: 0, g: 0, status: "none", hit: null, hitCi: null } }));
  want(raw === "So far 62% (52% to 71%) of 38 strong clusters over 11 sessions moved the flagged way before the market's own move is taken out by the next close.", "the raw record when none is beyond the market (" + raw + ")");
  const thin = M.recordLine({ ...REC(), cells: [{ h: 1, band: "all", n: 5, g: 3, status: "thin", hit: 0.6, hitCi: null, beyond: { n: 4, g: 3, status: "thin", hit: 0.75, hitCi: [0.3, 0.95] } }] });
  want(thin === "So far 75% (30% to 95%) of 4 strong clusters over 3 sessions moved the flagged way beyond the market by the next close, a sketch, not a rate.", "a sketch says so (" + thin + ")");
  const waiting = M.recordLine({ v: 1, sessions: 0, minSessions: 10, cells: [] });
  want(waiting === "Their outcomes are measured from the nightly closes after the session." && M.recordLine(null) === null, "nothing measured yet is said, no record is none");

  const byModel = M.debriefOf(f, { by: "model", text: v1.text, model: "m1", guard: null }, REC(), 1000);
  want(byModel && byModel.by === "model" && byModel.text === v1.text && byModel.model === "m1" && byModel.record === line && M.validDebrief(byModel), "DEBRIEF: the model's, with the site's record line");
  const byRule = M.debriefOf(f, { by: "rule", guard: "fall:refused" }, null, 1000);
  want(byRule && byRule.by === "rule" && byRule.text === rule.text && byRule.guard === "fall:refused" && byRule.record === null, "the rule's when the model's was refused, with the reason");
  const quiet = M.debriefOf(none, null, REC(), 1000);
  want(quiet && quiet.by === "rule" && quiet.guard === "nothing-strong" && quiet.text === r0.text, "a session with nothing strong asks no model");
  const stray = M.debriefOf(none, { by: "model", text: "Something happened.", model: "m1" }, null, 1000);
  want(stray && stray.by === "rule" && stray.text === r0.text, "and takes no model's wording for it");
  want(!M.validDebrief({ ...byModel, text: "" }) && !M.validDebrief({ ...byModel, by: "x" }) && !M.validDebrief(null), "an invalid debrief is refused");
  return bad;
}

const CL = (o) => ({ t: "SYX101", r: "c", e: "2026-12-18", s: 80, ss: CLOSE - 120 * MIN, pc: 5000000, n: 3, top: 91, ct: 1200, ks: 2, sw: 1,
  first: CLOSE - 150 * MIN, last: CLOSE - 100 * MIN, nb: 0, na: null, ...o });
const book = (session = DAY, alerts = [CL({ ck: "SYX101|c|2026-12-18" }), CL({ ck: "SYX202|p|2026-12-18", t: "SYX202", r: "p", pc: 9000000 })]) => ({
  v: 1, session, rule: "fall-v1", whole: true, funnel: {}, levels: { watch: null, flag: null, strong: null }, alerts, notes: [],
});
const hubOf = (b) => async () => b;

async function storeBattery(S, N = NOW) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const at = CLOSE + 30 * MIN;
  const on = (f) => ({ DB: f.D1, FLOWS_FALL: "owner" });
  try {
    {
      const f = fakeD1();
      const seen = [];
      const brief = (doc) => { seen.push(doc.session); return LEAF.debriefOf(LEAF.debriefFacts(doc), null, null, at); };
      const wrote = await S.fallDayTick(on(f), at, { hub: hubOf(book()), debrief: brief });
      want(wrote.wrote === true && wrote.debrief === "rule" && seen.join() === DAY, "TICK: the debrief is written with the kept session (" + JSON.stringify(wrote) + ")");
      const doc = JSON.parse(f.db.prepare("SELECT payload FROM flows_fall_day WHERE session = ?").get(DAY).payload);
      want(doc.debrief && doc.debrief.by === "rule" && doc.debrief.text.startsWith("2 clusters scored strong on Fri 4 Dec"), "the kept session holds it (" + (doc.debrief && doc.debrief.text) + ")");
      const row = f.db.prepare("SELECT scope, fingerprint, summary, ideas, llm FROM flows_neuron WHERE scope = 'debrief'").get();
      want(row && row.fingerprint === DAY && row.summary === doc.debrief.text && row.llm === 0 && JSON.parse(row.ideas).session === DAY, "and the Neuron's latest debrief row (" + JSON.stringify(row) + ")");
      const body = await N.readNowBody({ DB: f.D1, FLOWS_NOW_READ: "rule" }, { at, label: (m) => "Label " + m, owner: true });
      want(body.debrief && body.debrief.session === DAY && body.debrief.text === doc.debrief.text && body.debrief.by === "rule", "READ: the live read's body carries it for the owner (" + JSON.stringify(body.debrief) + ")");
      const member = await N.readNowBody({ DB: f.D1, FLOWS_NOW_READ: "rule" }, { at });
      want(member.status !== "unavailable" && member.debrief === null, "a member who may not open the Waterfall gets none (" + JSON.stringify(member.debrief) + ")");
      const open = await N.readNowBody({ DB: f.D1, FLOWS_NOW_READ: "rule", FLOWS_FALL: "on" }, { at });
      want(open.debrief && open.debrief.session === DAY, "with the Waterfall open to every member, a member reads it");
      const shut = await N.readNowBody({ DB: f.D1, FLOWS_NOW_READ: "rule", FLOWS_FALL: "off" }, { at, owner: true });
      want(shut.debrief === null, "and with the Waterfall off, not even the owner");
      const offBody = await N.readNowBody({ DB: f.D1, FLOWS_NOW_READ: "off" }, { at });
      want(offBody.debrief === null || offBody.debrief === undefined, "and not when the live read is off");
      f.db.prepare("INSERT INTO flows_fall_day (session, written_at, n, payload) VALUES (?, ?, ?, ?)").run("2026-12-07", 1, 0, JSON.stringify({ v: 1, session: "2026-12-07", clusters: [] }));
      f.db.prepare("UPDATE flows_neuron SET fingerprint = '2026-12-07' WHERE scope = 'debrief'").run();
      const f2 = await S.fallDayTick(on(f), at, { hub: hubOf(book()), debrief: brief });
      want(f2.skipped === "held", "a kept session is not written again");
      const older = S.debriefRow("2026-12-03", LEAF.debriefOf(LEAF.debriefFacts(DOC([], "2026-12-03")), null, null, at));
      await f.D1.prepare(S.FALL_DAY_SQL.debrief).bind(...older).run();
      want(f.db.prepare("SELECT fingerprint FROM flows_neuron WHERE scope = 'debrief'").get().fingerprint === "2026-12-07", "an older session's debrief never replaces a newer one");
    }
    {
      const f = fakeD1();
      const wrote = await S.fallDayTick(on(f), at, { hub: hubOf(book()), debrief: async () => { throw new Error("model down"); } });
      const doc = JSON.parse(f.db.prepare("SELECT payload FROM flows_fall_day WHERE session = ?").get(DAY).payload);
      want(wrote.wrote === true && wrote.debrief === null && doc.debrief === undefined, "a debrief that fails leaves the session kept without one (" + JSON.stringify(wrote) + ")");
      want(!f.db.prepare("SELECT scope FROM flows_neuron WHERE scope = 'debrief'").get(), "and writes no debrief row");
      const junk = await S.fallDayTick(on(fakeD1()), at, { hub: hubOf(book()), debrief: async () => ({ by: "model", text: "" }) });
      want(junk.wrote === true && junk.debrief === null, "an invalid debrief is not kept");
    }
  } catch (error) {
    bad.push("threw: " + (error && error.message));
  }
  return bad;
}

async function routeBattery() {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const H = await import("./dossier-harness.mjs");
  const { FIXTURE_ROSTER } = await import("./lib/fixture-roster.mjs");
  const [owner, member] = FIXTURE_ROSTER;
  const at = CLOSE + 30 * MIN;
  const f = fakeD1();
  const row = DAYSTORE.debriefRow(DAY, LEAF.debriefOf(LEAF.debriefFacts(DOC(FOUR)), null, null, at));
  await f.D1.prepare(DAYSTORE.FALL_DAY_SQL.debrief).bind(...row).run();
  const env = { FLOWS_NOW_READ: "rule", FLOWS_FALL: "owner", FLOWS_RT_USERS: owner };
  const asOwner = await (await H.client(f.D1, env, owner))("/api/flows/neuron-live");
  want(asOwner.res.status === 200 && asOwner.body.debrief && asOwner.body.debrief.session === DAY && asOwner.body.debrief.text.startsWith("4 clusters scored strong"),
    "ROUTE: the owner reads the debrief (" + JSON.stringify(asOwner.body && asOwner.body.debrief) + ")");
  const asMember = await (await H.client(f.D1, env, member))("/api/flows/neuron-live");
  want(asMember.res.status === 200 && asMember.body.debrief === null && !asMember.text.includes("SYX101"), "a member gets the live read and no debrief, and no ticker of the Waterfall's clusters");
  const opened = await (await H.client(f.D1, { ...env, FLOWS_FALL: "on" }, member))("/api/flows/neuron-live");
  want(opened.body && opened.body.debrief && opened.body.debrief.session === DAY, "with the Waterfall open to every member, a member reads it");
  return bad;
}

eq(leafBattery(LEAF).join(" | "), "", "the leaf");
eq((await storeBattery(DAYSTORE)).join(" | "), "", "the store");
eq((await routeBattery()).join(" | "), "", "the route");

const PLANTS = [
  ["leaders by score", "shared/flows-fall-debrief.js", [["(b.pc - a.pc) || (b.s - a.s)", "(b.s - a.s) || (b.pc - a.pc)"]], "leaf"],
  ["quiet with a headline after", "shared/flows-fall-debrief.js", [["if (c.nb === 0 && after === null && c.nau !== 1) counts.quiet++;", "if (c.nb === 0 && c.nau !== 1) counts.quiet++;"]], "leaf"],
  ["an unknown count before read as quiet", "shared/flows-fall-debrief.js", [["if (c.nb === 0 && after === null && c.nau !== 1) counts.quiet++;", "if (!c.nb && after === null && c.nau !== 1) counts.quiet++;"]], "leaf"],
  ["an unknown after read as quiet", "shared/flows-fall-debrief.js", [["if (c.nb === 0 && after === null && c.nau !== 1) counts.quiet++;", "if (c.nb === 0 && after === null) counts.quiet++;"]], "leaf"],
  ["none followed said with an after unknown", "shared/flows-fall-debrief.js", [["  else if (counts.quiet < n && !cs.some((c) => c.nau === 1)) slots.unfollowed", "  else if (counts.quiet < n) slots.unfollowed"]], "leaf"],
  ["the far line exclusive", "shared/flows-fall-debrief.js", [["c.z >= FALL_DEBRIEF.far", "c.z > FALL_DEBRIEF.far"]], "leaf"],
  ["the soonest by the first in the list", "shared/flows-fall-debrief.js", [["if (soon === null || after < soon.na || (after === soon.na && c.pc > soon.pc))", "if (soon === null)"]], "leaf"],
  ["a line typed into a slot's meaning", "shared/flows-fall-debrief.js", [['  far: "a clause on the strong clusters far from the price, to write as it is",', '  far: "a clause on the strong clusters two typical moves or more from the price, to write as it is",']], "leaf"],
  ["none far said with a measure missing", "shared/flows-fall-debrief.js", [["if (!counts.far && !counts.rich && cs.every((c) => finite(c.z) && finite(c.ivg)))", "if (!counts.far && !counts.rich)"]], "leaf"],
  ["a single followed cluster written as one of them", "shared/flows-fall-debrief.js", [['  if (k === 1) return "a headline on its name came " + when + " after the first print of " + nameOf(soon);\n', ""]], "leaf"],
  ["one cluster said as one of one", "shared/flows-fall-debrief.js", [['if (k === n) return n === 1 ? "it" : "all " + grouped(n) + " of them";', 'if (k === n) return "all " + grouped(n) + " of them";']], "leaf"],
  ["a typed digit let through", "shared/flows-fall-debrief.js", [['  if (DIGIT.test(bare)) return { ok: false, why: "digit", culprit: (/\\S*[0-9]\\S*/.exec(bare) || [""])[0] };\n', ""]], "leaf"],
  ["a typed ticker let through", "shared/flows-fall-debrief.js", [['    if (/^[A-Z]{2,}$/.test(w)) return { ok: false, why: "entity", culprit: w };\n', ""]], "leaf"],
  ["a slot the facts lack filled with nothing", "shared/flows-fall-debrief.js", [['    if (!Object.prototype.hasOwnProperty.call(facts.slots, name)) return { ok: false, why: "empty-slot", culprit: name };\n', ""]], "leaf"],
  ["the record read before the market is taken out", "shared/flows-fall-debrief.js", [["const use = beyond || (cell && cell.n > 0 ? cell : null);", "const use = cell && cell.n > 0 ? cell : beyond;"]], "leaf"],
  ["a sketch read as a rate", "shared/flows-fall-debrief.js", [['const sketch = use.status === "thin" ? ", a sketch, not a rate" : "";', 'const sketch = "";']], "leaf"],
  ["a model asked about an empty session", "shared/flows-fall-debrief.js", [["const model = said && said.by === \"model\" && typeof said.text === \"string\" && said.text && facts.n > 0;", "const model = said && said.by === \"model\" && typeof said.text === \"string\" && said.text;"]], "leaf"],
  ["an older debrief replaces a newer one", "server/fall-day.js", [[" WHERE excluded.fingerprint >= flows_neuron.fingerprint", ""]], "store"],
  ["a failed debrief loses the session", "server/fall-day.js", [["    try { brief = await debrief(built); } catch { brief = null; }", "    brief = await debrief(built);"]], "store"],
  ["the debrief sent to a reader who may not open the Waterfall", "server/neuron-now.js", [["  const debriefOn = mode !== \"off\" && fallOpen(env, owner === true);", "  const debriefOn = mode !== \"off\";"]], "now"],
  ["the debrief left out of the live body", "server/neuron-now.js", [['const base = { v: NOW_READ.v, mode, debrief: mode === "off" ? null : debriefOfRow(debrief, label) };', "const base = { v: NOW_READ.v, mode, debrief: null };"]], "now"],
];

let killed = 0;
for (const [title, file, transforms, kind] of PLANTS) {
  const M = await loadMutated(file, transforms);
  const got = kind === "leaf" ? leafBattery(M) : kind === "store" ? await storeBattery(M) : await storeBattery(DAYSTORE, M);
  ok(got.length > 0, "PLANTED: " + title + " must fail its battery");
  killed++;
}
eq(killed, PLANTS.length, "every planted wrong build fails");

console.log("flows-fall-debrief: " + checks + " checks; " + PLANTS.length + " planted wrong builds fail");
