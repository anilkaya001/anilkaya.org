import { readFileSync } from "node:fs";
import { loadMutated, ROOT } from "./truth/mutants.mjs";
import { recorder } from "./lib/ff-c-kit.mjs";
import { battery } from "./lib/ff-c-legs-battery.mjs";
import { calibrateBattery } from "./lib/ff-c-calibrate-battery.mjs";
import { FORBIDDEN } from "../shared/ff-contract.js";

const FILES = {
  metrics: "scripts/flows-legs/ff-metrics.mjs",
  carry: "scripts/flows-legs/ff-carry.mjs",
  section: "scripts/flows-nightly/sections/ff.mjs",
  calibrate: "scripts/flows-legs/ff-calibrate.mjs",
};

async function mods(plant = null) {
  const out = {};
  for (const [name, rel] of Object.entries(FILES)) {
    out[name] = await loadMutated(rel, plant && plant.target === name ? plant.transforms : [], { salt: plant ? 1 : 0 });
  }
  return out;
}

async function run(plant) {
  const R = recorder();
  try {
    const M = await mods(plant);
    const only = plant ? plant.only || ONLY[plant.target] : null;
    await battery(M, R, only);
    if (!only || only.includes("calibrate")) calibrateBattery(M, R);
  } catch (error) {
    R.fails.push("threw: " + (error && error.message ? error.message : error));
  }
  return R;
}

const ONLY = { metrics: ["emit", "syn", "request"], carry: ["carry"], section: ["section"], calibrate: ["calibrate"] };

const P = (name, target, from, to, only = null) => ({ name, target, transforms: [[from, to]], only });

const PLANTS = [
  P("stale hist taken as fresh", "metrics", "if (hist.asOf !== session) {", "if (false) {"),
  P("z stored at the wrong scale", "metrics", "const q = scaledInt(value, this.metric.unit);", "const q = Math.round(value * 10);"),
  P("sector needs a single constituent", "metrics", "if (chosen.length < LIMITS.minConstituents) {", "if (chosen.length < 1) {"),
  P("sector baseline set of one day", "metrics", "export const SECTOR_SET_MIN_DAYS = 18;", "export const SECTOR_SET_MIN_DAYS = 1;"),
  P("clear at ten sessions", "metrics", "clear.put(i, ed.value > CLEAR_AHEAD ? 1 : 0);", "clear.put(i, ed.value >= CLEAR_AHEAD ? 1 : 0);"),
  P("thin counts either side", "metrics", "if (calls >= THIN_CONTRACTS && puts >= THIN_CONTRACTS)", "if (calls >= THIN_CONTRACTS || puts >= THIN_CONTRACTS)"),
  P("skew level keeps the engine's put minus call sign", "metrics", "else rr.put(i, times100(-f.value));", "else rr.put(i, times100(f.value));"),
  P("stored skew series read without the sign change", "metrics", "at.set(d, -ser.rr25[i] * 100);", "at.set(d, ser.rr25[i] * 100);"),
  P("skew shift ignores the name's own noise", "metrics", "const bar = Math.max(R.bandPt, R.noiseMult * noise);", "const bar = R.bandPt;"),
  P("skew shift without the half-point band", "metrics", "const bar = Math.max(R.bandPt, R.noiseMult * noise);", "const bar = R.noiseMult * noise;"),
  P("skew shift on one session", "metrics", "{ recent: 5, recentMin: 4, base: 20,", "{ recent: 1, recentMin: 1, base: 20,"),
  P("skew shift on a short base", "metrics", "if (kept.length < R.baseMin) return", "if (kept.length < 1) return"),
  P("skew level on three recent sessions", "metrics", "if (recent.length < R.recentMin) return", "if (recent.length < 3) return"),
  P("stale skew series read", "metrics", "if (ser.last !== session) return { reason: \"stale\" };", "if (false) return { reason: \"stale\" };"),
  P("skew base includes the recent sessions", "metrics", "const baseDays = before.slice(R.recent - 1).reverse();", "const baseDays = before.slice(0, R.base).reverse();"),
  P("skew shift needs only the recent side", "metrics", "flip: level >= bar && was <= -bar ? 1 : 0", "flip: level >= bar ? 1 : 0"),
  P("skew noise not halved for a difference", "metrics", "medianOf(diffs.map((v) => Math.abs(v - dm)))) / Math.SQRT2;", "medianOf(diffs.map((v) => Math.abs(v - dm))));"),
  P("thin premium counts either side", "metrics", "cp >= THIN_PREMIUM && pp >= THIN_PREMIUM", "cp >= THIN_PREMIUM || pp >= THIN_PREMIUM"),
  P("put to call premium inverted", "metrics", "out.set(d, pp / cp);", "out.set(d, cp / pp);"),
  P("put premium z read from call premium", "metrics", "robustColumn(zpp, i, { x: today, series: hist.pp, days });", "robustColumn(zpp, i, { x: today, series: hist.cp, days });"),
  P("log columns read as plain numbers", "metrics", "[\"pp\", \"lpp\", unpackLogSeries],", "[\"pp\", \"lpp\", unpackSeries],"),
  P("a history without premium columns read as zero", "metrics", "for (const c of [pp, zpp, zr]) c.miss(i, \"short_history\");", "for (const c of [pp, zpp, zr]) c.put(i, 0);"),
  P("a zero put premium read as missing", "metrics", "  pp.put(i, today);\n  robustColumn(zpp", "  if (today > 0) pp.put(i, today);\n  robustColumn(zpp"),
  P("no byte cap", "metrics", "while (bytes > FF_METRICS_CAP && rows.length) {", "while (false) {"),
  P("grade zero facts accepted", "metrics", "if (!(fact.g >= 2)) return { reason: \"thin\" };", "if (!(fact.g >= 0)) return { reason: \"thin\" };"),
  P("redirects followed with the bearer", "metrics", "redirect: \"error\",", "redirect: \"follow\","),
  P("implied ratio inverted", "metrics", "return { value: implied / mean, n: moves.length };", "return { value: mean / implied, n: moves.length };"),
  P("iv change in fractions", "metrics", "iv1.put(i, times100(d.value));", "iv1.put(i, d.value);"),
  P("confirmation from the level not the change", "metrics", "Math.max(0, hit.currOi - hit.prevOi) / w.size", "Math.max(0, hit.currOi) / w.size"),
  P("negative confirmation kept", "metrics", "Math.min(1, Math.max(0, hit.currOi - hit.prevOi) / w.size)", "Math.min(1, (hit.currOi - hit.prevOi) / w.size)"),
  P("floor ignored", "metrics", "col.baseline(i, r.n, r.floored);", "col.baseline(i, r.n, false);"),
  P("baseline count dropped", "metrics", "if (this.n) this.n[i] = Number.isInteger(n) ? n : null;", "if (this.n) this.n[i] = null;"),
  P("not carded names read as zero", "metrics", "cols[id].miss(i, \"not_carded\");", "cols[id].put(i, 0);"),
  P("carry takes closing windows too", "carry", "r.opening === true &&", "r.opening !== false &&"),
  P("carry keeps every window", "carry", "const CARRY_ROWS = 180", "const CARRY_ROWS = 1800"),
  P("carry smallest first", "carry", "const byRank = (a, b) => b.prem - a.prem ||", "const byRank = (a, b) => a.prem - b.prem ||"),
  P("a same-night rerun confirms itself", "carry", "if (stored.sessionDate === session) {", "if (stored.sessionDate === session) {\n    return { windows: stored.windows, from: session, reason: null };"),
  P("old record confirmed against", "carry", "return none(stored.sessionDate > session ? \"same_session\" : \"stale\", stored.sessionDate);", "return { windows: stored.windows, from: stored.sessionDate, reason: null };"),
  P("prior never shed", "carry", "while (JSON.stringify(payload).length > FF_CARRY_CAP && priorRows.length) {", "while (false) {"),
  P("fixture leak swallowed", "section", "if (error && error.fixtureLeak) throw error;", "if (false) throw error;"),
  P("dry run asks the evaluator", "section", "if (metrics && !dry) {", "if (metrics) {"),
  P("switch inverted", "section", "!== \"off\"", "=== \"off\""),
  P("carry blocked by the metrics", "section", "alerts: store.flowalerts, carried", "alerts: metrics ? store.flowalerts : null, carried"),
  P("wrong cadence asked", "section", "cadence: \"nightly\" });\n      } catch", "cadence: \"live\" });\n      } catch"),
  P("calibration stored after the evaluator is asked", "section", "  let calibration = null;\n  await attempt(FF_CALIBRATION_KEY,", "  let calibration = null;\n  if (false) await attempt(FF_CALIBRATION_KEY,"),
  P("an empty calibration published", "section", "if (!built.payload) throw new Error(\"nothing to calibrate (\" + built.reason + \")\");", "if (!built.payload) return { v: 1 };"),
  P("outside count dropped from the stage record", "section", "outside: out.calibration ? out.calibration.outside.length : \"not measured\",", "outside: 0,"),
  P("family test skipped", "calibrate", "if (fam.cutoff !== null) for (const key of entered) if (key >= fam.cutoff) hits++;", "for (const key of entered) hits++;"),
  P("facts gate the family", "calibrate", "      if (!familyKnown) continue;\n      keys.push(key);", "      if (!familyKnown || !entry) continue;\n      keys.push(key);"),
  P("an unknown fact read as true", "calibrate", "        entry = false;\n        allKnown = false;", "        allKnown = false;"),
  P("the larger z taken into the family", "calibrate", "if (e < key) key = e;", "if (key === Infinity || e > key) key = e;"),
  P("the session inside its own baseline", "calibrate", "for (let k = 1; k <= lookback; k++) before.push(dates[i - k]);", "for (let k = 0; k < lookback; k++) before.push(dates[i - k]);"),
  P("placebo in the real order", "calibrate", "out.push({ order: permutation(length, next), into: \"placebo\" });", "out.push({ order: Array.from({ length }, (_, i) => i), into: \"placebo\" });"),
  P("the replay counted as placebo", "calibrate", "into: \"replay\" }];", "into: \"placebo\" }];"),
  P("verdict never outside", "calibrate", "verdict: v.suspended ? \"outside\" : \"inside\"", "verdict: \"inside\""),
  P("a warming wire given a verdict", "calibrate", "if (nights < minNights) return { status: \"warming\", verdict: null, p: null };", ""),
  P("a fact wire given a verdict", "calibrate", "if (control !== \"bh\") return { status: \"ok\", verdict: null, p: null };", ""),
  P("rates a night, not a week", "calibrate", "round((SESSIONS_PER_WEEK * count) / t.nights, 4)", "round(count / t.nights, 4)"),
  P("the seed ignores the session", "calibrate", "seedOf(limits.salt + \"|\" + sessionDate)", "seedOf(limits.salt)"),
  P("an anomaly without history calibrated on its facts", "calibrate", "if (skipped.some((c) => c.kind === \"anomaly\")) return", "if (false) return"),
  P("a wire across two histories replayed", "calibrate", "if (groups.size > 1) return", "if (false) return"),
  P("calibration byte cap ignored", "calibrate", "if (bytes > FF_CALIBRATION_CAP) throw", "if (false) throw"),
  P("expected firings at the threshold tail of one name", "calibrate", "t.expected += expectedFor(r.m, wire.pThr, wire.q);", "t.expected += r.m * wire.pThr;"),
  P("a night with nobody to read counted", "calibrate", "  if (!(size > 0)) return;\n", ""),
  P("the skew lookback one session short", "calibrate", "const lookback = limits.skewLookback - 1;", "const lookback = limits.skewLookback - 2;"),
  P("fewer shuffles than the method states", "calibrate", "const count = Math.ceil(limits.placeboNights / perShuffle);\n    shuffles.hist = count;", "const count = Math.ceil(limits.placeboNights / perShuffle) - 1;\n    shuffles.hist = count + 1;"),
];

const real = await run(null);
if (real.fails.length) {
  for (const f of real.fails.slice(0, 25)) console.error("  FAIL " + f);
  console.error(`ff-c-legs: ${real.fails.length} of ${real.checks} checks failed on the real modules`);
  process.exit(1);
}
console.log(`ff-c-legs: ${real.checks} checks hold on the real modules`);

let survivors = [];
const stale = [];
for (const plant of PLANTS) {
  const r = await run(plant);
  if (r.fails.some((f) => f.includes("mutant did not apply"))) stale.push(plant.name + ": " + r.fails.find((f) => f.includes("mutant did not apply")));
  if (!r.fails.length) survivors.push(plant.name);
  else if (process.env.FF_C_VERBOSE) console.log(`  plant ${plant.name}: ${r.fails.length} fail, first ${r.fails[0]}`);
}
if (stale.length) {
  console.error("ff-c-legs: planted wrong builds that no longer apply to the source: " + stale.join("; "));
  process.exit(1);
}
if (survivors.length) {
  console.error("ff-c-legs: planted wrong builds survived: " + survivors.join("; "));
  process.exit(1);
}
console.log(`ff-c-legs: ${PLANTS.length} planted wrong builds all fail`);

let scanFails = 0;
for (const rel of Object.values(FILES)) {
  const text = readFileSync(new URL("../" + rel, import.meta.url), "utf8");
  for (const f of FORBIDDEN.imports) {
    if (text.includes(f.replace(/^.*\//, ""))) {
      console.error(`  FAIL ${rel} names a forbidden module ${f}`);
      scanFails++;
    }
  }
  for (const tok of FORBIDDEN.sourceTokens) {
    if (text.includes(tok)) {
      console.error(`  FAIL ${rel} uses ${tok}`);
      scanFails++;
    }
  }
  if (/\/\/|\/\*/.test(text.replace(/https?:\/\/[^\s"']*/g, ""))) {
    console.error(`  FAIL ${rel} holds a comment`);
    scanFails++;
  }
  if (/\btape\b/i.test(text)) {
    console.error(`  FAIL ${rel} says the forbidden word`);
    scanFails++;
  }
  if (/UW_API_KEY|unusualwhales/i.test(text)) {
    console.error(`  FAIL ${rel} names the feed key or host`);
    scanFails++;
  }
}
if (scanFails) process.exit(1);
console.log("ff-c-legs: source rules hold");
void ROOT;
