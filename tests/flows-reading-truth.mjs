import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as R from "../shared/flows-reading.js";
import { archetype, ARCHETYPES } from "./reading-archetypes.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const FIX = JSON.parse(readFileSync(new URL("./fixtures-reading-truth.json", import.meta.url), "utf8"));
const FILE = "shared/flows-reading-truth.js";
const clone = (x) => JSON.parse(JSON.stringify(x));
const pct = (n, of) => Math.round((1000 * n) / of) / 10;

function battery(T) {
  const bad = [];
  const want = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); };
  const d = archetype("momentum"), tags = R.heldTags(d), index = R.readIndex(R.forReading(d));
  const sections = {
    identity: { text: "A software maker.", cites: ["identity.description"] },
    now: { text: "The shares are up 6.30% in a month. The price is pinned. Net premium is +$9.40M.", cites: ["price.r21", "options.state", "flow.strip.net"] },
    drivers: [{ text: "The close sits 9.40% above its 50-day average.", cites: ["price.sma50"] }, { text: "RSI reads 72.0 of 100. Volume runs at 1.90 of normal.", cites: ["price.rsi", "price.rvol"] }],
    tensions: [{ text: "Premium leans to calls while the price is pinned.", cites: ["flow.strip.lean", "options.state"] }],
    watch: [{ text: "Below $124.00 hedging adds to a fall.", cites: ["options.engine.level.flip"] }],
    unknown: [{ text: "x", missing: ["news"] }],
  };
  const req = T.truthRequest(sections, d);
  want(req.where.length === 8 && Object.keys(req.questions).length === 8, "ask: one question a sentence, identity left to its own check");
  want(req.where[0].part === "now" && req.where[0].at === null && req.where[3].part === "drivers" && req.where[5].at === 1 && req.where[5].i === 1, "ask: each question knows the sentence it stands for");
  want(Object.values(req.questions).every((q) => q.type === "noul" && /checked against the facts only/.test(q.instructions)) && req.questions.s1.instructions.includes("The price is pinned."), "ask: the question carries the sentence as it is printed");
  want(req.state.facts[index.get("price.r21").label] === "+6.30%" && req.state.facts[index.get("options.engine.level.flip").label] === "$124.00", "facts: every cited figure is there, as printed");
  want(T.TRUTH_BASE.filter((id) => index.get(id) && index.get(id).usable).every((id) => Object.hasOwn(req.state.facts, index.get(id).label)), "facts: the price, the walls, the state and the flow are there whatever was cited");
  want(!JSON.stringify(req.state).includes("options.") && typeof req.state.how_to_read === "string", "facts: plain labels and no ids, with the words of the trade explained");
  want(T.sentenceQuestion("He said \"up\".").includes("'up'"), "ask: a quotation mark in a sentence cannot close the question's own");
  want(T.truthRequest({ now: null, drivers: [] }, d) === null, "ask: nothing to ask is no request");
  const many = T.truthRequest({ now: { text: "A b c. ".repeat(60).trim(), cites: ["price.last"] } }, d);
  want(many.where.length === T.TRUTH.SENTENCES_MAX, "ask: never more questions than one call takes");

  const say = (list) => Object.fromEntries(req.where.map((_, i) => ["s" + i, { type: "noul", p: list[i] === undefined ? 0.95 : list[i] }]));
  const all = T.applyTruth(sections, req, say([]), d);
  want(all.ok && JSON.stringify(all.sections) === JSON.stringify(sections) && all.removed === 0 && all.read === 8 && all.refused.length === 0, "apply: supported sentences are printed word for word");
  const one = T.applyTruth(sections, req, say([, 0.1]), d);
  want(one.ok && one.sections.now.text === "The shares are up 6.30% in a month. Net premium is +$9.40M." && one.removed === 1, "apply: a doubted sentence goes and its neighbours stay");
  want(one.sections.now.cites.join() === "price.r21,flow.strip.net", "apply: and the cite only it used goes with it");
  want(one.refused.length === 1 && one.refused[0].section === "now" && one.refused[0].why === "unsupported" && one.refused[0].support === 0.1 && one.refused[0].detail === "The price is pinned.", "apply: the refusal names the sentence and its support");
  const second = T.applyTruth(sections, req, say([, , , , , 0.2]), d);
  want(second.sections.drivers.length === 2 && second.sections.drivers[1].text === "RSI reads 72.0 of 100." && second.refused[0].section === "drivers.1", "apply: the second sentence of the second driver is the one that goes");
  const whole = T.applyTruth(sections, req, say([, , , 0.05]), d);
  want(whole.sections.drivers.length === 1 && whole.sections.drivers[0].text.startsWith("RSI"), "apply: an item with no sentence left goes");
  const none = T.applyTruth(sections, req, say([0, 0, 0]), d);
  want(none.ok === false && none.sections.now === null, "apply: a reading whose situation is not supported does not stand");
  want(T.applyTruth(sections, req, say([T.TRUTH.SUPPORT_MIN]), d).removed === 0 && T.applyTruth(sections, req, say([T.TRUTH.SUPPORT_MIN - 0.001]), d).removed === 1, "apply: the line is held from both sides");
  want(sections.now.text.split(". ").length === 3 && sections.drivers.length === 2, "apply: what came in is not written to");
  for (const answers of [null, undefined, {}, { s0: null }, { s0: { p: NaN } }, { s0: { p: 1.2 } }, { s0: { p: -0.1 } }, { s0: { p: "0.1" } }, { s0: 0.1 }, []]) {
    const r = T.applyTruth(sections, req, answers, d);
    want(r.ok && r.removed === 0 && r.read === 0 && JSON.stringify(r.sections) === JSON.stringify(sections), "silence: an answer that cannot be read refuses nothing and is not counted as read");
  }

  let good = 0, swapped = 0, lost = 0, caught = 0;
  for (const row of FIX.readings) {
    const dossier = archetype(row.dossier);
    const ask = T.truthRequest(row.sections, dossier);
    want(ask.where.every((w, i) => row.sentences[i].s === w.sentence && !row.sentences[i].swap), "recorded: the questions asked are the ones the recording answered");
    const r = T.applyTruth(row.sections, ask, Object.fromEntries(ask.where.map((_, i) => ["s" + i, { p: row.sentences[i].p2 }])), dossier);
    want(r.read === ask.where.length, "recorded: every recorded answer is read");
    lost += r.removed;
    good += ask.where.length;
    for (const x of row.sentences.filter((y) => y.swap)) {
      swapped++;
      const w = { where: [{ part: "now", at: null, i: 0, sentence: x.s }] };
      if (!T.applyTruth({ now: { text: x.s, cites: [] } }, w, { s0: { p: x.p2 } }, dossier).ok) caught++;
    }
  }
  bad.lost = pct(lost, good);
  bad.caught = pct(caught, swapped);
  bad.good = good;
  bad.swapped = swapped;
  want(good >= 60 && swapped >= 60, "recorded: the set is large enough to say anything");
  want(caught / swapped >= 0.95, "recorded: at least nineteen in twenty turned sentences are caught");
  want(lost / good <= 0.08, "recorded: at most one in twelve of the model's own sentences is lost");
  void tags;
  return bad;
}

const shipped = battery(await import("../shared/flows-reading-truth.js"));
assert.deepEqual([...shipped], [], "THE SHIPPED TRUTH CHECK holds every rule: " + shipped.join(" | "));
checks++;
ok(FIX.readings.every((r) => ARCHETYPES.includes(r.dossier)) && /No row of the feed/.test(FIX.provenance), "the recorded sentences are about invented companies and say so");
const flash = FIX.readings.flatMap((r) => r.sentences);
const at = (key, line) => ({ lost: pct(flash.filter((x) => !x.swap && x[key] < line).length, flash.filter((x) => !x.swap).length), caught: pct(flash.filter((x) => x.swap && x[key] < line).length, flash.filter((x) => x.swap).length) });
console.log(`  Clef 2 at 0.4: ${JSON.stringify(at("p2", 0.4))}; Clef-flash at 0.4: ${JSON.stringify(at("pf", 0.4))} (per cent of ${shipped.good} sentences lost, of ${shipped.swapped} turned sentences caught)`);

const PLANTS = [
  ["the line dropped", [["SUPPORT_MIN: 0.4,", "SUPPORT_MIN: 0,"]], "apply"],
  ["the line too high", [["SUPPORT_MIN: 0.4,", "SUPPORT_MIN: 0.9,"]], "recorded"],
  ["the comparison turned", [["w.p !== null && w.p < min", "w.p !== null && w.p > min"]], "apply"],
  ["an unread answer refuses", [["w.p !== null && w.p < min", "(w.p === null || w.p < min)"]], "silence"],
  ["a probability past one is believed", [["Number.isFinite(p) && p >= 0 && p <= 1", "Number.isFinite(p)"]], "silence"],
  ["the item's place forgotten", [["w.part === part && w.at === at", "w.part === part"]], "apply"],
  ["the cites kept whole", [["const cites = citesUsed(left, arr(item.cites), index);", "const cites = arr(item.cites);"]], "apply"],
  ["an emptied item kept", [["    if (!left.length) return null;\n", "    if (!left.length) return item;\n"]], "apply"],
  ["a reading without its situation stands", [["return { ok: next.now !== null,", "return { ok: true,"]], "apply"],
  ["the base facts left out", [["[...cited, ...TRUTH_BASE]", "[...cited]"]], "facts"],
  ["no bound on the questions", [["  return out.slice(0, TRUTH.SENTENCES_MAX);", "  return out;"]], "ask"],
  ["the sentence not asked", [["\\\"\" + String(sentence).replace(/\"/g, \"'\") +", "\\\"\" + \"\" +"]], "ask"],
];
let salt = 700;
for (const [title, transforms, group] of PLANTS) {
  let got;
  try { got = battery(await loadMutated(FILE, transforms, { salt: salt++ })); } catch (error) { got = ["crash: " + error.message]; }
  ok(got.some((m) => m.startsWith(group + ":")), `PLANTED WRONG BUILD (${title}) is caught by the ${group} probe (failed: ${got.join(" | ") || "none"})`);
}
void clone;
console.log(`✓ flows-reading-truth: ${checks} checks — every sentence of a reading put to a decision model beside its figures, a doubted one removed with its cite and named, an unreadable answer refusing nothing, a reading with no supported situation not standing; ${shipped.caught}% of ${shipped.swapped} turned sentences caught and ${shipped.lost}% of ${shipped.good} lost on the recorded answers; ${PLANTS.length} planted wrong builds that each fail`);
