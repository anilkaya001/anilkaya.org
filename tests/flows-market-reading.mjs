import { mulberry32 } from "../shared/flows-stats.js";
import { buildMarketDossier, marketIndex } from "../shared/flows-market-dossier.js";
import * as T from "../shared/flows-market-themes.js";
import * as R from "../shared/flows-market-reading.js";
import * as A from "../shared/flows-market-ask.js";
import { sentencesOf } from "../shared/flows-reading.js";
import { WORLDS, marketWorld } from "./lib/market-worlds.mjs";
import { mini } from "./lib/market-mini.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const fails = [];
const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " is not " + JSON.stringify(b));
const codes = (d, M = T) => M.heldThemes(d).map((t) => t.code);

const worlds = Object.entries(WORLDS).map(([name, w]) => { const m = marketWorld(w.spec); return { name, ...w, d: buildMarketDossier(m.input, { session: m.session, generatedAt: "2026-12-18T22:30:00.000Z" }) }; });

function worldBattery(M) {
  const bad = [];
  for (const w of worlds) {
    const held = codes(w.d, M);
    for (const c of w.hold) if (!held.includes(c)) bad.push(w.name + " does not hold " + c);
    for (const c of w.not) if (held.includes(c)) bad.push(w.name + " holds " + c);
    for (const t of M.heldThemes(w.d)) for (const id of t.ids) { const f = marketIndex(w.d).get(id); if (!f || !f.here || f.grade < 2) bad.push(w.name + ": " + t.code + " rests on " + id); }
  }
  return bad;
}
{
  const bad = worldBattery(T);
  ok(!bad.length, "EIGHT MARKETS HOLD THEIR PATTERNS AND NO OTHER: " + bad.join("; "));
  checks += worlds.reduce((n, w) => n + w.hold.length + w.not.length, 0) - 1;
  const half = worlds[7];
  for (const k of half.missing) ok(half.d.packets[k].status === "withheld", "half the packets are missing: " + k);
}

const rise = { "index.day": 0.014, "index.times": 1.2, "index.spyDay": 0.01, "index.spyTimes": 1.1 }, fall = { "index.day": -0.014, "index.times": 1.2, "index.spyDay": -0.01, "index.spyTimes": 1.1 };
const LINES = [
  ["broad-rise", { ...rise, "breadth.up": 0.62, "breadth.down": 0.37 }, [{ "breadth.up": 0.619 }, { "index.times": 0.349 }, { "index.day": -0.01 }, { "breadth.up": null }]],
  ["broad-fall", { ...fall, "breadth.up": 0.37, "breadth.down": 0.62 }, [{ "breadth.down": 0.619 }, { "index.times": 0.349 }, { "index.day": 0.01 }]],
  ["narrow-rise", { ...rise, "breadth.up": 0.48, "breadth.down": 0.51 }, [{ "breadth.up": 0.481 }, { "index.times": 0.349 }, { "index.day": -0.01 }]],
  ["narrow-fall", { ...fall, "breadth.up": 0.52, "breadth.down": 0.47 }, [{ "breadth.up": 0.519 }, { "index.times": 0.349 }, { "index.day": 0.01 }]],
  ["half-rise", { ...rise, "index.times": 0.7, "breadth.up": 0.55, "breadth.down": 0.44 }, [{ "breadth.up": 0.551 }, { "breadth.up": 0.48 }, { "index.times": 0.699 }, { "index.day": -0.01 }, { "breadth.up": null }]],
  ["half-rise", { ...rise, "breadth.up": 0.481, "breadth.down": 0.51 }, [{ "breadth.up": 0.479 }]],
  ["half-fall", { ...fall, "index.times": 0.7, "breadth.up": 0.44, "breadth.down": 0.55 }, [{ "breadth.down": 0.551 }, { "index.times": 0.699 }, { "index.day": 0.01 }, { "breadth.down": null }]],
  ["half-fall", { ...fall, "breadth.up": 0.519, "breadth.down": 0.45 }, [{ "breadth.up": 0.52 }, { "breadth.down": 0.449 }]],
  ["plain-rise", { ...rise, "index.times": 0.7, "breadth.up": 0.551, "breadth.down": 0.44 }, [{ "breadth.up": 0.55 }, { "breadth.up": 0.62 }, { "index.times": 0.699 }, { "index.day": -0.01 }, { "breadth.up": null }]],
  ["plain-fall", { ...fall, "index.times": 0.7, "breadth.up": 0.44, "breadth.down": 0.551 }, [{ "breadth.down": 0.55 }, { "breadth.down": 0.62 }, { "index.times": 0.699 }, { "index.day": 0.01 }]],
  ["rise-unpaid", { ...rise, "tide.net": -4e7, "tide.year": 0.44 }, [{ "tide.net": 4e7 }, { "tide.year": 0.51 }, { "index.times": 0.699 }, { "index.day": -0.01 }, { "tide.year": null }]],
  ["rise-unpaid", { ...rise, "tide.net": 1e7, "tide.year": 0.35 }, [{ "tide.year": 0.351 }]],
  ["fall-bought", { ...fall, "tide.net": 9e7, "tide.year": 0.5 }, [{ "tide.net": -1e6 }, { "tide.year": 0.499 }, { "index.times": 0.699 }, { "index.day": 0.01 }]],
  ["premium-alone", { "index.times": 0.34, "tide.year": 0.85, "tide.net": 4e8 }, [{ "tide.year": 0.849 }, { "index.times": 0.35 }, { "index.spyTimes": 0.7 }]],
  ["premium-alone", { "tide.year": 0.15, "tide.net": -4e8 }, [{ "tide.year": 0.151 }]],
  ["premium-with", { ...rise, "tide.year": 0.85, "tide.net": 4e8 }, [{ "tide.year": 0.849 }, { "index.times": 0.699 }, { "tide.net": -4e8 }]],
  ["premium-with", { ...fall, "tide.year": 0.15, "tide.net": -4e8 }, [{ "tide.year": 0.151 }]],
  ["premium-ran", { "index.day": 0.001, "tide.run": -4e8, "tide.runTimes": 1.2, "tide.range": 0.12 }, [{ "tide.runTimes": 1.19 }, { "tide.range": 0.13 }, { "index.day": -0.014, "index.times": 1 }]],
  ["vol-with-rise", { ...rise, "vol.median": 0.3, "vol.up": 0.6, "vol.down": 0.38 }, [{ "vol.median": 0.29 }, { "vol.up": 0.599 }, { "index.day": -0.01 }, { "index.times": 0.349 }]],
  ["calm-fall", { ...fall, "vol.median": -0.3, "vol.up": 0.38, "vol.down": 0.6 }, [{ "vol.median": -0.29 }, { "vol.down": 0.599 }, { "index.day": 0.01 }]],
  ["vol-alone", { "vol.median": 1, "vol.up": 0.7, "vol.down": 0.28 }, [{ "vol.median": 0.99 }, { "vol.up": 0.699 }, { "index.times": 0.35 }]],
  ["relief", { ...rise, "vol.median": -1, "vol.up": 0.28, "vol.down": 0.7 }, [{ "vol.median": -0.99 }, { "vol.median": 1.2 }, { "vol.down": 0.699 }, { "index.times": 0.699 }]],
  ["stress", { ...fall, "vol.median": 1, "vol.up": 0.7, "vol.down": 0.28 }, [{ "vol.median": 0.99 }, { "vol.up": 0.699 }, { "index.times": 0.699 }]],
  ["pinned", { "dealers.spyGamma": 3e9, "dealers.spyFlip": 500, "dealers.spyGap": 0.5 }, [{ "dealers.spyGap": 0.49 }, { "dealers.spyGamma": -3e9 }, { "index.times": 0.35 }]],
  ["short-gamma", { "index.day": -0.01, "index.times": 0.9, "index.spyTimes": 1, "dealers.spyGamma": -2e9 }, [{ "index.spyTimes": 0.99 }, { "dealers.spyGamma": 2e9 }]],
  ["rotation", { "sectors.bestDay": 0.012, "sectors.worstDay": -0.009, "sectors.spread": 2 }, [{ "sectors.spread": 1.99 }, { "sectors.worstDay": -0.004 }, { "sectors.bestDay": 0.004 }, { "index.times": 0.7 }, { "breadth.up": 0.66 }]],
  ["one-name", { ...rise, "breadth.leadShare": 0.25, refs: { "breadth.leadShare": 0.08 } }, [{ "breadth.leadShare": 0.249 }, { refs: { "breadth.leadShare": 0.09 } }, { "index.times": 0.349 }, { "breadth.leadDay": -0.004 }]],
  ["sector-against", { ...rise, "sectors.turn": "Energy", "sectors.turnDay": 0.01, "sectors.turnNet": -9e7, "sectors.turnShare": 0.2 }, [{ "sectors.turnShare": 0.199 }, { "sectors.turnDay": 0.0099 }, { "sectors.turn": null }]],
  ["quiet", {}, [{ "breadth.up": 0.62 }, { "vol.median": 0.3 }, { "tide.year": 0.81 }, { "index.times": 0.35 }]],
  ["event-ahead", { "calendar.releaseIn": 1, "index.times": 0.69 }, [{ "calendar.releaseIn": 2 }, { "index.times": 0.7 }, { "calendar.release": null }]],
];
function lineBattery(M) {
  const bad = [];
  for (const [code, holds, breaks] of LINES) {
    if (!codes(mini(holds), M).includes(code)) bad.push(code + " does not hold at its line");
    for (const b of breaks) if (codes(mini({ ...holds, ...b }), M).includes(code)) bad.push(code + " still holds with " + JSON.stringify(b));
  }
  return bad;
}
{
  const bad = lineBattery(T);
  ok(!bad.length, "EACH PATTERN'S LINE FROM BOTH SIDES: " + bad.join("; "));
  checks += LINES.reduce((n, l) => n + 1 + l[2].length, 0);
  eq([...new Set(LINES.map((l) => l[0]))].sort(), [...T.THEME_CODES].sort(), "every pattern is held to its lines");
}

const some = { "breadth.up": 0.4, "breadth.down": 0.59 }, up = { ...rise, "breadth.up": 0.7, "breadth.down": 0.29 }, calm = { "vol.median": -1.2, "vol.up": 0.2, "vol.down": 0.75 }, short = { "dealers.spyGamma": -4e9, "dealers.spyFlip": 505, "dealers.spyGap": -1.3 };
const apart = { "sectors.bestDay": 0.012, "sectors.worstDay": -0.009, "sectors.spread": 2.4 }, dear = { "vol.median": 1.2 }, SMALL = "Sectors went separate ways while the index ";
const PHRASES = [
  [apart, "rotation", SMALL + "barely moved."], [{ ...apart, "index.times": 0.349 }, "rotation", SMALL + "barely moved."], [{ ...apart, "index.times": 0.35 }, "rotation", SMALL + "made a small move."], [{ ...apart, "index.times": 0.699, "index.spyTimes": 0.99 }, "rotation", SMALL + "made a small move."], [{ ...apart, "index.times": 0.1, "index.spyTimes": 0.8 }, "rotation", SMALL + "barely moved."],
  [{ ...rise, ...calm, "vol.up": 0.28, "vol.down": 0.7 }, "relief", "The index rose, and options broadly priced less movement."], [{ ...rise, ...calm, "vol.up": 0.1, "vol.down": 0.899 }, "relief", "The index rose, and options broadly priced less movement."], [{ ...rise, ...calm, "vol.up": 0.09, "vol.down": 0.9 }, "relief", "The index rose, and options priced less movement almost everywhere."],
  [{ ...fall, ...dear, "vol.up": 0.7, "vol.down": 0.28 }, "stress", "The index fell, and options broadly priced more movement."], [{ ...fall, ...dear, "vol.up": 0.899, "vol.down": 0.1 }, "stress", "The index fell, and options broadly priced more movement."], [{ ...fall, ...dear, "vol.up": 0.9, "vol.down": 0.09 }, "stress", "The index fell, and options priced more movement almost everywhere."],
];
const phraseBattery = (M) => PHRASES.map(([over, code, want]) => { const d = mini(over), t = M.heldThemes(d).find((x) => x.code === code), said = t ? M.thesisOf(t, M.marketReader(d)) : code + " does not hold"; return said === want ? null : said + " and not " + want; }).filter(Boolean);
{
  const bad = phraseBattery(T);
  ok(!bad.length, "A WORD CLAIMS NO MORE THAN ITS LINE: " + bad.join("; "));
  checks += PHRASES.length;
}
const DUETS = [
  [{ ...up, ...calm }, "The index rose with most stocks, and options broadly priced less movement."],
  [{ ...up, ...calm, "vol.up": 0.08, "vol.down": 0.9 }, "The index rose with most stocks, and options priced less movement almost everywhere."],
  [{ ...fall, ...some, "tide.net": 9e7, "tide.year": 0.8, "vol.median": 1.2, "vol.up": 0.75, "vol.down": 0.2 }, "The index fell while option premium leaned bullish, and options broadly priced more movement."],
  [{ ...fall, "tide.net": 9e7, "tide.year": 0.8, "vol.median": 1.2, "vol.up": 0.75, "vol.down": 0.2 }, "The index fell while only about half of stocks did, and option premium leaned bullish."],
  [{ ...rise, "breadth.up": 0.4, "breadth.down": 0.59, "tide.net": 1e7, "tide.year": 0.3 }, "The index rose while most stocks did not, and option premium hardly followed."],
  [{ ...rise, "breadth.up": 0.7, "breadth.down": 0.29, "tide.net": 1e7, "tide.year": 0.3 }, "The index rose with most stocks, but option premium hardly followed."],
  [{ ...rise, "breadth.up": 0.5, "breadth.down": 0.49, "tide.net": -4e7, "tide.year": 0.3 }, "The index rose while only about half of stocks did, and option premium leaned the other way."],
  [{ ...fall, ...short, "index.spyDay": -0.02, "index.spyTimes": 2.2, "breadth.up": 0.46, "breadth.down": 0.53, "tide.net": -4e7, "tide.year": 0.4 }, "SPY fell further than usual with dealers short gamma, though only about half of stocks fell."],
  [{ "dealers.spyGamma": 3e9, "dealers.spyFlip": 500, "dealers.spyGap": 1, "tide.year": 0.9, "tide.net": 3e8 }, "The index barely moved with dealers long gamma, though option premium leaned bullish."],
  [{ ...fall, ...some, ...short, "index.spyDay": -0.02, "index.spyTimes": 2.2, "tide.net": -4e8, "tide.year": 0.1 }, "SPY fell further than usual with dealers short gamma, and option premium went with the move."],
  [{ ...fall, ...short, "index.spyDay": 0.02, "index.spyTimes": 2.2, "tide.net": -4e8, "tide.year": 0.1 }, null],
  [{ ...up, ...calm, "sectors.turn": "Energy", "sectors.turnDay": 0.03, "sectors.turnNet": -9e7, "sectors.turnShare": 0.5 }, null],
  [{ "index.day": 0.001, "tide.year": 0.05, "tide.net": -4e8, "tide.run": -4e8, "tide.runTimes": 2, "tide.range": 0.02 }, null],
  [{ ...up }, null],
];
function duetBattery(M) {
  return DUETS.map(([over, want]) => { const d = mini(over), g = M.marketReader(d), got = M.duetOf(M.heldThemes(d, g), g); return (got && got.raw) === want ? null : JSON.stringify(got && got.raw) + " is not " + JSON.stringify(want); }).filter(Boolean);
}
{
  const bad = duetBattery(T);
  ok(!bad.length, "TWO PATTERNS OF TWO PACKETS MAKE ONE CLAIM, AND NO OTHER PAIR DOES: " + bad.join("; "));
  checks += DUETS.length - 1;
}

const CLASHES = [
  ["premium-against", "broad-rise", { ...rise, "tide.net": -4e7, "tide.year": 0.5 }, [{ "tide.net": 4e7 }, { "tide.year": 0.51 }, { "index.times": 0.349 }]],
  ["breadth-against", "relief", { ...rise, "breadth.up": 0.48, "breadth.down": 0.51 }, [{ "breadth.up": 0.481 }, { "index.times": 0.349 }]],
  ["breadth-against", "stress", { ...fall, "breadth.up": 0.52, "breadth.down": 0.47 }, [{ "breadth.up": 0.519 }]],
  ["vol-against", "broad-rise", { ...rise, "vol.median": 0.3 }, [{ "vol.median": 0.29 }, { "vol.median": -0.3 }]],
  ["vol-stirs", "pinned", { "vol.median": 0.3, "vol.up": 0.6 }, [{ "vol.median": 0.29 }, { "vol.up": 0.599 }, { "index.times": 0.35 }]],
  ["five-names", "broad-fall", { ...fall, "breadth.leadDay": -0.01, "breadth.five": 0.4, refs: { "breadth.five": 0.25 } }, [{ "breadth.five": 0.399 }, { "breadth.leadDay": 0.01 }]],
  ["five-names", "relief", { ...rise, "breadth.five": 0.4, refs: { "breadth.five": 0.25 } }, [{ "breadth.five": 0.399 }, { refs: { "breadth.five": 0.26 } }, { "breadth.leadDay": -0.004 }]],
  ["sector-turn", "broad-rise", { ...rise, "sectors.turn": "Energy", "sectors.turnDay": 0.005, "sectors.turnNet": -3e7, "sectors.turnShare": 0.12 }, [{ "sectors.turnShare": 0.119 }, { "sectors.turnDay": 0.0049 }]],
  ["side-held", "broad-fall", { ...fall, "index.times": 0.7, "sectors.bestDay": 0.005 }, [{ "sectors.bestDay": 0.0049 }, { "sectors.bestDay": -0.006 }, { "index.times": 0.699 }]],
  ["side-held", "broad-rise", { ...rise, "sectors.worstDay": -0.005 }, [{ "sectors.worstDay": -0.0049 }, { "sectors.worstDay": 0.006 }, { "index.day": -0.01, "sectors.bestDay": 0.004 }]],
  ["small-apart", "vol-with-rise", { ...rise, "index.sizeGap": -1.2, "index.sizeTimes": 1 }, [{ "index.sizeTimes": 0.99 }, { "index.sizeGap": 1.2 }]],
  ["premium-leans", "rotation", { "tide.net": -3e8, "tide.year": 0.25 }, [{ "tide.year": 0.251 }, { "tide.net": 3e8 }]],
  ["premium-leans", "pinned", { "tide.net": 3e8, "tide.year": 0.75 }, [{ "tide.year": 0.749 }, { "tide.net": -3e8 }]],
  ["premium-whole", "sector-against", { ...rise, "tide.net": 9e7, "tide.year": 0.5 }, [{ "tide.year": 0.499 }, { "tide.net": -9e7 }, { "index.times": 0.349 }]],
  ["fund-against", "broad-rise", { ...rise, "funds.spySum": -2e10, "funds.spyPlace": -2 }, [{ "funds.spyPlace": -1.99 }, { "funds.spySum": 2e10 }, { "index.times": 0.349 }, { grades: { "funds.spyPlace": 1 } }, { grades: { "funds.spySum": 1 } }, { "funds.spySum": 2e10, "funds.spyPlace": 2 }]],
  ["fund-against", "broad-fall", { ...fall, "funds.qqqSum": 6e9, "funds.qqqPlace": 2 }, [{ "funds.qqqPlace": 1.99 }, { "funds.qqqSum": -6e9 }, { "funds.spySum": -2e10, "funds.spyPlace": -3 }]],
  ["month-louder", "relief", { "vol.premium": -5 }, [{ "vol.premium": -4.9 }]],
  ["tide-turned", "broad-rise", { ...rise, "tide.range": 0.12, "tide.runTimes": 0.6 }, [{ "tide.range": 0.13 }, { "tide.runTimes": 0.59 }]],
  ["gamma-loud", "rotation", { "dealers.spyGamma": -2e9 }, [{ "dealers.spyGamma": 2e9 }, { "index.times": 0.35 }]],
];
const ELSEWHERE = [["fund-against", { ...rise, "funds.spySum": -2e10, "funds.spyPlace": -3 }, ["pinned", "quiet", "event-ahead"]], ["month-louder", { "vol.premium": -15 }, ["rotation", "sector-against", "broad-rise", "stress"]], ["premium-leans", { "tide.net": -3e8, "tide.year": 0.1 }, ["quiet", "premium-alone", "broad-rise"]], ["five-names", { ...rise, "breadth.five": 0.6 }, ["narrow-rise", "one-name", "half-rise", "half-fall"]], ["side-held", { ...rise, "sectors.worstDay": -0.02 }, ["rotation", "sector-against", "half-rise", "narrow-rise", "one-name"]], ["side-held", { ...fall, "sectors.bestDay": 0.02 }, ["half-fall", "narrow-fall"]], ["breadth-against", { ...rise, "breadth.up": 0.46, "breadth.down": 0.53 }, ["half-rise", "narrow-rise"]], ["premium-whole", { ...rise, "tide.net": 9e7, "tide.year": 0.9 }, ["broad-rise", "premium-with", "relief"]], ["vol-against", { ...rise, "vol.median": 0.9 }, ["vol-with-rise"]]];
function clashBattery(M) {
  const bad = [], against = (over, code) => M.heldTensions(mini(over), code).map((t) => t.code);
  for (const [code, theme, holds, breaks] of CLASHES) {
    if (!against(holds, theme).includes(code)) bad.push(code + " does not hold at its line under " + theme);
    for (const b of breaks) if (against({ ...holds, ...b }, theme).includes(code)) bad.push(code + " still holds with " + JSON.stringify(b));
  }
  for (const [code, over, themes] of ELSEWHERE) for (const theme of themes) if (against(over, theme).includes(code)) bad.push(code + " is said to disagree with " + theme);
  return bad;
}
{
  const bad = clashBattery(T);
  ok(!bad.length, "EACH DISAGREEMENT'S LINE FROM BOTH SIDES, AND ONLY WHERE IT DISAGREES: " + bad.join("; "));
  checks += CLASHES.reduce((n, l) => n + 1 + l[3].length, 0) + ELSEWHERE.reduce((n, l) => n + l[2].length, 0);
  eq([...new Set(CLASHES.map((l) => l[0]))].sort(), T.TENSIONS.map((t) => t.code).sort(), "every disagreement is held to its lines");
}

const OPPOSED = [["plain-rise", "broad-rise"], ["plain-rise", "half-rise"], ["plain-rise", "narrow-rise"], ["plain-fall", "broad-fall"], ["plain-fall", "half-fall"], ["plain-fall", "narrow-fall"], ["plain-rise", "quiet"], ["plain-fall", "rotation"], ["half-rise", "broad-rise"], ["half-rise", "narrow-rise"], ["half-rise", "half-fall"], ["half-fall", "broad-fall"], ["half-fall", "narrow-fall"], ["half-rise", "quiet"], ["half-fall", "pinned"], ["broad-rise", "broad-fall"], ["broad-rise", "narrow-rise"], ["broad-fall", "narrow-fall"], ["narrow-rise", "narrow-fall"], ["rise-unpaid", "fall-bought"], ["rise-unpaid", "premium-with"], ["fall-bought", "premium-with"], ["premium-alone", "premium-with"], ["premium-alone", "rise-unpaid"], ["vol-with-rise", "relief"], ["vol-with-rise", "calm-fall"], ["calm-fall", "stress"], ["relief", "stress"], ["vol-alone", "relief"], ["vol-alone", "stress"], ["pinned", "short-gamma"], ["quiet", "vol-alone"], ["quiet", "premium-alone"], ["quiet", "broad-rise"], ["quiet", "broad-fall"], ["quiet", "stress"], ["quiet", "relief"], ["pinned", "broad-rise"], ["pinned", "stress"], ["event-ahead", "premium-with"], ["rotation", "stress"]];
const RANKS = [
  [{ ...fall, ...short, "index.spyDay": -0.004, "index.spyTimes": 0.4, "vol.median": 1.2, "vol.up": 0.75, "vol.down": 0.2, "sectors.turn": "Energy", "sectors.turnDay": 0.019, "sectors.turnNet": -9e7, "sectors.turnShare": 0.55 }, ["stress", "sector-against"]],
  [{ ...rise, "vol.median": -1.2, "vol.up": 0.2, "vol.down": 0.75, "sectors.best": "Energy", "sectors.turn": "Energy", "sectors.turnDay": 0.031, "sectors.turnNet": -9e7, "sectors.turnShare": 0.45 }, ["sector-against", "relief"]],
];
const LED = [[{ ...fall, "sectors.worst": "Energy", "sectors.turn": "Energy", "sectors.turnDay": -0.02, "sectors.turnNet": 9e7, "sectors.turnShare": 0.3 }, "{{sectors.turn}} led the fall, and its option premium leaned the other way."], [{ "index.day": -0.0004, "index.times": 0.04, "sectors.worst": "Energy", "sectors.turn": "Energy", "sectors.turnDay": -0.02, "sectors.turnNet": 9e7, "sectors.turnShare": 0.3 }, "{{sectors.turn}} stocks fell, and their option premium leaned the other way."]];
function rankBattery(M) {
  const bad = [];
  for (const [over, want] of RANKS) { const got = codes(mini(over), M).filter((c) => want.includes(c)); if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(got.join(" before ") + ", not " + want.join(" before ")); }
  for (const [over, want] of LED) { const d = mini(over), g = M.marketReader(d), t = M.heldThemes(d, g).find((x) => x.code === "sector-against"), got = t ? M.thesisOf(t, g) : null; if (got !== want) bad.push(JSON.stringify(got) + " is not " + JSON.stringify(want)); }
  return bad;
}
{
  const bad = rankBattery(T);
  ok(!bad.length, "A SECTOR THAT DID NOT LEAD THE DAY STANDS BEHIND THE DAY, and nothing leads a day that did not move: " + bad.join("; "));
  checks += RANKS.length + LED.length - 1;
}

const pick = (rand, xs) => xs[Math.floor(rand() * xs.length)];
function fundsOf(rand) {
  const own = {};
  for (const k of ["spy", "qqq", "iwm"]) if (rand() < 0.8) { const z = (rand() - 0.5) * 7; Object.assign(own, { ["funds." + k + "Sum"]: Math.round((rand() < 0.85 ? Math.sign(z) : -Math.sign(z)) * rand() * 3e10), ["funds." + k + "Place"]: z }); }
  return own;
}
function randomMini(rand) {
  const day = (rand() - 0.5) * 0.05, up = 0.1 + rand() * 0.8, iv = (rand() - 0.5) * 5, ivUp = iv > 0 ? 0.5 + rand() * 0.48 : 0.5 - rand() * 0.48, year = rand(), net = Math.round((year - 0.45) * 6e8), hi = rand() * 0.04, lo = -rand() * 0.03, gamma = (rand() - 0.5) * 8e9, gap = (rand() - 0.5) * 6, turn = (rand() - 0.5) * 0.05, spy = day * (0.4 + rand() * 0.8);
  const best = pick(rand, ["Energy", "Technology"]), worst = pick(rand, ["Utilities", "Healthcare"]), range = rand(), run = (range < 0.5 ? -1 : 1) * rand() * 7e8, list = (rand() < 0.7 ? 1 : -1) * day, mean = (rand() < 0.8 ? 1 : -1) * day;
  return mini({
    "index.day": day, "index.times": Math.abs(day) / 0.011, "index.spyDay": spy, "index.spyTimes": Math.abs(spy) / 0.009, "index.since": rand() < 0.2 ? "its largest " + (day > 0 ? "rise" : "fall") + " since Nov 12" : null, "index.sizeGap": (rand() - 0.5) * 4, "index.sizeTimes": rand() * 3,
    "breadth.up": up, "breadth.down": 1 - up, "breadth.equal": mean * 0.7, "breadth.cap": list * 1.1, "breadth.five": 0.2 + rand() * 0.7, "breadth.leadShare": rand() * 0.6, "breadth.leadDay": list * 3,
    "tide.net": net, "tide.year": year, "tide.since": rand() < 0.15 ? (year < 0.5 ? "its lowest since Nov 12" : "its highest since Nov 12") : null, "tide.agree": 0.5 + rand() * 0.4, "tide.range": range, "tide.run": run, "tide.runTimes": Math.abs(run) / 2.6e8, "tide.low": net - range * 3e8 - 1e6, "tide.high": net + (1 - range) * 3e8 + 1e6,
    ...fundsOf(rand), "vol.median": iv, "vol.up": ivUp, "vol.down": 1 - ivUp, "vol.premium": (rand() - 0.6) * 20, "vol.slope": (rand() - 0.2) * 4,
    ...(rand() < 0.7 ? { "dealers.spyGamma": gamma, "dealers.spyFlip": 480 + rand() * 40, "dealers.spyGap": gap } : {}), ...(rand() < 0.7 ? { "dealers.expiry": "Friday, Jan 15", "dealers.roll": rand() * 0.4 } : {}),
    "sectors.best": best, "sectors.bestDay": hi, "sectors.worst": worst, "sectors.worstDay": lo, "sectors.spread": 100 * (hi - lo), ...(rand() < 0.6 ? { "sectors.turn": pick(rand, [best, worst, "Industrials"]), "sectors.turnDay": turn, "sectors.turnNet": -Math.sign(turn) * rand() * 3e8, "sectors.turnShare": rand() * 0.6 } : {}),
    ...(rand() < 0.6 ? { "groups.lead": "SYA101, SYB202 and SYC303", "groups.leadDay": (rand() - 0.5) * 0.2, "groups.leadTimes": rand() * 3 } : {}), ...(rand() < 0.5 ? { "flagged.five": rand(), "flagged.lead": "SYA101" } : {}),
    ...(rand() < 0.2 ? { "calendar.release": null, "calendar.releaseAt": null, "calendar.releaseIn": null } : { "calendar.releaseIn": 1 + Math.floor(rand() * 5) }), ...(rand() < 0.6 ? { "calendar.report": "SYD404", "calendar.reportAt": "Tuesday, before the open", "calendar.reportMove": rand() * 0.15 } : {}),
  }, { slot: pick(rand, ["night", "close", "mid"]), label: pick(rand, ["Nasdaq 100", "QQQ"]) });
}

const SWEEP = 2500;
{
  const rand = mulberry32(7), seen = new Map(), against = new Set();
  for (let i = 0; i < SWEEP; i++) {
    const d = randomMini(rand), held = codes(d);
    held.forEach((c) => seen.set(c, (seen.get(c) || 0) + 1));
    for (const [a, b] of OPPOSED) if (held.includes(a) && held.includes(b)) against.add(a + " with " + b);
    if (d.slot === "mid") for (const c of ["quiet", "pinned", "rotation", "premium-alone", "vol-alone", "event-ahead", "one-name", "premium-ran"]) if (held.includes(c)) against.add(c + " at mid-session");
  }
  eq([...against], [], "OPPOSITE PATTERNS NEVER HOLD TOGETHER, and none that needs a finished session holds at eight in the evening");
  ok(T.THEME_CODES.filter((c) => !seen.has(c)).length <= 1, "the sweep reaches the patterns: " + T.THEME_CODES.filter((c) => !seen.has(c)).join(", "));
  checks += OPPOSED.length;
}

const PIECES = "The day's pieces do not add up to a single story.", NOTHING = " made a small move, and nothing else stood out.";
const BARE = [
  [{ "tide.year": 0.95 }, {}, PIECES], [{ "groups.lead": "SYA101", "groups.leadDay": 0.2, "groups.leadTimes": 2 }, {}, PIECES], [{ "sectors.spread": 2, "sectors.bestDay": 0.004 }, {}, PIECES], [{ "index.spyTimes": 1.01 }, {}, PIECES],
  [{ "funds.spySum": -2e10, "funds.spyPlace": -1.6 }, {}, PIECES], [{ "breadth.up": 0.63, "breadth.down": 0.36, "index.times": 0.34 }, {}, PIECES], [{ "breadth.up": 0.36, "breadth.down": 0.63, "index.day": -0.006, "index.times": 0.34 }, {}, PIECES], [{ "vol.median": -1, "vol.up": 0.4, "vol.down": 0.55 }, {}, PIECES], [{ "tide.year": 0.76 }, {}, PIECES], [{ "tide.year": 0.24, "tide.net": -9e7 }, {}, PIECES],
  [{ "tide.year": 0.74, "sectors.spread": 1.9, "breadth.up": 0.61, "breadth.down": 0.38, "index.times": 0.34, "vol.median": 0.29, "funds.spySum": -2e10, "funds.spyPlace": -1.4 }, {}, "The index" + NOTHING], [{}, { slot: "close", label: "QQQ" }, "QQQ" + NOTHING], [{}, { slot: "mid" }, "So far the pieces do not add up to a single story."],
];
const bareOf = (M) => BARE.map(([over, opt]) => { try { return M.marketFallback(mini({ "index.day": 0.006, "index.times": 0.55, "index.spyTimes": 0.6, "breadth.up": 0.55, "breadth.down": 0.44, "vol.median": 0.1, ...over }, opt)).thesis.text; } catch (e) { return "threw " + e.message; } });
const bodyOf = (text) => text.replace(/[+\u2212-]/g, "");
function sayBattery(MR, sweeps = SWEEP) {
  const bad = [], rand = mulberry32(99), need = (c, m) => { if (!c && bad.length < 12) bad.push(m); };
  for (let i = 0; i < sweeps + worlds.length; i++) {
    const d = i < worlds.length ? worlds[i].d : randomMini(rand), index = marketIndex(d), g = T.marketReader(d);
    let r = null, parts = null;
    try { r = MR.marketFallback(d); parts = MR.codeParts(d); } catch (e) { need(false, "throws: " + e.message); continue; }
    const items = [r.thesis, ...r.points, r.tension, ...r.watch].filter(Boolean), at = " in " + JSON.stringify(R.readingText(r)).slice(0, 220);
    need(r.by === "code" && r.points.length === 3 && r.watch.length <= 2, "three points and at most two to watch" + at);
    need(Boolean(r.thesis.also) || A.wordsOf(r.thesis.text) <= 14, "a thesis of one pattern is fourteen words or fewer: " + r.thesis.text);
    need(A.wordsOf(r.thesis.text) <= R.MARKET_READING.thesisWords, "a thesis of two patterns is eighteen words or fewer: " + r.thesis.text);
    for (const x of items) {
      need(!/\{\{|\}\}|undefined|null|NaN|\u2014/.test(x.text), "a hole in " + x.text);
      need(sentencesOf(x.text).length <= 2 && sentencesOf(x.text).every((s) => A.wordsOf(s) <= (x === r.thesis ? R.MARKET_READING.thesisWords : R.MARKET_READING.sentenceWords) && /^[A-Z0-9+\u2212$<]/.test(s) && /[.]$/.test(s)), "short whole sentences: " + x.text);
      for (const [a, b, id] of x.marks) { const f = index.get(id), said = x.text.slice(a, b); need(f && x.cites.includes(id) && (said.toLowerCase() === f.display.toLowerCase() || bodyOf(f.display).startsWith(bodyOf(said)) && said.length > 0), "a mark that is not its figure: " + id + " " + said + " / " + (f && f.display)); }
      for (const id of x.cites) need(r.facts[id] && r.facts[id].display === index.get(id).display, "a cited figure is stored with the reading: " + id);
      if (x.pic) need(Object.keys(r.art).length > 0, "a picture without its series: " + x.pic);
      if (d.slot === "mid") for (const s of sentencesOf(x.text)) if (/\b(?:closed|finished|ended|the close)\b/.test(s)) { const from = x.text.indexOf(s), own = x.marks.filter((m) => m[0] >= from && m[1] <= from + s.length); need(own.length > 0 && own.every((m) => /^dealers\./.test(m[2])), "a session that still runs has not closed: " + s); }
    }
    const figures = [...r.points, r.tension, ...r.watch].filter(Boolean).flatMap((x) => [...new Set(x.marks.map((m) => m[2]))]).filter((id) => typeof index.get(id).v === "number");
    need(new Set(figures).size === figures.length, "a figure is said once: " + figures.filter((id, k) => figures.indexOf(id) !== k).join(" ") + at);
    const shownAs = [...r.points, r.tension].filter(Boolean).flatMap((x) => [...new Set(x.marks.map((m) => m[2]).filter((id) => /^(?:tide\.(?:net|low|high)|sectors\.(?:best|worst|turn)Day)$/.test(id)).map((id) => id.split(".")[0] + " " + index.get(id).display))]), spareKinds = d.order.filter((k) => !["funds", "calendar", "rates", "index"].includes(k) && d.packets[k].facts.length).length;
    need(new Set(shownAs).size === shownAs.length || spareKinds < 6, "A FIGURE IS PRINTED ONCE, under whichever name: " + shownAs.filter((s, k) => shownAs.indexOf(s) !== k).join(", ") + at);
    const list = g.v("breadth.leadDay"), prose = R.readingText(r).join(" "), sided = [...prose.matchAll(/\bgross (gain|loss)\b|\bThe (rise|fall) leaned on\b/g)].map((m) => ((m[1] || m[2]) === "gain" || m[2] === "rise" ? 1 : -1));
    need(sided.every((s) => s === Math.sign(list)) && !/market's (?:gain|loss)/.test(prose), "A GAIN IS A GAIN OF THE LIST ITSELF, not of the index" + at);
    need(d.slot === "night" ? !/live name/.test(prose) : !/\b(?:of|most) stocks\b|\baverage stock\b/.test(prose), "a live reading speaks of the names it read, a night's of stocks" + at);
    need(!/\bmedian implied volatility\b/i.test(prose), "the median of the changes is not a change of the median" + at);
    need(!/ small majority /.test(r.thesis.text) || (Math.max(g.v("breadth.up"), g.v("breadth.down")) > 0.55 && Math.max(g.v("breadth.up"), g.v("breadth.down")) < 0.62), "A SMALL MAJORITY IS ONE" + at);
    need(!/nothing else stood out/.test(r.thesis.text) || (d.slot !== "mid" && g.v("index.times") < 0.7 && (g.v("index.spyTimes") ?? 0) < 1 && Math.abs(g.v("tide.year") - 0.5) < 0.25 && Math.abs(g.v("vol.median")) < 1 && (g.v("sectors.spread") ?? 0) < 2 && Math.max(g.v("breadth.up"), g.v("breadth.down")) < 0.62 && ["spy", "qqq", "iwm"].every((k) => Math.abs(g.v("funds." + k + "Place") ?? 0) < 1.5 || Math.sign(g.v("funds." + k + "Place")) !== Math.sign(g.v("funds." + k + "Sum") ?? 0))), "nothing else stood out, and something did" + at);
    const went = g.v("breadth." + (g.v("index.day") > 0 ? "up" : "down")), moves = Math.max(g.v("vol.up") ?? 0, g.v("vol.down") ?? 0);
    need(!/stood still/.test(prose) && (!/index barely moved|QQQ barely moved/.test(prose) || g.v("index.times") < 0.35), "BARELY MOVED IS UNDER A THIRD OF A USUAL DAY: " + g.v("index.times") + at);
    need((!/almost everywhere/.test(prose) || moves >= 0.9) && (!/broadly priced/.test(prose) || (moves >= 0.7 && moves < 0.9)), "ALMOST EVERYWHERE IS NINE STOCKS IN TEN: " + moves + at);
    need(!/\babout half\b/.test(r.thesis.text) || (went >= 0.45 && went <= 0.55), "ABOUT HALF IS WITHIN FIVE POINTS OF HALF: " + went + at);
    const from = r.points.find((p) => /\bIt had stood at\b/.test(p.text)), stood = from && g.v(/tide\.high/.test(from.cites.join(" ")) ? "tide.high" : "tide.low");
    need(!from || Math.abs(stood) >= 0.1 * Math.abs(g.v("tide.net")), "a running sum starts at nothing, and that is no news: " + stood + at);
    for (const p of r.points) need(A.wordsOf(p.text) > 6 || g.v("breadth.equal") === null, "a thin point: " + p.text);
    if (r.thesis.also) { const t = T.heldThemes(d).find((x) => x.code === r.thesis.also), own = t.kinds.filter((k) => k !== "index"); need(r.points.slice(0, 2).some((p) => p.cites.some((id) => own.includes(id.split(".")[0]))) && t.ids.every((id) => r.thesis.cites.includes(id)), "a claim of two patterns proves both" + at); }
    if (r.thesis.theme) { const t = T.heldThemes(d)[0]; need(r.thesis.theme === t.code && t.ids.every((id) => r.thesis.cites.includes(id)), "the thesis is the strongest pattern and cites what holds it"); need(new Set(t.ids.map((id) => id.split(".")[0])).size >= 2, t.code + " rests on one packet"); need(r.points[0].cites.some((id) => t.ids.includes(id)), "the first point carries the thesis's own figures" + at); }
    else { need(T.heldThemes(d).length === 0 && r.tension === null, "with nothing held the site says so"); need(!(g.v("index.day") && (g.v("index.times") !== null || g.said("index.since"))) || r.points[0].cites[0].startsWith("index."), "with no story the market's own day comes first" + at); }
    const shown = new Set(index.keys());
    for (const [where, x] of [["thesis", parts.thesis], ...parts.points.map((p) => ["point", p]), ...(parts.tension ? [["tension", parts.tension]] : []), ...parts.watch.map((p) => ["watch", p])]) { const v = A.vetText(x.raw, where, { index, shown, g, cites: x.cites || [] }); need(v.ok, "THE SITE'S OWN WORDS FAIL ITS VET (" + v.why + ": " + v.detail + "): " + x.raw); }
    need(JSON.stringify(r).length <= R.MARKET_READING.capBytes, "a reading fits its row: " + JSON.stringify(r).length);
  }
  return bad;
}
{
  const bad = sayBattery(R);
  ok(!bad.length, "THE SITE'S OWN READING over " + (SWEEP + 8) + " markets: " + bad.join("; "));
  checks += SWEEP;
}

{
  const d = worlds[2].d, r = R.marketFallback(d);
  ok(r.older === null && r.note !== null && /feed's convention/.test(r.note) === r.points.some((p) => p.cites.some((id) => id.startsWith("dealers."))), "the dealer convention is said once, when a dealer figure is used");
  const live = mini({ ...rise, "breadth.up": 0.7, "breadth.down": 0.3, "dealers.spyGamma": 3e9, "dealers.spyFlip": 500, "dealers.spyGap": 0.8, "calendar.release": null, "calendar.releaseAt": null, "calendar.releaseIn": null, "groups.lead": "SYA101, SYB202 and SYC303", "groups.leadDay": 0.09, "groups.leadTimes": 3 }, { slot: "close", label: "QQQ", older: ["dealers", "groups", "rates"] });
  const s = R.marketFallback(live);
  eq([s.older && s.older.said, s.watch.map((w) => w.text)], ["dealer gamma from Thursday's close", ["SPY stands 0.8 usual days above $500.00, where its dealer gamma changes sign."]], "a figure of an earlier session is named with its day, and a packet nobody cites is not");
  ok(/^The rise was broad: most live names went up with QQQ\.$/.test(s.thesis.text), "a live reading names the fund, not the index, and the names it read: " + s.thesis.text);
  const paid = (sum, z) => R.fillRaw(T.fundSaid({ k: "qqq", sum, z }), marketIndex(mini({ "funds.qqqSum": sum, "funds.qqqPlace": z }))).text;
  eq([paid(-6.4e9, -2.3), paid(5.1e9, 2.1)], ["QQQ lost $6.40B to redemptions in four weeks, 2.3 sd under its year.", "QQQ added $5.10B of new shares in four weeks, 2.1 sd over its year."], "fund money is said with its direction and its place");
  const apart = mini({ ...fall, "breadth.up": 0.24, "breadth.down": 0.75, "funds.spySum": 1.9e10, "funds.spyPlace": 2.4, "dealers.spyGamma": -3e9, "dealers.spyFlip": 505, "dealers.spyGap": -0.6 }, { older: ["dealers"] });
  apart.packets.funds.session = "2026-12-16";
  const told = R.marketFallback(apart);
  eq([told.tension && told.tension.text, /fund money from Wednesday/.test(told.older && told.older.said)], ["SPY added $19.0B of new shares in four weeks, 2.4 sd over its year.", true], "fund money against the day is the objection, and it is dated: " + JSON.stringify(told.older));
  const none = R.marketFallback(mini({ "index.day": 0.006, "index.times": 0.55, "index.spyTimes": 0.6, "breadth.up": 0.55, "breadth.down": 0.44, "vol.median": 0.1 }));
  eq([none.thesis.text, none.thesis.theme, none.tension], ["The index made a small move, and nothing else stood out.", null, null], "NO PATTERN, NO CLAIM");
  eq(bareOf(R), BARE.map((b) => b[2]), "A SMALL DAY IS CALLED SMALL ONLY WHEN NOTHING ELSE STOOD OUT");
  const large = (over) => { const r = R.marketFallback(mini({ ...rise, "breadth.up": 0.58, "breadth.down": 0.41, "breadth.equal": 0.003, ...over })); return [r.thesis.text, r.points[0].text]; };
  eq([large({}), large({ "index.since": "its largest rise since Oct 12" }), large({ "index.day": -0.02, "breadth.up": 0.4, "breadth.down": 0.59, "breadth.equal": -0.002, "tide.net": -4e7, "tide.year": 0.45, "index.since": "its largest fall since Nov 12" })],
    [["The index rose with a small majority of stocks.", "The Nasdaq 100 rose 1.4%, and 58% of stocks rose with it. The average stock gained 0.3%."], ["The index made its largest rise since Oct 12, and most stocks rose.", "The Nasdaq 100 rose 1.4%, and 58% of stocks rose with it. The average stock gained 0.3%."], ["The index made its largest fall since Nov 12, and most stocks fell.", "The Nasdaq 100 fell 2.0%, and 59% of stocks fell with it. The average stock lost 0.2%."]], "a day no other pattern holds is still told by its size and its stocks");
  eq(R.marketFallback(mini({ ...rise, "index.times": 0.6, "index.spyDay": -0.0003, "index.spyTimes": 0.4, "breadth.up": 0.58, "breadth.down": 0.41 })).points[0].text, "The Nasdaq 100 rose 1.4%, 0.6x its usual day.", "a fund that did not move is no contrast");
  eq(R.marketFallback({ v: 9 }), null, "a dossier of another version is not read");
  const claim = (over) => { const r = R.marketFallback(mini(over)); return [r.thesis.also || null, r.points[0].text, r.points[1].text]; };
  eq(claim({ ...up, ...calm }), ["broad-rise", "The Nasdaq 100 rose 1.4%, and implied volatility fell at 75% of stocks. The median change was \u22121.2 points.", "70% of stocks rose, and the average stock gained 0.1%."], "two patterns that hold are one claim, and each has its proof");
  eq(claim({ ...fall, ...some, "tide.net": 9e7, "tide.year": 0.8, "vol.median": 1.2, "vol.up": 0.75, "vol.down": 0.2 })[2], "Implied volatility rose at 75% of stocks, a median change of +1.2 points.", "the second pattern's proof follows the first's");
  const told2 = (over, opt) => { const r = R.marketFallback(mini(over, opt)); return [...r.points.map((p) => p.text), r.tension && r.tension.text]; };
  const turned = { "index.day": -0.002, "index.times": 0.15, "index.spyDay": 0.004, "index.spyTimes": 0.5, "breadth.up": 0.56, "breadth.down": 0.43, "sectors.best": "Energy", "sectors.bestDay": 0.014, "sectors.worst": "Utilities", "sectors.worstDay": -0.011, "sectors.spread": 2.5, "sectors.turn": "Energy", "sectors.turnDay": 0.014, "sectors.turnNet": -5.2e7, "sectors.turnShare": 0.18, "vol.median": -0.4, "vol.up": 0.35, "vol.down": 0.62, "vol.spy": 0.16, "vol.past": 0.26, "vol.premium": -10, "tide.net": -1.8e8, "tide.year": 0.19 };
  eq(told2(turned, { slot: "close", label: "QQQ" }), ["Energy led at +1.4% and Utilities trailed at \u22121.1%. The leader's net option premium closed at \u2212$52.0M, 18% of all sectors' net.", "QQQ fell 0.2% while SPY rose 0.4%.", "Implied volatility fell at 62% of live names, a median change of \u22120.4 points. SPY's options price 16.0% volatility after a month that realised 26.0%.", "Net option premium still leaned bearish at \u2212$180M, the 19th percentile of its year."], "A ROTATION SAYS WHICH SIDE'S PREMIUM LEANED AWAY, and a month louder than its options is said");
  const split = { ...rise, "breadth.up": 0.46, "breadth.down": 0.53, "breadth.five": 0.5, "breadth.cap": -0.002, "breadth.leadDay": -0.03, "breadth.leadShare": 0.3 };
  eq([told2(split)[0], told2({ ...split, "breadth.cap": 0.002, "breadth.leadDay": 0.03, "breadth.leadShare": 0.1 })[0]], ["The Nasdaq 100 rose 1.4%, though only 46% of stocks rose.", "The Nasdaq 100 rose 1.4%, though only 46% of stocks rose. Five names made 50% of the gross gain on 22% of the value."], "five names are proof only when the list went the index's way");
  const breadthOf = (up, equal, day = 0.006) => told2({ "index.day": day, "index.times": 0.55, "index.spyTimes": 0.6, "vol.median": 0.1, "breadth.up": up, "breadth.down": 0.99 - up, "breadth.equal": equal }).find((t) => /of stocks/.test(t));
  eq([breadthOf(0.58, 0.003), breadthOf(0.58, -0.002), breadthOf(0.58, 0.0004), breadthOf(0.58, null), breadthOf(0.52, null), breadthOf(0.42, 0.002, -0.006)], ["58% of stocks rose, and the average stock gained 0.3%.", "58% of stocks rose, though the average stock lost 0.2%.", "58% of stocks rose, and the average stock hardly moved.", "58% of stocks rose.", "52% of stocks rose, close to even.", "57% of stocks fell, though the average stock gained 0.2%."], "THE AVERAGE STOCK SPEAKS FOR ITSELF, with most or against them");
  eq(told2({ "breadth.up": 0.5, "breadth.down": 0.49, "breadth.cap": -0.001, "breadth.leadDay": -0.02, "breadth.leadShare": 0.22, "index.day": 0.015, "index.times": 0.6 }).find((t) => /alone/.test(t)), "50% of stocks rose, and SYA101 alone made 22% of the gross loss.", "ONE NAME'S SHARE IS OF THE SIDE IT MOVED, whatever the index did");
  const same = told2({ ...rise, "breadth.up": 0.7, "breadth.down": 0.29, "tide.net": 9e7, "tide.year": 0.74, "tide.range": 1, "tide.high": 9e7, "tide.highAt": "00:00 TRT", "tide.low": -2.2e7, "tide.run": 1.1e8, "tide.runTimes": 0.7, "index.day": -0.012, "breadth.leadDay": -0.02 });
  eq(same.filter((t) => t && t.includes("$90.0M")).length, 1, "a close at the session's high is told once: " + JSON.stringify(same));
  const hedged = (over) => { const r = R.marketFallback(mini({ "dealers.spyGamma": -4e9, "dealers.spyFlip": 505, "dealers.spyGap": -1.3, "tide.net": -4e7, "tide.year": 0.4, ...some, ...over })); return [r.thesis.text, r.points[0].text]; };
  eq(hedged({ ...fall, "index.times": 1.1, "index.spyDay": -0.018, "index.spyTimes": 2 }), ["SPY fell further than usual while dealers were short gamma, which adds to moves.", "SPY fell 1.8%, 2.0x its usual day. Each percent it moves brings $4.00B of hedging with it."], "a move is said with its direction and its size");
  ok(R.storedMarket(JSON.parse(JSON.stringify(r))) !== null && R.storedMarket({ ...r, v: 0 }) === null && R.storedMarket("x") === null, "a stored reading of this version is served, and no other");
  const f = R.fillRaw("The index fell {{index.day}}.", marketIndex(mini(rise)));
  eq([f.ok, f.why], [false, "sign"], "a direction the figure does not have does not fill");
  eq(R.fillRaw("It is {{index.nope}}.", marketIndex(mini(rise))).why, "slot", "nor a slot nobody knows");
  const speck = marketIndex(mini({ "breadth.equal": -0.0002 }));
  eq([R.fillRaw("The average stock fell {{breadth.equal}}.", speck).text, R.fillRaw("The average stock stood at {{breadth.equal}}.", speck).text, R.fillRaw("The average stock rose {{breadth.equal}}.", speck).ok], ["The average stock fell <0.1%.", "The average stock stood at \u2212<0.1%.", false], "a speck gives its sign to the word like any figure");
}

const story = mini({ ...rise, "breadth.up": 0.74, "breadth.down": 0.24, "tide.net": 1.2e8, "tide.year": 0.6, "vol.median": -1.4, "vol.up": 0.2, "vol.down": 0.76, "dealers.spyGamma": 3e9, "dealers.spyFlip": 495.5, "dealers.spyGap": 1.4, "breadth.five": 0.5, "sectors.turn": "Energy", "sectors.turnNet": -9e7, "sectors.turnDay": 0.012, "sectors.turnShare": 0.15, "flagged.five": 0.4, "flagged.lead": "SYA101", grades: { "flagged.five": 1, "flagged.lead": 1 }, "sectors.best": "Technology", "sectors.bestDay": 0.021, "sectors.worst": "Utilities", "sectors.worstDay": -0.004, "calendar.report": "SYD404", "calendar.reportAt": "Tuesday, before the open", "calendar.reportMove": 0.06 });
const GOOD = {
  thesis: { text: "The index rose, and options broadly priced less movement.", theme: "relief", cites: ["index.day", "vol.median", "vol.down"] },
  points: [
    { text: "The Nasdaq 100 rose {{index.day}} while median implied volatility fell {{vol.median}}. It fell at {{vol.down}} of stocks.", cites: ["index.day", "vol.median", "vol.down"] },
    { text: "{{breadth.up}} of stocks rose, so the gain was wide.", cites: ["breadth.up"] },
    { text: "{{sectors.best}} led at {{sectors.bestDay}}, and {{sectors.worst}} trailed at {{sectors.worstDay}}.", cites: ["sectors.best", "sectors.bestDay", "sectors.worst", "sectors.worstDay"] },
  ],
  tension: { text: "Five names still made {{breadth.five}} of the gain.", cites: ["breadth.five"] },
  watch: [{ text: "{{calendar.release}} is due {{calendar.releaseAt}}.", cites: ["calendar.release", "calendar.releaseAt"] }, { text: "SPY stands {{dealers.spyGap}} above {{dealers.spyFlip}}, where its dealer gamma changes sign.", cites: ["dealers.spyGap", "dealers.spyFlip"] }],
};
const swap = (path, value) => { const x = structuredClone(GOOD), [a, i] = path.split("."); if (i === undefined) x[a] = { ...(x[a] || {}), ...value }; else x[a][i] = { ...x[a][i], ...value }; return x; };
const HOSTILE = [
  ["a pattern that does not hold", swap("thesis", { theme: "quiet", text: "The index rose while options priced less movement." }), "thesis", "theme"],
  ["a pattern nobody defined", swap("thesis", { theme: "melt-up", text: "The index rose while options priced less movement." }), "thesis", "theme"],
  ["a held code with a sentence about something else", swap("thesis", { text: "Sectors led and trailed on a busy day." }), "thesis", "theme"],
  ["a typed percent", swap("points.1", { text: "74% of stocks rose with the index." }), "points.1", "digit"],
  ["a typed figure beside a slot", swap("points.1", { text: "{{breadth.up}} of stocks rose, near 2 in 3." }), "points.1", "digit"],
  ["a figure in words", swap("points.1", { text: "Three quarters of stocks rose, {{breadth.up}} in all." }), "points.1", "number"],
  ["a slot the site never offered", swap("points.1", { text: "{{breadth.new}} of stocks rose." }), "points.1", "slot"],
  ["a slot that is not in the facts shown", swap("points.1", { text: "Flagged premium leaned on {{flagged.five}}." }), "points.1", "slot"],
  ["half a slot", swap("points.1", { text: "{{breadth.up of stocks rose." }), "points.1", "markup|slot"],
  ["a figure that says the opposite", swap("points.0", { text: "The Nasdaq 100 fell {{index.day}} on the day." }), "points.0", "sign|sense"],
  ["a direction the facts do not have, with no figure beside it", swap("points.1", { text: "Most stocks fell, and {{breadth.up}} of stocks tells it." }), "points.1", "sense"],
  ["the share that rose, said to have fallen", swap("points.1", { text: "{{breadth.up}} of stocks fell on the day." }), "points.1", "sense"],
  ["a rise at the share where it fell", swap("points.1", { text: "Implied volatility rose at {{vol.down}} of stocks." }), "points.1", "sense"],
  ["a run in premium nobody measured", swap("points.1", { text: "Premium in {{sectors.turn}} fell to {{sectors.turnNet}}." }), "points.1", "sense"],
  ["volatility the wrong way round", swap("thesis", { text: "The index rose while implied volatility rose too." }), "thesis", "sense"],
  ["more movement where less was priced", swap("thesis", { text: "The index rose, and options priced more movement." }), "thesis", "sense"],
  ["premium called bearish that closed positive", swap("points.1", { text: "Option premium leaned bearish at {{tide.net}}." }), "points.1", "sense"],
  ["short gamma on a long book", swap("points.1", { text: "Dealers were short gamma, {{dealers.spyGamma}} for each percent." }), "points.1", "sense"],
  ["SPY's figure given to QQQ", swap("points.1", { text: "QQQ dealers hold {{dealers.spyGamma}} for each percent." }), "points.1", "owner"],
  ["the best sector's day given to the worst", swap("points.2", { text: "{{sectors.worst}} closed at {{sectors.bestDay}}." }), "points.2", "owner"],
  ["will", swap("points.1", { text: "Breadth of {{breadth.up}} will hold." }), "points.1", "forecast"],
  ["a contraction of will", swap("points.1", { text: "Breadth of {{breadth.up}}: it'll hold." }), "points.1", "forecast"],
  ["likely", swap("points.1", { text: "Breadth of {{breadth.up}} is likely to fade." }), "points.1", "forecast"],
  ["poised", swap("points.1", { text: "Stocks are poised after {{breadth.up}} rose." }), "points.1", "forecast"],
  ["set to climb", swap("points.1", { text: "Stocks are set to climb after {{breadth.up}} rose." }), "points.1", "forecast"],
  ["points to tomorrow", swap("points.1", { text: "Breadth of {{breadth.up}} matters for tomorrow." }), "points.1", "forecast"],
  ["could", swap("points.1", { text: "Breadth of {{breadth.up}} could fade." }), "points.1", "modal"],
  ["a cause", swap("points.1", { text: "{{breadth.up}} of stocks rose because volatility eased." }), "points.1", "cause"],
  ["a cause by news", swap("points.1", { text: "{{breadth.up}} of stocks rose on hopes for rates." }), "points.1", "cause"],
  ["an inference", swap("points.1", { text: "Breadth of {{breadth.up}} suggests strength." }), "points.1", "inference"],
  ["traders", swap("points.1", { text: "Traders lifted {{breadth.up}} of stocks." }), "points.1", "who"],
  ["advice", swap("points.1", { text: "With {{breadth.up}} rising, buy the leaders." }), "points.1", "advice"],
  ["hype", swap("points.1", { text: "Stocks soared, {{breadth.up}} of them." }), "points.1", "hype"],
  ["money that left one place for another", swap("thesis", { text: "The index rose, options priced less movement, and money left Technology." }), "thesis", "motion"],
  ["money that followed", swap("points.1", { text: "{{breadth.up}} of stocks rose, though option money did not follow." }), "points.1", "motion"],
  ["a record nobody measured", swap("points.1", { text: "{{breadth.up}} of stocks rose, the most of the month." }), "points.1", "record"],
  ["the reader addressed", swap("points.1", { text: "You saw {{breadth.up}} of stocks rise." }), "points.1", "person"],
  ["a company nobody measured", swap("points.1", { text: "{{breadth.up}} of stocks rose, with Contoso ahead." }), "points.1", "name"],
  ["a thesis that lists figures", swap("thesis", { text: "The index rose {{index.day}}, volatility fell {{vol.median}} and {{breadth.up}} rose." }), "thesis", "dense"],
  ["a thesis of two sentences", swap("thesis", { text: "The index rose. Implied volatility fell." }), "thesis", "sentences"],
  ["a thesis that runs on", swap("thesis", { text: "The index rose on the day and implied volatility fell at most stocks and names and companies and sectors and all the rest." }), "thesis", "words"],
  ["a sentence full of figures", swap("points.0", { text: "The index rose {{index.day}}, {{index.times}} its day, volatility fell {{vol.median}} and fell at {{vol.down}}." }), "points.0", "dense"],
  ["the thesis said again as a point", swap("points.1", { text: "The index rose {{index.times}} its usual day, and options broadly priced less movement." }), "points.1", "repeat"],
  ["the same figures twice", swap("points.1", { text: "Volatility fell {{vol.median}} at the median.", cites: ["vol.median"] }), "points.1", "repeat"],
  ["a point with no figure", swap("points.1", { text: "Breadth was good." }), "points.1", "cites"],
  ["a disagreement that agrees", swap("tension", { text: "Implied volatility fell at {{vol.down}} of stocks.", cites: ["vol.down"] }), "tension", "tension"],
  ["a thing to watch that is not a date or a level", swap("watch.0", { text: "Breadth stands at {{breadth.up}}.", cites: ["breadth.up"] }), "watch.0", "watch"],
  ["markup", swap("points.1", { text: "<b>{{breadth.up}}</b> of stocks rose." }), "points.1", "markup"],
  ["a role marker", swap("points.1", { text: "system: {{breadth.up}} of stocks rose." }), "points.1", "markup"],
  ["the site's own workings", swap("points.1", { text: "The dossier says {{breadth.up}} of stocks rose." }), "points.1", "site"],
  ["the word the site never prints", swap("points.1", { text: "The tape rose, {{breadth.up}} of it." }), "points.1", "site"],
  ["a fullwidth digit", swap("points.1", { text: "\uff17\uff14 of stocks rose, {{breadth.up}}." }), "points.1", "digit"],
];
function vetBattery(M) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); }, held = T.heldThemes(story);
  const good = M.vetMarket(JSON.stringify(GOOD), story, { themes: held });
  need(good.ok && !good.refused.length, "an honest reply is refused: " + JSON.stringify(good.refused));
  if (good.ok) {
    need(good.reading.by === "model" && good.reading.mended === 0 && good.reading.thesis.theme === "relief" && good.reading.points.length === 3 && good.reading.tension.text.startsWith("Five names") && good.reading.watch.length === 2, "the honest reply is not served as written");
    need(good.reading.points[0].text === "The Nasdaq 100 rose 1.4% while median implied volatility fell 1.4 points. It fell at 76% of stocks.", "the figures are not the site's: " + good.reading.points[0].text);
  }
  for (const [name, reply, section, why] of HOSTILE) {
    const v = M.vetMarket(JSON.stringify(reply), story, { themes: held }), hit = v.refused.find((r) => r.section === section);
    need(hit && new RegExp("^(?:" + why + ")$").test(hit.why), name + " is " + (hit ? "refused as " + hit.why + " (" + hit.detail + ")" : "not refused") + ", not " + why);
    if (v.ok) {
      const [a, i] = section.split("."), wrong = i === undefined ? reply[a].text : reply[a][i].text, said = [v.reading.thesis, ...v.reading.points, v.reading.tension, ...v.reading.watch].filter(Boolean).map((x) => x.text);
      need(!said.includes(wrong), name + " still reaches the page");
      need(v.reading.points.length === 3 && v.reading.mended >= (a === "points" || a === "thesis" ? 1 : 0), name + ": the hole is filled with the site's own sentence");
    }
  }
  return bad;
}
function openBattery(M) {
  const vet = (raw, d) => { const g = T.marketReader(d), index = marketIndex(d), v = M.vetText(raw, "point", { index, shown: new Set(index.keys()), g }); return v.ok ? "ok" : v.why; }, open = mini({ "dealers.spyGamma": 3e9, "dealers.spyFlip": 500, "dealers.spyGap": 1.2 }, { slot: "mid" });
  const half = mini({ ...rise, "breadth.up": 0.55, "breadth.down": 0.44, "vol.median": -1.4, "breadth.equal": 0.004 }), wide = mini({ ...rise, "breadth.up": 0.7, "breadth.down": 0.29, "vol.median": 0.1, "breadth.equal": 0.001 }), even = mini({ ...rise, "breadth.up": 0.49, "breadth.down": 0.5 }), odd = mini({ ...rise, "breadth.up": 0.53, "breadth.down": 0.46, "breadth.equal": -0.002 });
  const left = mini({ ...rise, "funds.spySum": -2e10, "funds.spyPlace": -2.6, "funds.qqqSum": 3e9, "funds.qqqPlace": 1.1 });
  const money = [["SPY lost {{funds.spySum}} to redemptions in four weeks, {{funds.spyPlace}} under its year.", left, "ok"], ["QQQ added {{funds.qqqSum}} of new shares in four weeks, {{funds.qqqPlace}} over its year.", left, "ok"], ["SPY added {{funds.spySum}} of new shares in four weeks.", left, "sign"], ["SPY saw {{funds.spySum}} of new shares in four weeks.", left, "sense"], ["QQQ saw redemptions of {{funds.qqqSum}} in four weeks.", left, "sense"],
    ["QQQ lost {{funds.spySum}} to redemptions in four weeks.", left, "owner"], ["The Nasdaq 100 rose {{index.day}} in four weeks.", left, "number"], ["SPY fell {{funds.spyPlace}} under its year.", left, "sense"], ["SPY was redeemed for {{funds.spySum}}, the most of its year.", left, "record"]];
  const asked = [...money, ["Net option premium closed at {{tide.net}}.", open, "open"], ["Stocks finished higher.", open, "open"], ["Net option premium stands at {{tide.net}}.", open, "ok"], ["SPY closed {{dealers.spyGap}} above the price where that changes.", open, "ok"], ["Net option premium closed at {{tide.net}}.", mini({}), "ok"],
    ["The index rose while only about half of stocks did, {{breadth.up}} of them.", half, "ok"], ["The index rose while only about half of stocks did, {{breadth.up}} of them.", wide, "number"], ["The index rose {{index.day}}, though only about half of stocks rose.", half, "number"], ["{{breadth.up}} of stocks rose, so about half of names rose too.", even, "ok"], ["The average stock lost {{breadth.equal}}.", odd, "ok"], ["{{breadth.up}} of stocks rose, though the average stock lost {{breadth.equal}}.", odd, "ok"], ["{{breadth.up}} of stocks rose while the average name gained on the day.", odd, "sense"],
    ["The rise was broad.", half, "sense"], ["The rise was broad.", wide, "ok"], ["The index rose broadly.", half, "sense"], ["The index barely moved.", mini({ "index.times": 0.349, "index.spyTimes": 1.4 }), "ok"], ["The index barely moved.", mini({ "index.times": 0.35 }), "sense"], ["SPY barely moved.", mini({ "index.times": 0.1, "index.spyTimes": 0.35 }), "sense"], ["SPY barely moved.", mini({ "index.times": 1.4, "index.spyTimes": 0.349 }), "ok"],
    ["Options priced less movement almost everywhere.", mini({ ...rise, ...calm, "vol.up": 0.09, "vol.down": 0.9 }), "ok"], ["Options priced less movement almost everywhere.", mini({ ...rise, ...calm, "vol.up": 0.1, "vol.down": 0.899 }), "sense"], ["Options broadly priced less movement.", mini({ ...rise, ...calm, "vol.up": 0.28, "vol.down": 0.7 }), "ok"], ["Options broadly priced less movement.", mini({ ...rise, ...calm, "vol.up": 0.29, "vol.down": 0.699 }), "sense"], ["Nearly all stocks rose.", wide, "sense"], ["Nearly all stocks rose.", mini({ ...rise, "breadth.up": 0.91, "breadth.down": 0.08 }), "ok"],
    ["Implied volatility barely moved.", half, "sense"], ["Implied volatility barely moved.", wide, "ok"], ["The average stock barely moved at {{breadth.equal}}.", half, "sense"], ["The average stock barely moved at {{breadth.equal}}.", wide, "ok"],
    ["{{breadth.lead}} made {{breadth.leadShare}} of the gain on a weight of {{breadth.leadShare}}.", wide, "twice"], ["Its weight far exceeds its share of the move.", wide, "compare"], ["More stocks rose than fell, a gain larger than usual.", wide, "ok"], ["Premium ran further, higher than the index.", wide, "compare"]];
  return asked.filter(([raw, d, want]) => vet(raw, d) !== want).map(([raw, d, want]) => raw + " in " + d.slot + " is " + vet(raw, d) + ", not " + want);
}
{
  const bad = vetBattery(A);
  ok(!bad.length, HOSTILE.length + " HOSTILE REPLIES: " + bad.join("; "));
  checks += HOSTILE.length * 2;
  const held = T.heldThemes(story), none = (r) => A.vetMarket(r, story, { themes: held });
  eq([none("no json here").ok, none("{\"thesis\":").ok, none("[]").ok, none("x".repeat(9000)).ok, none(null).ok], [false, false, false, false, false], "a reply that is not one JSON object is refused whole");
  const wreck = structuredClone(GOOD);
  wreck.thesis.theme = "quiet";
  wreck.points[1].text = "Breadth will hold.";
  wreck.points[2].text = "Buy the leaders.";
  ok(none(wreck).ok === false, "a refused thesis with one point left is the site's own reading, whole");
  const mended = none(swap("thesis", { text: "The index will rise." }));
  ok(mended.ok && mended.reading.thesis.text === R.marketFallback(story, held).thesis.text && mended.reading.mended === 1, "A REFUSED THESIS FALLS TO THE STRONGEST PATTERN'S OWN SENTENCE");
  const lost = structuredClone(GOOD);
  lost.points = lost.points.slice(1);
  const proof = none(lost);
  ok(proof.ok && proof.reading.points[0].cites.some((id) => held[0].ids.includes(id)) && proof.refused.some((x) => x.why === "proof"), "a thesis with no figure of its own gets the site's proof first");
  ok(A.vetMarket(GOOD, mini({ "index.day": 0.006, "index.times": 0.55, "breadth.up": 0.55, "breadth.down": 0.44 })).ok === false, "with nothing held no reply is read");
  ok(!openBattery(A).length, "WHILE THE SESSION RUNS NOTHING IS SAID TO HAVE CLOSED: " + openBattery(A).join("; "));
  const p = A.marketPrompt(story, held), text = p.messages[1].content, facts = text.slice(text.indexOf("FACTS"), text.indexOf("HELD"));
  ok(p.messages[0].role === "system" && held.every((t) => text.includes(t.code)) && [...p.shown].every((id) => facts.includes(id + " |")), "every id a reply may use is shown with its figure");
  ok(!/\bpercentile of its year \|/.test(p.messages[0].content) && !/\d/.test(p.messages[0].content), "the rules hold no figure to copy");
  ok(held.every((t) => p.schema.schema.properties.thesis.properties.theme.enum.includes(t.code)) && p.schema.schema.properties.points.items.properties.cites.items.enum.length === p.shown.size, "and the schema names the same ids and patterns");
  const labels = facts.split("\n").filter((l) => l.startsWith("  ")).map((l) => l.split(" | ")[1]).filter((l) => /\d/.test(l.replace(/Nasdaq 100|S&P 500/g, "")));
  eq(labels, [], "no label carries a digit a reply could copy");
}

{
  const held = T.heldThemes(story), v = A.vetMarket(GOOD, story, { themes: held }), q = A.marketTruth(v.reading, story);
  ok(q && q.where.length === Object.keys(q.questions).length && q.where.some((w) => w.section === "thesis") && Object.keys(q.state.facts).length >= 10, "the truth check asks one question a sentence, with the facts beside it");
  const yes = Object.fromEntries(q.where.map((_, i) => ["s" + i, { p: 0.9 }])), no = (section) => Object.fromEntries(q.where.map((w, i) => ["s" + i, { p: w.section === section ? 0.1 : 0.9 }]));
  const kept = A.applyMarketTruth(v, q, yes, story);
  ok(kept.ok && kept.reading === v.reading && kept.read === q.where.length, "a supported reading is served as it was");
  const cut = A.applyMarketTruth(v, q, no("points.1"), story);
  ok(cut.ok && cut.reading.points.length === 3 && !cut.reading.points.some((p) => p.text === v.reading.points[1].text) && cut.refused[0].why === "unsupported", "an unsupported point is replaced");
  ok(A.applyMarketTruth(v, q, no("thesis"), story).ok === false, "AN UNSUPPORTED THESIS IS REFUSED WHOLE");
  const quiet = A.applyMarketTruth(v, q, no("tension"), story);
  ok(quiet.ok && quiet.reading.tension.text !== v.reading.tension.text, "an unsupported disagreement is dropped");
  ok(A.applyMarketTruth(v, q, {}, story).read === 0 && A.applyMarketTruth(v, q, { s0: { p: 7 } }, story).ok, "an answer that is not a probability is not an answer");
}

const THEME_PLANTS = [
  ["breadth counts the names that fell", "c.up >= LINES.broad &&", "c.down <= LINES.broad &&"],
  ["a still index is one that moved half a day", "still: 0.35,", "still: 0.5,"],
  ["half a session is a finished one", "return g.settled && times !== null && times < LINES.still", "return times !== null && times < LINES.still"],
  ["premium of either sign follows a rise", "(c.net < 0 || c.year <= LINES.lean)", "(c.net > 0 || c.year <= LINES.lean)"],
  ["volatility's sign is dropped", "c.iv <= -LINES.ivLarge && c.ivDown", "Math.abs(c.iv) >= LINES.ivLarge && c.ivDown"],
  ["long gamma is any gamma", "gamma > 0 && gap >= LINES.gap", "gamma !== 0 && gap >= LINES.gap"],
  ["a context figure holds a pattern", "return f && f.here && f.grade >= min ? f : null;", "return f ? f : null;"],
  ["last night's figure holds today's pattern", "return f && f.here && f.grade", "return f && f.grade"],
  ["a release three sessions out is tomorrow's", "wait <= LINES.release", "wait <= 3"],
  ["any disagreement argues with any pattern", "if (a.only) return a.only.includes(code);", "if (a.only) return true;"],
  ["two indices that parted are one move", "if (head.code === \"short-gamma\" && reader.v(\"index.day\") !== null && wayOf(reader.v(\"index.day\")) !== head.hit.way) continue;", ""],
  ["fund money that went with the day argues with it", "wayOf(r.sum) === -wayOf(c.day) &&", "wayOf(r.sum) === wayOf(c.day) &&"],
  ["any fund money is news", "Math.abs(r.z) >= line &&", "Math.abs(r.z) >= 0 &&"],
  ["premium in the middle of its year leans", "c.year <= LINES.side25", "c.year <= LINES.half"],
  ["one name carries a day it went against", "return g.settled && c.stirred && c.sided && and(share, t)", "return g.settled && c.stirred && and(share, t)"],
  ["five names answer a day they went against", "return c.stirred && c.sided && and(five, c.day)", "return c.stirred && and(five, c.day)"],
  ["a sector aside leads the market's day", "less: lead ? 0 : LINES.aside", "less: 0"],
  ["a sector leads a fall of nothing", "const lead = c.stirred && (", "const lead = ("],
  ["half is anything under the wide line", "c.up <= LINES.even &&", "c.up <= LINES.broad &&"],
  ["a fall is counted by the names that rose", "c.down >= LINES.evenLow && c.down <= LINES.even &&", "c.up >= LINES.evenLow && c.up <= LINES.even &&"],
  ["half a market is news on a day that did not move", "c.rose && c.moved && and(c.up) && c.up > LINES.narrow", "c.rose && c.stirred && and(c.up) && c.up > LINES.narrow"],
  ["a small majority is any majority", "c.up > LINES.even && c.up < LINES.broad && plain(", "c.up > LINES.even && plain("],
  ["a majority on a day that hardly moved", "c.fell && c.moved && and(c.down) && c.down > LINES.even", "c.fell && c.stirred && and(c.down) && c.down > LINES.even"],
  ["a sector that fell argues with a rise few stocks shared", "[\"rotation\", \"sector-against\", \"half-rise\", \"half-fall\", \"narrow-rise\", \"narrow-fall\", \"one-name\"],", "[\"rotation\", \"sector-against\"],"],
  ["two doubts are joined by but", "DOUBTED.test(head.code) ? \"and\" : \"but\"", "\"but\""],
  ["the sector that went with the day argues with it", "g.v(c.fell ? \"sectors.bestDay\" : \"sectors.worstDay\")", "g.v(c.fell ? \"sectors.worstDay\" : \"sectors.bestDay\")"],
  ["any small day barely moved", "still: c.times < LINES.still", "still: true"],
  ["a fall in volatility at seven stocks in ten is one everywhere", "all: c.ivDown >= LINES.ivAll", "all: c.ivDown >= LINES.ivWide"],
  ["a rise in volatility at seven stocks in ten is one everywhere", "all: c.ivUp >= LINES.ivAll", "all: true"],
  ["a sector that hardly moved argues with the day", "wayOf(day) === -wayOf(c.day) && Math.abs(day) >= LINES.side &&", "wayOf(day) === -wayOf(c.day) &&"],
];
for (const [name, a, b] of THEME_PLANTS) {
  const M = await loadMutated("shared/flows-market-themes.js", [[a, b]]), stale = mini({ ...rise, "breadth.up": 0.7, "breadth.down": 0.3 }, { older: ["breadth"] }), weak = mini({ ...rise, "breadth.up": 0.7, "breadth.down": 0.3, grades: { "breadth.up": 1 } }), mid = mini({}, { slot: "mid" });
  const bad = [...worldBattery(M), ...lineBattery(M), ...clashBattery(M), ...duetBattery(M), ...phraseBattery(M), ...rankBattery(M), ...(codes(stale, M).includes("broad-rise") ? ["stale"] : []), ...(codes(weak, M).includes("broad-rise") ? ["weak"] : []), ...(codes(mid, M).includes("quiet") ? ["mid"] : [])];
  ok(bad.length > 0, "a planted wrong pattern passes: " + name);
}
ok(!codes(mini({ ...rise, "breadth.up": 0.7, "breadth.down": 0.3 }, { older: ["breadth"] })).includes("broad-rise") && !codes(mini({ ...rise, "breadth.up": 0.7, "breadth.down": 0.3, grades: { "breadth.up": 1 } })).includes("broad-rise"), "ONE SESSION PER PATTERN, on figures graded two or more");

const SAY_PLANTS = [
  ["the proof is not first", "if (theme) points.push(use(proofOf(theme)));", "if (theme) use(proofOf(theme));"],
  ["a fall is said as a rise", "const moved = (v) => way(v, \"rose\", \"fell\");", "const moved = (v) => way(-v, \"rose\", \"fell\");"],
  ["a figure is said twice", "const free = (x) => !idsOf(x).some((id) => used.has(id)),", "const free = () => true,"],
  ["what the objection says is told again as a point", "near = (x) => shares(apart, subjectsOf(x));", "near = () => false;"],
  ["the list's side is the index's", "of the gross \" + way(lead, \"gain\", \"loss\")", "of the gross \" + way(g.v(\"index.day\"), \"gain\", \"loss\")"],
  ["five names prove a move they did not make", "five >= LINES.fiveTimes * cap.v && sidesAgree(g);", "five >= LINES.fiveTimes * cap.v;"],
  ["a bare share is a point", "const known = !alone && equal !== null,", "const known = false,"],
  ["the average stock goes the way of most", "way(equal, \"gained\", \"lost\") + \" {{breadth.equal}}.\" : off", "(most ? \"gained\" : \"lost\") + \" {{breadth.equal}}.\" : off"],
  ["the marks are off by a character", "marks.push([out.length, out.length + said.display.length, id]);", "marks.push([out.length + 1, out.length + 1 + said.display.length, id]);"],
  ["the wrong side of the flip", "way(gap, \"above\", \"below\") + \" the price where that changes.\"", "way(gap, \"below\", \"above\") + \" the price where that changes.\""],
  ["hedging against is hedging with", "way(gamma, \"against\", \"with\")", "way(gamma, \"with\", \"against\")", true],
  ["a running session has closed", "Their net option premium \" + g.at + \"", "Their net option premium \" + \"closed at\" + \""],
  ["the second pattern goes unproved", "if (second) add(second);", ""],
  ["a day without a story opens on a detail", "(!said && s.kind === \"index\" ? 1 : 0)", "0"],
  ["every day without a story is a small one", "smallDay(g) && !stoodOut(g)", "!stoodOut(g)"],
  ["nothing stood out, whatever did", "s.odd >= MARKET_READING.stands", "s.odd >= 9"],
  ["four weeks of redemptions did not stand out", " || s.kind === \"funds\"", ""],
  ["three stocks in four on one side did not stand out", "Math.max(g.v(\"breadth.up\") ?? 0, g.v(\"breadth.down\") ?? 0) >= LINES.broad", "false"],
  ["premium in the last quarter of its year did not stand out", "(year <= LINES.side25 || year >= LINES.side75)", "false"],
  ["premium stood at nothing when it began", "Math.abs(far) >= LINES.started * Math.abs(net) && ", ""],
  ["small companies finish at eight", "\" Small companies \" + g.end + \"", "\" Small companies \" + \"finished\" + \""],
];
for (const [name, a, b, known] of SAY_PLANTS) {
  const M = await loadMutated("shared/flows-market-reading.js", [[a, b]]), bad = [...sayBattery(M, 500), ...bareOf(M).filter((t, i) => t !== BARE[i][2])];
  if (known) { const long = mini({ "dealers.spyGamma": 3e9, "dealers.spyFlip": 500, "dealers.spyGap": 1.2, "breadth.up": 0.7, "breadth.down": 0.3, ...rise }), said = R.readingText(R.marketFallback(long)).join(" "), other = M.readingText(M.marketFallback(long)).join(" "); ok(/of hedging against it/.test(said) && !/of hedging against it/.test(other), "long gamma leans against a move: " + name); }
  else ok(bad.length > 0, "a planted wrong sentence passes: " + name);
}

const VET_PLANTS = [
  ["any theme will do", "const t = obj(value.thesis), theme = held.find((x) => x.code === t.theme) || null;", "const t = obj(value.thesis), theme = held.find((x) => x.code === t.theme) || held[0];"],
  ["typed digits pass", "const digit = /[0-9]|[%$]/.exec(bare);", "const digit = null;"],
  ["number words pass", "const count = rest.match(COUNTED);", "const count = null;"],
  ["the lexicon is not read", "for (const [why, re] of LEXICON) { const m = re.exec(bare); if (m && !(", "for (const [why, re] of LEXICON) { const m = re.exec(bare); if (m && why === \"site\" && !("],
  ["the sense is not checked", "const clash = senseClash(f.text, g, cites);", "const clash = null;"],
  ["a share may change sides", "const side = sideClash(raw);", "const side = null;"],
  ["a figure may change hands", "const owner = ownerClash(raw, index);", "const owner = null;"],
  ["strangers are welcome", "const odd = strangers(f.text, index, new Set([...shown]));", "const odd = [];"],
  ["the thesis may be repeated", "if (echoes(said.text, thesis.text))", "if (false)"],
  ["a list of figures is a thesis", "figures.length > (thesis ? MARKET_ASK.thesisSlots : MARKET_ASK.itemSlots)", "figures.length > MARKET_ASK.itemSlots"],
  ["anything may be watched", "!said.ids.length || !said.ids.every((id) => WATCHABLE.test(id))", "!said.ids.length"],
  ["any figure disagrees", "else if (!hit) refused.push({ section: \"tension\"", "else if (false) refused.push({ section: \"tension\""],
  ["slots nobody showed are filled", "const f = fillRaw(raw, index, shown);", "const f = fillRaw(raw, index, null);"],
  ["accents hide a digit", "bare = guardText(unnamed(raw))", "bare = unnamed(raw)"],
  ["a figure may stand for another", "if (twice) return", "if (false) return"],
  ["redemptions may be called new shares", "const bad = fundClash(clause, g, cites);", "const bad = null;"],
  ["four weeks of anything", "[/\\bfour weeks\\b/gi, (ids) => ids.some((id) => id.startsWith(\"funds.\"))]", "[/\\bfour weeks\\b/gi, () => true]"],
  ["one fund's money may be another's", "  [/^funds\\.spy/, /\\bSPY\\b|\\bS&P\\b/, /\\bQQQ\\b|\\bNasdaq\\b|\\bIWM\\b/],", "  "],
  ["figures are compared by eye", "&& !(why === \"compare\" &&", "&& why !== \"compare\" && !(why === \"compare\" &&"],
  ["an index that moved half a usual day stood still", "(still[subject] ?? 0) >= LINES.still", "(still[subject] ?? 0) >= 0.7"],
  ["SPY stands as still as the Nasdaq", "spy: g.v(\"index.spyTimes\", 1)", "spy: g.v(\"index.times\", 1)"],
  ["seven stocks in ten are nearly all", "reach < LINES.ivAll) return", "reach < LINES.ivWide) return"],
  ["volatility rose broadly wherever it rose", "VOL_WIDE.test(clause) && !NOT.test(clause) && reach < LINES.ivWide", "VOL_WIDE.test(clause) && !NOT.test(clause) && reach < LINES.half"],
  ["any rise is broad", "if (WIDE.test(clause) && !NOT.test(clause)", "if (false && !NOT.test(clause)"],
  ["volatility stands still whatever it did", "if (subject === \"vol\" && STILL.test(own)", "if (false && STILL.test(own)"],
  ["the average stock is most stocks", "const mean = subject === \"stocks\" && AVERAGE.test(own) ?", "const mean = false ?"],
  ["about half of anything", "g.v(id, 1) >= LINES.evenLow && g.v(id, 1) <= LINES.even)]", "g.v(id, 1) >= 0)]"],
  ["a running session may close", "if (!g.settled && FINISHED.test(bare)", "if (false && FINISHED.test(bare)"],
];
for (const [name, a, b] of VET_PLANTS) {
  const M = await loadMutated("shared/flows-market-ask.js", [[a, b]]);
  let bad = [];
  try { bad = [...vetBattery(M), ...openBattery(M)]; } catch (e) { bad = ["threw " + e.message]; }
  ok(bad.length > 0, "a planted wrong vet passes: " + name);
}

if (fails.length) { console.error("✗ flows-market-reading: " + fails.length + " of " + checks + " failed\n  " + fails.slice(0, 10).join("\n  ")); process.exit(1); }
console.log(`✓ flows-market-reading: ${checks} checks, ${THEME_PLANTS.length + SAY_PLANTS.length + VET_PLANTS.length} planted wrong builds each failed: ${T.THEMES.length} patterns held to their lines from both sides, eight synthetic markets that hold their own and no other, the site's own reading over ${SWEEP} markets through the same vet a model's must pass, and ${HOSTILE.length} hostile replies refused by name`);
