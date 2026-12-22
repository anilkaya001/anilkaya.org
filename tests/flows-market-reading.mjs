import { mulberry32 } from "../shared/flows-stats.js";
import { SESSION_DAYS, sessionIndex } from "../shared/flows-calendar.js";
import { MARKET_KINDS, buildMarketDossier, marketIndex } from "../shared/flows-market-dossier.js";
import * as T from "../shared/flows-market-themes.js";
import * as R from "../shared/flows-market-reading.js";
import * as O from "../shared/flows-market-often.js";
import { sentencesOf } from "../shared/flows-reading.js";
import { WORLDS, marketWorld } from "./lib/market-worlds.mjs";
import { mini } from "./lib/market-mini.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const fails = [];
const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " is not " + JSON.stringify(b));
const codes = (d, M = T) => M.heldThemes(d).map((t) => t.code);
const words = (t) => String(t).trim().split(/\s+/).filter(Boolean).length;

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

const rise = { "index.day": 0.014, "index.times": 1.3, "index.month": 1.3, "index.spyDay": 0.01, "index.spyTimes": 1.1, "index.spyMonth": 1.1 }, fall = { "index.day": -0.014, "index.times": 1.3, "index.month": 1.3, "index.spyDay": -0.01, "index.spyTimes": 1.1, "index.spyMonth": 1.1 };
const at = (id, p) => ({ places: { [id]: p } }), book = (now, before, gap = null) => ({ "dealers.spyGamma": now, "dealers.spyBefore": before, "dealers.spyFlip": 500, "dealers.spyGap": gap ?? (now > 0 ? 1.2 : -1.2) });
const turn = (day, net, lean, p, name = "Energy") => ({ "sectors.turn": name, "sectors.turnDay": day, "sectors.turnNet": net, "sectors.turnLean": lean, "sectors.turnSame": 0.7, places: { "sectors.turnLean": p } });
const LINES = [
  ["broad-rise", { ...rise, "breadth.up": 0.65, "breadth.down": 0.34 }, [{ "breadth.up": 0.649 }, { "index.times": 0.349 }, { "index.day": 0.0024 }, { "index.day": -0.01 }, { "breadth.up": null }]],
  ["broad-fall", { ...fall, "breadth.up": 0.34, "breadth.down": 0.65 }, [{ "breadth.down": 0.649 }, { "index.times": 0.349 }, { "index.day": -0.0024 }, { "index.day": 0.01 }]],
  ["narrow-rise", { ...rise, "breadth.up": 0.48, "breadth.down": 0.51 }, [{ "breadth.up": 0.481 }, { "index.times": 0.349 }, { "index.day": 0.0024 }, { "index.day": -0.01 }]],
  ["narrow-fall", { ...fall, "breadth.up": 0.52, "breadth.down": 0.47 }, [{ "breadth.up": 0.519 }, { "index.times": 0.349 }, { "index.day": 0.01 }]],
  ["half-rise", { ...rise, "index.times": 0.7, "breadth.up": 0.55, "breadth.down": 0.44 }, [{ "breadth.up": 0.551 }, { "breadth.up": 0.48 }, { "index.times": 0.699 }, { "index.day": -0.01 }, { "breadth.up": null }]],
  ["half-rise", { ...rise, "breadth.up": 0.481, "breadth.down": 0.51 }, [{ "breadth.up": 0.479 }]],
  ["half-fall", { ...fall, "index.times": 0.7, "breadth.up": 0.44, "breadth.down": 0.55 }, [{ "breadth.down": 0.551 }, { "index.times": 0.699 }, { "index.day": 0.01 }, { "breadth.down": null }]],
  ["half-fall", { ...fall, "breadth.up": 0.519, "breadth.down": 0.45 }, [{ "breadth.up": 0.52 }, { "breadth.down": 0.449 }]],
  ["plain-rise", { ...rise, "index.times": 0.7, "breadth.up": 0.551, "breadth.down": 0.44 }, [{ "breadth.up": 0.55 }, { "breadth.up": 0.65 }, { "index.times": 0.699 }, { "index.day": -0.01 }, { "breadth.up": null }]],
  ["plain-fall", { ...fall, "index.times": 0.7, "breadth.up": 0.44, "breadth.down": 0.551 }, [{ "breadth.down": 0.55 }, { "breadth.down": 0.65 }, { "index.times": 0.699 }, { "index.day": 0.01 }]],
  ["rise-unpaid", { ...rise, "tide.net": -4e7, "tide.year": 0.5, "tide.size": 0.2 }, [{ "tide.net": 4e7 }, { "tide.year": 0.501 }, { "tide.size": 0.199 }, { "index.times": 0.699 }, { "index.day": -0.01 }, { "tide.year": null }]],
  ["rise-unpaid", { ...rise, "tide.net": 1e7, "tide.year": 0.35 }, [{ "tide.year": 0.351 }]],
  ["rise-unpaid", { ...rise, "tide.net": -1e6, "tide.year": 0.35, "tide.size": 0.05 }, [{ "tide.year": 0.351 }]],
  ["fall-bought", { ...fall, "tide.net": 9e7, "tide.year": 0.5, "tide.size": 0.2 }, [{ "tide.net": -1e6 }, { "tide.year": 0.499 }, { "tide.size": 0.199 }, { "index.times": 0.699 }, { "index.day": 0.01 }]],
  ["premium-alone", { "index.times": 0.34, "tide.year": 0.85, "tide.net": 4e8 }, [{ "tide.year": 0.849 }, { "tide.net": -4e8 }, { "tide.size": 0.199 }, { "index.times": 0.35 }, { "index.spyTimes": 0.7 }]],
  ["premium-alone", { "tide.year": 0.15, "tide.net": -4e8 }, [{ "tide.year": 0.151 }]],
  ["premium-with", { ...rise, "tide.year": 0.9, "tide.net": 4e8 }, [{ "tide.year": 0.899 }, { "tide.size": 0.199 }, { "index.times": 0.699 }, { "tide.net": -4e8 }]],
  ["premium-with", { ...fall, "tide.year": 0.1, "tide.net": -4e8 }, [{ "tide.year": 0.101 }]],
  ["premium-ran", { "tide.run": -4e8, "tide.runTimes": 1.2, "tide.range": 0.12 }, [{ "tide.runTimes": 1.19 }, { "tide.range": 0.13 }, { "index.day": -0.014, "index.times": 1 }]],
  ["vol-with-rise", { ...rise, "vol.median": 0.3, "vol.up": 0.6, "vol.down": 0.38 }, [{ "vol.median": 0.29 }, { "vol.up": 0.599 }, { "index.day": -0.01 }, { "index.times": 0.349 }]],
  ["calm-fall", { ...fall, "vol.median": -0.3, "vol.up": 0.38, "vol.down": 0.6 }, [{ "vol.median": -0.29 }, { "vol.down": 0.599 }, { "index.day": 0.01 }]],
  ["vol-alone", { "vol.median": 1, "vol.up": 0.7, "vol.down": 0.28, ...at("vol.extra", 0.8) }, [{ "vol.median": 0.99 }, { "vol.up": 0.699 }, { "index.times": 0.35 }, at("vol.extra", 0.79)]],
  ["relief", { ...rise, "vol.median": -0.3, "vol.up": 0.38, "vol.down": 0.6, ...at("vol.extra", 0.2) }, [at("vol.extra", 0.201), { "vol.median": -0.29 }, { "vol.down": 0.599 }, { "index.times": 0.699 }, { "index.day": -0.01 }, { "vol.extra": null }]],
  ["stress", { ...fall, "vol.median": 0.3, "vol.up": 0.6, "vol.down": 0.38, ...at("vol.extra", 0.8) }, [at("vol.extra", 0.799), { "vol.median": 0.29 }, { "vol.up": 0.599 }, { "index.times": 0.699 }, { "index.day": 0.01 }, { "vol.extra": null }]],
  ["pinned", book(4e9, 1e9, 0.5), [{ "dealers.spyGap": 0.49 }, { "dealers.spyGamma": -4e9 }, { "dealers.spyBefore": 9.9e8 }, { "dealers.spyBefore": -4e9 }, { "dealers.spyBefore": null }, { "index.times": 0.35 }]],
  ["short-gamma", { ...book(-4e9, -1e9), "index.day": -0.01, "index.times": 0.9, "index.spyDay": -0.012, "index.spyTimes": 1.25, "index.spyMonth": 1.25 }, [{ "index.spyTimes": 1.249 }, { "index.spyMonth": 1.249 }, { "index.spyMonth": null }, { "index.spyDay": -0.0024 }, { "dealers.spyBefore": -9.9e8 }, { "dealers.spyBefore": 1e9 }, { "dealers.spyGamma": 4e9 }]],
  ["rotation", { "sectors.bestDay": 0.012, "sectors.worstDay": -0.009, ...at("sectors.spread", 0.8) }, [at("sectors.spread", 0.799), { "sectors.worstDay": -0.004 }, { "sectors.bestDay": 0.004 }, { "index.times": 0.7 }, { "breadth.up": 0.66 }]],
  ["one-name", { ...rise, "breadth.up": 0.6, "breadth.down": 0.39, "breadth.leadPlace": 0.9, "breadth.leadDay": 0.08 }, [{ "breadth.leadPlace": 0.899 }, { "index.times": 0.349 }, { "breadth.leadDay": -0.004 }, { "breadth.up": 0.65, "breadth.down": 0.34 }]],
  ["sector-against", { ...rise, ...turn(0.01, -9e7, -0.05, 0.2) }, [{ places: { "sectors.turnLean": 0.201 } }, { "sectors.turnDay": 0.0099 }, { "sectors.turnNet": 9e7 }, { "sectors.turn": null }]],
  ["sector-against", { ...fall, ...turn(-0.01, 9e7, 0.05, 0.8) }, [{ places: { "sectors.turnLean": 0.799 } }]],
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

const flags = (n, on) => O.hexOf(Uint8Array.from({ length: n }, (_, i) => (on(i) ? 1 : 0)));
const FROM = SESSION_DAYS[sessionIndex("2026-12-18") - 249];
const pastOf = (held, n = 249, m = 60) => ({ from: FROM, n, seen: flags(n, () => true), m, priced: flags(n, (i) => i >= n - m), held });
const broad = { ...rise, "breadth.up": 0.7, "breadth.down": 0.29 };
function oftenBattery(M, H) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); }, same = (a, b, m) => need(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a));
  const p = pastOf({ "broad-rise": flags(249, (i) => i % 10 === 3), relief: flags(249, (i) => i % 20 === 3) }), rate = (past, codes) => { const o = H.oftenOf(past, codes); return o && { k: o.k, n: o.n, last: o.last }; };
  same([H.oftenOf(p, ["broad-rise", "relief"]).on, H.oftenOf(p, ["broad-rise", "relief"]).over, H.oftenOf(p, ["broad-rise"]).over], [flags(249, (i) => i >= 189 && i % 20 === 3), p.priced, p.seen], "THE SESSIONS IT HELD ON, AND THE ONES COUNTED, one by one for the picture");
  same(rate(p, ["broad-rise"]), { k: 25, n: 249, last: SESSION_DAYS[sessionIndex(FROM) + 243] }, "one pattern: how often and when last");
  same(rate(p, ["relief"]), { k: 3, n: 60, last: SESSION_DAYS[sessionIndex(FROM) + 243] }, "A PATTERN ON VOLATILITY COUNTS ONLY THE SESSIONS THAT HAVE ONE");
  same(rate(p, ["broad-rise", "relief"]), { k: 3, n: 60, last: SESSION_DAYS[sessionIndex(FROM) + 243] }, "two patterns: the sessions both held");
  same(rate(p, ["narrow-rise"]), { k: 0, n: 249, last: null }, "a pattern that never held");
  need(H.oftenOf(p, ["pinned"]) === null && H.oftenOf(p, ["broad-rise", "pinned"]) === null && H.oftenOf(p, []) === null && H.oftenOf(null, ["quiet"]) === null, "no rate for a pattern the past does not hold");
  need(H.oftenOf({ ...p, m: 39 }, ["relief"]) === null && H.oftenOf({ ...p, n: 39 }, ["broad-rise"]) === null, "UNDER FORTY SESSIONS NO RATE IS GIVEN");
  const dossier = (k, slot = "night") => mini(broad, { slot, past: { night: pastOf({ "broad-rise": flags(249, (i) => i < k) }), close: pastOf({}) } });
  need(codes(dossier(49), M).includes("broad-rise") && !codes(dossier(50), M).includes("broad-rise"), "A PATTERN THAT HELD ON MORE THAN A FIFTH OF ITS YEAR IS NO STORY");
  need(codes(dossier(120, "close"), M).includes("broad-rise") && H.pastOn(dossier(9, "close")) !== H.pastOn(dossier(9)) && Object.keys(H.pastOn(dossier(9, "close")).held).length === 0, "a live reading is counted on its own names' closes");
  return bad;
}
{
  const bad = oftenBattery(T, O);
  ok(!bad.length, "HOW OFTEN A PATTERN HELD: " + bad.join("; "));
  checks += 10;
  const past = { night: pastOf({ "broad-rise": flags(249, (i) => i % 10 === 3) }), close: pastOf({}) }, one = R.marketFallback(mini(broad, { past })), none = R.marketFallback(mini({ ...rise, "breadth.up": 0.4, "breadth.down": 0.59 }, { past }));
  eq([one.often && one.often.text, none.often && none.often.text], ["This held at 25 of the past 249 closes, last on Dec 10.", "This has not held at any of the past 249 closes."], "said beside the claim, with its last day");
  const both = R.marketFallback(mini({ ...broad, "vol.median": -1.2, "vol.up": 0.2, "vol.down": 0.75, ...at("vol.extra", 0.1) }, { past: { night: pastOf({ "broad-rise": flags(249, (i) => i % 10 === 3), relief: flags(249, (i) => i % 20 === 3) }) } }));
  eq([both.thesis.also, both.often && both.often.text], ["broad-rise", "Both held at 3 of the past 60 closes, last on Dec 10."], "two patterns are counted together");
  ok(!R.marketFallback(mini(broad, { slot: "mid", past })).often && !R.marketFallback(mini(book(4e9, 3e9, 1), { past })).often && !R.marketFallback(mini(broad)).often, "no rate at mid-session, for a pattern with no past, or with none stored");
  const OFTEN_PLANTS = [["often", "the picture lights every session counted", "{ on[i] = 1; k += 1;", "{ k += 1;"], ["often", "a rate over sessions nobody measured", "const vol = known.some((c) => VOL_CODES.includes(c))", "const vol = false"], ["often", "either pattern counts as both", "known.every((c) => bit(", "known.some((c) => bit("], ["often", "the last day is the first", "k += 1; last = SESSION_DAYS[from + i];", "k += 1; last ??= SESSION_DAYS[from + i];"], ["often", "ten sessions are a year", "OFTEN_LEAST = 40", "OFTEN_LEAST = 10"], ["often", "a live reading is counted on the night's names", "obj(dossier).slot === \"night\" ? \"night\" : \"close\"", "\"night\""], ["themes", "a pattern of every other day is a story", "|| (rate && rate.k > LINES.often * rate.n)", ""]];
  for (const [file, name, a, b] of OFTEN_PLANTS) { const M = await loadMutated("shared/flows-market-" + file + ".js", [[a, b]]); ok(oftenBattery(file === "themes" ? M : T, file === "often" ? M : O).length > 0, "a planted wrong rate passes: " + name); }
}

const some = { "breadth.up": 0.4, "breadth.down": 0.59 }, calm = { "vol.median": -1.2, "vol.up": 0.2, "vol.down": 0.75, ...at("vol.extra", 0.1) }, dear = { "vol.median": 1.2, "vol.up": 0.75, "vol.down": 0.2, ...at("vol.extra", 0.9) }, short = { ...book(-4e9, -2e9), "index.spyDay": -0.02, "index.spyTimes": 2.2, "index.spyMonth": 1.6 };
const apart = { "sectors.bestDay": 0.012, "sectors.worstDay": -0.009, "sectors.spread": 2.4, ...at("sectors.spread", 0.9) }, WENT = "Sectors went separate ways while the Nasdaq 100 ";
const PHRASES = [
  [apart, "rotation", WENT + "barely moved."], [{ ...apart, "index.times": 0.349 }, "rotation", WENT + "barely moved."], [{ ...apart, "index.times": 0.35 }, "rotation", WENT + "made a small move."], [{ ...apart, "index.times": 0.699, "index.spyTimes": 0.99 }, "rotation", WENT + "made a small move."],
  [{ ...rise, ...calm }, "relief", "Implied volatility fell more than such a rise in the Nasdaq 100 usually brings."], [{ ...fall, ...dear }, "stress", "Implied volatility rose more than such a fall in the Nasdaq 100 usually brings."],
  [{ ...rise, "tide.net": -4e7, "tide.year": 0.3 }, "rise-unpaid", "The Nasdaq 100 rose while option premium leaned the other way."], [{ ...rise, "tide.net": -4e6, "tide.year": 0.3, "tide.size": 0.1 }, "rise-unpaid", "The Nasdaq 100 rose, and option premium hardly followed."], [{ ...rise, "tide.net": 4e6, "tide.year": 0.3 }, "rise-unpaid", "The Nasdaq 100 rose, and option premium hardly followed."],
  [{ ...rise, "tide.net": 4e8, "tide.year": 0.95 }, "premium-with", "Option premium went with the rise, harder than on nine days in ten."], [{ ...fall, "tide.net": -4e8, "tide.year": 0.05 }, "premium-with", "Option premium went with the fall, harder than on nine days in ten."],
  [{ ...fall, ...short }, "short-gamma", "SPY fell further than usual, with dealers short gamma at both closes."], [book(4e9, 4e9), "pinned", "The Nasdaq 100 barely moved, with dealers long SPY gamma at both closes."],
];
const phraseBattery = (M) => PHRASES.map(([over, code, want]) => { const d = mini(over), t = M.heldThemes(d).find((x) => x.code === code), said = t ? M.thesisOf(t, M.marketReader(d)) : code + " does not hold"; return said === want ? null : said + " and not " + want; }).filter(Boolean);
{
  const bad = phraseBattery(T);
  ok(!bad.length, "A WORD CLAIMS NO MORE THAN ITS LINE: " + bad.join("; "));
  checks += PHRASES.length;
}
const DUETS = [
  [{ ...broad, ...calm }, "The Nasdaq 100 rose with most stocks, and implied volatility fell more than usual."],
  [{ ...fall, ...some, "tide.net": 9e7, "tide.year": 0.8, ...dear }, "The Nasdaq 100 fell while option premium leaned bullish, and implied volatility rose more than usual."],
  [{ ...fall, "breadth.up": 0.48, "breadth.down": 0.5, "tide.net": 9e7, "tide.year": 0.8 }, "The Nasdaq 100 fell with only about half of stocks, and option premium leaned bullish."],
  [{ ...rise, "breadth.up": 0.4, "breadth.down": 0.59, "tide.net": 1e7, "tide.year": 0.3 }, "The Nasdaq 100 rose while most stocks did not, and option premium hardly followed."],
  [{ ...broad, "tide.net": 1e7, "tide.year": 0.3 }, "The Nasdaq 100 rose with most stocks, but option premium hardly followed."],
  [{ ...rise, "breadth.up": 0.5, "breadth.down": 0.49, "tide.net": -4e7, "tide.year": 0.3 }, "The Nasdaq 100 rose with only about half of stocks, and option premium leaned the other way."],
  [{ ...fall, ...short, "breadth.up": 0.46, "breadth.down": 0.53, "tide.net": -4e7, "tide.year": 0.4 }, "SPY fell further than usual with dealers short gamma, though only about half of stocks fell."],
  [{ ...book(3e9, 3e9, 1), "tide.year": 0.9, "tide.net": 3e8 }, "The Nasdaq 100 barely moved with dealers long gamma, though option premium leaned bullish."],
  [{ ...fall, ...some, ...short, "tide.net": -4e8, "tide.year": 0.05 }, "SPY fell further than usual with dealers short gamma, and option premium leaned hard the same way."],
  [{ ...fall, ...dear, "breadth.up": 0.43, "breadth.down": 0.56, "tide.net": -4e8, "tide.year": 0.05 }, "Option premium leaned hard with the Nasdaq 100's fall, and implied volatility rose more than usual."],
  [{ ...fall, ...short, "index.spyDay": 0.02, "tide.net": -4e8, "tide.year": 0.05 }, null],
  [{ ...broad, ...turn(0.03, -9e7, -0.06, 0.1) }, null],
  [{ "tide.year": 0.05, "tide.net": -4e8, "tide.run": -4e8, "tide.runTimes": 2, "tide.range": 0.02 }, null],
  [{ ...broad }, null],
];
function duetBattery(M) {
  const bad = DUETS.map(([over, want]) => { const d = mini(over), g = M.marketReader(d), got = M.duetOf(M.heldThemes(d, g), g); return (got && got.raw) === want ? null : JSON.stringify(got && got.raw) + " is not " + JSON.stringify(want); }).filter(Boolean);
  for (const slot of ["night", "close"]) {
    const g = M.marketReader(mini({}, { slot })), all = M.THEMES.flatMap((t) => [1, -1].flatMap((way) => [true, false].map((low) => ({ code: t.code, kinds: t.kinds, ids: [], hit: { way, low } }))));
    for (const a of all) for (const b of all) { const got = a.code !== b.code ? M.duetOf([a, b], g) : null; if (got && words(got.raw) > 18) bad.push("A CLAIM OF TWO PATTERNS HAS EIGHTEEN WORDS AT MOST: " + got.raw); if (got && a.kinds[0] === b.kinds[0]) bad.push("two patterns of one packet make a claim: " + got.raw); }
  }
  return bad;
}
{
  const bad = duetBattery(T);
  ok(!bad.length, "TWO PATTERNS OF TWO PACKETS MAKE ONE CLAIM, AND NO OTHER PAIR DOES: " + bad.slice(0, 6).join("; "));
  checks += DUETS.length - 1;
}

const CLASHES = [
  ["premium-against", "broad-rise", { ...rise, "tide.net": -4e7, "tide.year": 0.5 }, [{ "tide.net": 4e7 }, { "tide.year": 0.51 }, { "tide.size": 0.19 }, { "index.times": 0.349 }]],
  ["breadth-against", "relief", { ...rise, "breadth.up": 0.48, "breadth.down": 0.51 }, [{ "breadth.up": 0.481 }, { "index.times": 0.349 }]],
  ["breadth-against", "stress", { ...fall, "breadth.up": 0.52, "breadth.down": 0.47 }, [{ "breadth.up": 0.519 }]],
  ["vol-against", "broad-rise", { ...rise, "vol.median": 0.3 }, [{ "vol.median": 0.29 }, { "vol.median": -0.3 }]],
  ["vol-stirs", "pinned", { "vol.median": 0.3, "vol.up": 0.6 }, [{ "vol.median": 0.29 }, { "vol.up": 0.599 }, { "index.times": 0.35 }]],
  ["five-names", "broad-fall", { ...fall, "breadth.leadDay": -0.01, "breadth.fivePlace": 0.9 }, [{ "breadth.fivePlace": 0.899 }, { "breadth.leadDay": 0.01 }, { "breadth.fiveChance": null }, { "index.times": 0.349 }]],
  ["sector-turn", "broad-rise", { ...rise, ...turn(0.005, -3e7, -0.04, 0.2) }, [{ places: { "sectors.turnLean": 0.21 } }, { "sectors.turnDay": 0.0049 }, { "sectors.turnNet": 3e7 }]],
  ["side-held", "broad-fall", { ...fall, "index.times": 0.7, "sectors.bestDay": 0.005, ...at("sectors.ahead", 0.8) }, [at("sectors.ahead", 0.79), { "sectors.bestDay": 0.0049 }, { "sectors.bestDay": -0.006 }, { "index.times": 0.699 }]],
  ["side-held", "broad-rise", { ...rise, "sectors.worstDay": -0.005, ...at("sectors.behind", 0.8) }, [at("sectors.behind", 0.79), { "sectors.worstDay": -0.0049 }, { "sectors.worstDay": 0.006 }]],
  ["premium-leans", "rotation", { "tide.net": -3e8, "tide.year": 0.25 }, [{ "tide.year": 0.251 }, { "tide.net": 3e8 }]],
  ["premium-leans", "pinned", { "tide.net": 3e8, "tide.year": 0.75 }, [{ "tide.year": 0.749 }, { "tide.net": -3e8 }]],
  ["premium-whole", "sector-against", { ...rise, "tide.net": 9e7, "tide.year": 0.5 }, [{ "tide.year": 0.499 }, { "tide.net": -9e7 }, { "index.times": 0.349 }]],
  ["fund-against", "broad-rise", { ...rise, "funds.spySum": -2e10, "funds.spyPlace": 0.1 }, [{ "funds.spyPlace": 0.101 }, { "funds.spySum": 2e10 }, { "index.times": 0.349 }, { grades: { "funds.spyPlace": 1 } }, { grades: { "funds.spySum": 1 } }, { "funds.spySum": 2e10, "funds.spyPlace": 0.95 }]],
  ["fund-against", "broad-fall", { ...fall, "funds.qqqSum": 6e9, "funds.qqqPlace": 0.9 }, [{ "funds.qqqPlace": 0.899 }, { "funds.qqqSum": -6e9 }, { "funds.spySum": -2e10, "funds.spyPlace": 0.01 }]],
  ["month-louder", "relief", { "vol.premium": -5 }, [{ "vol.premium": -4.9 }]],
  ["tide-turned", "broad-rise", { ...rise, "tide.range": 0.12, "tide.runTimes": 0.6 }, [{ "tide.range": 0.13 }, { "tide.runTimes": 0.59 }]],
  ["gamma-loud", "rotation", book(-2e9, -1e9), [{ "dealers.spyGamma": 2e9 }, { "dealers.spyBefore": 1e9 }, { "index.times": 0.35 }]],
];
const SAME = [["premium-against", { ...rise, "tide.net": -4e7, "tide.year": 0.3 }, "rise-unpaid"], ["premium-against", { ...fall, "tide.net": 9e7, "tide.year": 0.8 }, "fall-bought"], ["breadth-against", { ...rise, "breadth.up": 0.46, "breadth.down": 0.53 }, "narrow-rise"], ["breadth-against", { ...fall, "breadth.up": 0.56, "breadth.down": 0.43 }, "narrow-fall"], ["vol-against", { ...rise, "vol.median": 0.9 }, "vol-with-rise"], ["vol-stirs", { "vol.median": 1.3, "vol.up": 0.8 }, "vol-alone"], ["five-names", { ...rise, "breadth.fivePlace": 0.95 }, "one-name"], ["sector-turn", { ...rise, ...turn(0.02, -9e7, -0.06, 0.1) }, "sector-against"], ["side-held", { ...rise, "sectors.worstDay": -0.02, ...at("sectors.behind", 0.9) }, "rotation"], ["tide-turned", { ...fall, "tide.range": 0.95, "tide.runTimes": 1 }, "fall-bought"]];
const CONTEXT = [["month-louder", { "vol.premium": -15 }, ["rotation", "sector-against", "broad-rise", "stress"]], ["premium-leans", { "tide.net": -3e8, "tide.year": 0.1 }, ["quiet", "premium-alone", "broad-rise"]], ["premium-whole", { ...rise, "tide.net": 9e7, "tide.year": 0.9 }, ["broad-rise", "premium-with", "relief"]]];
function clashBattery(M) {
  const bad = [], against = (over, code) => M.heldTensions(mini(over), [code]);
  for (const [code, theme, holds, breaks] of CLASHES) {
    if (!against(holds, theme).some((t) => t.code === code && !t.said)) bad.push(code + " does not hold at its line under " + theme);
    for (const b of breaks) if (against({ ...holds, ...b }, theme).some((t) => t.code === code)) bad.push(code + " still holds with " + JSON.stringify(b));
  }
  for (const [code, over, theme] of SAME) { const t = against(over, theme).find((x) => x.code === code); if (!t || !t.said) bad.push(code + " is not known to be what " + theme + " already says"); }
  const both = M.heldTensions(mini({ ...broad, "tide.net": -4e7, "tide.year": 0.3 }), ["broad-rise", "rise-unpaid"]).find((t) => t.code === "premium-against");
  if (!both || !both.said) bad.push("A CLAIM OF TWO PATTERNS HAS SAID WHAT BOTH OF THEM SAY");
  for (const [code, over, themes] of CONTEXT) for (const theme of themes) if (against(over, theme).some((t) => t.code === code)) bad.push(code + " is said to disagree with " + theme);
  return bad;
}
{
  const bad = clashBattery(T);
  ok(!bad.length, "EACH DISAGREEMENT'S LINE FROM BOTH SIDES, AND WHAT THE CLAIM ALREADY SAYS: " + bad.join("; "));
  checks += CLASHES.reduce((n, l) => n + 1 + l[3].length, 0) + SAME.length + CONTEXT.reduce((n, l) => n + l[2].length, 0);
  eq([...new Set(CLASHES.map((l) => l[0]))].sort(), T.TENSIONS.map((t) => t.code).sort(), "every disagreement is held to its lines");
}

const OPPOSED = [["plain-rise", "broad-rise"], ["plain-rise", "half-rise"], ["plain-rise", "narrow-rise"], ["plain-fall", "broad-fall"], ["plain-fall", "half-fall"], ["plain-fall", "narrow-fall"], ["plain-rise", "quiet"], ["plain-fall", "rotation"], ["half-rise", "broad-rise"], ["half-rise", "narrow-rise"], ["half-rise", "half-fall"], ["half-fall", "broad-fall"], ["half-fall", "narrow-fall"], ["half-rise", "quiet"], ["half-fall", "pinned"], ["broad-rise", "broad-fall"], ["broad-rise", "narrow-rise"], ["broad-fall", "narrow-fall"], ["narrow-rise", "narrow-fall"], ["rise-unpaid", "fall-bought"], ["rise-unpaid", "premium-with"], ["fall-bought", "premium-with"], ["premium-alone", "premium-with"], ["premium-alone", "rise-unpaid"], ["vol-with-rise", "relief"], ["vol-with-rise", "calm-fall"], ["calm-fall", "stress"], ["relief", "stress"], ["vol-alone", "relief"], ["vol-alone", "stress"], ["pinned", "short-gamma"], ["quiet", "vol-alone"], ["quiet", "premium-alone"], ["quiet", "broad-rise"], ["quiet", "broad-fall"], ["quiet", "stress"], ["quiet", "relief"], ["pinned", "broad-rise"], ["pinned", "stress"], ["event-ahead", "premium-with"], ["rotation", "stress"], ["one-name", "broad-rise"], ["one-name", "broad-fall"]];
const RANKS = [
  [{ ...fall, ...dear, ...turn(0.019, -9e7, -0.09, 0.05), places: { "vol.extra": 0.95, "sectors.turnLean": 0.05 } }, ["stress", "sector-against"]],
  [{ ...rise, ...calm, "sectors.best": "Energy", ...turn(0.031, -9e7, -0.09, 0.02), places: { "vol.extra": 0.15, "sectors.turnLean": 0.02 } }, ["sector-against", "relief"]],
];
const LED = [
  [{ ...fall, "sectors.worst": "Energy", ...turn(-0.02, 9e7, 0.05, 0.9) }, "{{sectors.turn}} led the fall, and its option premium leaned the other way."],
  [{ ...fall, "sectors.worst": "Energy", ...turn(-0.0139, 9e7, 0.05, 0.9) }, "{{sectors.turn}} stocks fell, and their option premium leaned the other way."],
  [{ ...rise, "sectors.best": "Energy", ...turn(0.0139, -9e7, -0.05, 0.1) }, "{{sectors.turn}} stocks rose, and their option premium leaned the other way."],
  [{ "index.day": -0.0004, "index.times": 0.04, "sectors.worst": "Energy", ...turn(-0.02, 9e7, 0.05, 0.9) }, "{{sectors.turn}} stocks fell, and their option premium leaned the other way."],
];
function rankBattery(M) {
  const bad = [];
  for (const [over, want] of RANKS) { const got = codes(mini(over), M).filter((c) => want.includes(c)); if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(got.join(" before ") + ", not " + want.join(" before ")); }
  for (const [over, want] of LED) { const d = mini(over), g = M.marketReader(d), t = M.heldThemes(d, g).find((x) => x.code === "sector-against"), got = t ? M.thesisOf(t, g) : null; if (got !== want) bad.push(JSON.stringify(got) + " is not " + JSON.stringify(want)); }
  return bad;
}
{
  const bad = rankBattery(T);
  ok(!bad.length, "A SECTOR LEADS A DAY ONLY WHEN IT WENT AT LEAST AS FAR AS THE INDEX, and nothing leads a day that did not move: " + bad.join("; "));
  checks += RANKS.length + LED.length - 1;
}

const pick = (rand, xs) => xs[Math.floor(rand() * xs.length)];
function fundsOf(rand) {
  const own = {};
  for (const k of ["spy", "qqq", "iwm"]) if (rand() < 0.8) { const p = rand(); Object.assign(own, { ["funds." + k + "Sum"]: Math.round((rand() < 0.85 ? Math.sign(p - 0.5) : -Math.sign(p - 0.5)) * (1e8 + rand() * 3e10)), ["funds." + k + "Place"]: p, ["funds." + k + "To"]: "Thursday" }); }
  return own;
}
const RATE_KEYS = ["note", "bond", "crude", "gold", "euro", "yen"];
function randomMini(rand) {
  const slot = pick(rand, ["night", "night", "close", "mid"]), day = (rand() - 0.5) * 0.05, up = 0.1 + rand() * 0.8, iv = (rand() - 0.5) * 5, ivUp = iv > 0 ? 0.5 + rand() * 0.48 : 0.5 - rand() * 0.48, year = rand(), net = Math.round((year - 0.45) * 6e8), hi = rand() * 0.04, lo = -rand() * 0.03, gamma = (rand() - 0.5) * 8e9, turn_ = (rand() - 0.5) * 0.05, spy = day * (0.4 + rand() * 0.8);
  const best = pick(rand, ["Energy", "Communication Services"]), worst = pick(rand, ["Utilities", "Consumer Defensive"]), range = rand(), run = (range < 0.5 ? -1 : 1) * rand() * 7e8, list = (rand() < 0.7 ? 1 : -1) * day, mean = (rand() < 0.8 ? 1 : -1) * day, lean = -Math.sign(turn_) * (0.03 + rand() * 0.1), wide = rand(), closed = slot !== "mid";
  return mini({
    "index.day": day, "index.times": Math.abs(day) / 0.011, "index.month": Math.abs(day) / 0.013, "index.spyDay": spy, "index.spyTimes": Math.abs(spy) / 0.009, "index.spyMonth": Math.abs(spy) / (0.006 + rand() * 0.01), "index.since": slot === "night" && rand() < 0.2 ? "its largest " + (day > 0 ? "rise" : "fall") + " since Nov 12" : null, "index.smallDay": spy + (rand() - 0.5) * 0.02, "index.sizeGap": (rand() - 0.5) * 4, "index.sizeTimes": rand() * 3,
    "breadth.up": up, "breadth.down": 1 - up, "breadth.equal": rand() < 0.1 ? 0.0002 : mean * 0.7, "breadth.cap": list * 1.1, "breadth.wider": closed ? wide : null, "breadth.since": slot === "night" && rand() < 0.2 ? "the most since Nov 12" : null, "breadth.five": 0.2 + rand() * 0.7, "breadth.leadShare": rand() * 0.6, "breadth.leadDay": list * 3, "breadth.fivePlace": slot === "night" ? rand() : null, "breadth.leadPlace": slot === "night" ? rand() : null,
    "tide.net": net, "tide.year": year, "tide.size": rand(), "tide.since": rand() < 0.15 ? (year < 0.5 ? "its lowest since Nov 12" : "its highest since Nov 12") : null, "tide.agree": 0.5 + rand() * 0.4, "tide.range": range, "tide.run": run, "tide.runTimes": Math.abs(run) / 2.6e8, "tide.low": net - range * 3e8 - 1e6, "tide.high": net + (1 - range) * 3e8 + 1e6,
    ...fundsOf(rand), "vol.median": iv, "vol.up": ivUp, "vol.down": 1 - ivUp, "vol.usual": closed && rand() < 0.8 ? -60 * day : null, "vol.extra": closed ? iv + 60 * day : null, "vol.premium": (rand() - 0.6) * 20, "vol.slope": (rand() - 0.2) * 4,
    ...(rand() < 0.7 ? { "dealers.spyGamma": gamma, "dealers.spyBefore": gamma * (rand() * 1.4 - 0.2), "dealers.spyFlip": 480 + rand() * 40, "dealers.spyGap": (gamma > 0 ? 1 : -1) * rand() * 3 } : {}), ...(rand() < 0.7 ? { "dealers.expiry": "Friday, Jan 15", "dealers.roll": rand() * 0.4 } : {}),
    "sectors.best": best, "sectors.bestDay": hi, "sectors.worst": worst, "sectors.worstDay": lo, "sectors.spread": 100 * (hi - lo), "sectors.wider": closed ? rand() : null, ...(rand() < 0.6 ? { "sectors.turn": pick(rand, [best, worst, "Industrials"]), "sectors.turnDay": turn_, "sectors.turnNet": Math.sign(lean) * (1e6 + rand() * 3e8), "sectors.turnLean": lean, "sectors.turnSame": 0.4 + rand() * 0.5 } : {}),
    ...Object.fromEntries(RATE_KEYS.flatMap((k) => (rand() < 0.8 ? [["rates." + k, (rand() - 0.5) * 0.04], ["rates." + k + "Times", rand() * 2.4]] : []))),
    ...(rand() < 0.6 ? { "groups.lead": "SYA101, SYB202 and SYC303", "groups.leadDay": (rand() - 0.5) * 0.2, "groups.leadTimes": rand() * 3 } : {}), ...(rand() < 0.5 ? { "flagged.five": rand(), "flagged.lead": "SYA101" } : {}), ...(rand() < 0.4 ? { "boards.turned": rand() } : {}),
    ...(rand() < 0.2 ? { "calendar.release": null, "calendar.releaseAt": null, "calendar.releaseIn": null } : { "calendar.releaseIn": 1 + Math.floor(rand() * 5) }), ...(rand() < 0.6 ? { "calendar.report": "SYD404", "calendar.reportAt": "Tuesday, before the open", "calendar.reportMove": rand() * 0.15 } : {}),
    ...(slot === "night" ? {} : { grades: { "dealers.spyGamma": 1, "dealers.spyBefore": 1 } }),
    places: { "vol.extra": rand(), "sectors.spread": rand(), "sectors.ahead": rand(), "sectors.behind": rand(), "sectors.turnLean": rand(), ...(rand() < 0.5 ? { "flagged.five": rand(), "boards.turned": rand() } : {}) },
  }, { slot });
}

const SWEEP = 2500;
{
  const rand = mulberry32(7), seen = new Map(), against = new Set();
  for (let i = 0; i < SWEEP; i++) {
    const d = randomMini(rand), held = codes(d);
    held.forEach((c) => seen.set(c, (seen.get(c) || 0) + 1));
    for (const [a, b] of OPPOSED) if (held.includes(a) && held.includes(b)) against.add(a + " with " + b);
    if (d.slot === "mid") for (const c of ["quiet", "pinned", "rotation", "premium-alone", "vol-alone", "event-ahead", "one-name", "premium-ran", "relief", "stress"]) if (held.includes(c)) against.add(c + " at mid-session");
  }
  eq([...against], [], "OPPOSITE PATTERNS NEVER HOLD TOGETHER, and none that needs a finished session holds at eight in the evening");
  ok(T.THEME_CODES.filter((c) => !seen.has(c)).length <= 1, "the sweep reaches the patterns: " + T.THEME_CODES.filter((c) => !seen.has(c)).join(", "));
  checks += OPPOSED.length;
}

const NOTHING = "The Nasdaq 100 made a small move, and nothing else stood out.", plainDay = { "index.day": 0.006, "index.times": 0.55, "index.spyTimes": 0.6, "breadth.up": 0.55, "breadth.down": 0.44, "vol.median": 0.1 };
const BARE = [
  [{ "tide.year": 0.95 }, {}, "No single story: net option premium closed at +$40.0M, the 95th percentile of its year."], [{ "tide.year": 0.76 }, {}, "No single story: net option premium closed at +$40.0M, the 76th percentile of its year."],
  [{ "sectors.spread": 2.9, places: { "sectors.spread": 0.93 }, "index.times": 0.3, "index.spyTimes": 0.9, "sectors.bestDay": 0.004 }, {}, "No single story: sectors parted by 2.9 points while the Nasdaq 100 barely moved."],
  [{ "breadth.up": 0.68, "breadth.down": 0.31, "index.times": 0.34 }, {}, "No single story: 68% of stocks rose."], [{ "breadth.up": 0.31, "breadth.down": 0.68, "index.day": -0.006, "index.times": 0.34 }, {}, "No single story: 68% of stocks fell."],
  [{ "vol.median": -1, "vol.up": 0.3, "vol.down": 0.65, places: { "vol.extra": 0.02 } }, {}, "No single story: implied volatility fell at 65% of stocks."],
  [{ "rates.crude": -0.041, "rates.crudeTimes": 2.4 }, {}, "No single story: crude fell 4.1%, 2.4x its usual day."],
  [{ "tide.year": 0.74, "breadth.up": 0.6, "breadth.down": 0.39, "index.times": 0.5, "funds.spySum": -2e10, "funds.spyPlace": 0.3 }, {}, NOTHING], [{}, { slot: "close" }, NOTHING],
  [{ "index.spyTimes": 1.2, "tide.year": 0.7, "tide.net": 9e7 }, {}, "No single story: net option premium closed at +$90.0M, the 70th percentile of its year."],
  [{ "breadth.up": 0.6, "breadth.down": 0.39 }, { slot: "mid" }, "No single story yet: 60% of the 117 names read live rose."],
];
BARE.push([{ "funds.spySum": -2e10, "funds.spyPlace": 0.19 }, {}, "No single story: SPY lost $20.0B to redemptions in four weeks."], [{ "breadth.up": 0.66, "breadth.down": 0.33, "index.times": 0.34 }, {}, "No single story: 66% of stocks rose."], [{ "tide.year": 0.24, "tide.net": 4e7 }, {}, "No single story: net option premium closed at +$40.0M, the 24th percentile of its year."]);
const bareOf = (M) => BARE.map(([over, opt]) => { try { return M.marketFallback(mini({ ...plainDay, ...over }, opt)).thesis.text; } catch (e) { return "threw " + e.message; } });
const bodyOf = (text) => text.replace(/[+\u2212-]/g, "");
const EXTRA = [
  { ...broad, "tide.net": -4e7, "tide.low": -4e7, "tide.high": 6e7, "tide.range": 0, "tide.run": -1e8, "tide.runTimes": 0.7 }, { "tide.net": -4e7, "tide.low": -4e7, "tide.high": 2e6, "tide.range": 0, "tide.run": -4.2e7, "tide.runTimes": 0.7 },
  { ...fall, ...some, ...short, "tide.net": -4e7, "tide.year": 0.4 }, { ...rise, "breadth.up": 0.49, "breadth.down": 0.5, "sectors.best": "Energy", ...turn(0.03, -9e7, -0.06, 0.05) },
];
function sayBattery(MR, sweeps = SWEEP, once = false) {
  const bad = [], rand = mulberry32(99), need = (c, m) => { if (!c && bad.length < 12) bad.push(m); };
  for (let i = -EXTRA.length; i < sweeps + worlds.length && !(once && bad.length); i++) {
    const d = i < 0 ? mini(EXTRA[i + EXTRA.length]) : i < worlds.length ? worlds[i].d : randomMini(rand), index = marketIndex(d), g = T.marketReader(d);
    let r = null;
    try { r = MR.marketFallback(d); } catch (e) { need(false, "throws: " + e.message); continue; }
    const items = [r.thesis, ...r.points, r.tension, ...r.watch].filter(Boolean), told = [...r.points, r.tension].filter((x) => x && !x.none), here = " in " + JSON.stringify(R.readingText(r)).slice(0, 260);
    need(r.by === "code" && r.points.length === 3 && r.watch.length <= 2, "three points and at most two to watch: " + r.points.length + " and " + r.watch.length + JSON.stringify(R.readingText(r)));
    need(words(r.thesis.text) <= (r.thesis.also || !r.thesis.theme ? 18 : 14), "a claim of one pattern has fourteen words, of two eighteen: " + r.thesis.text);
    for (const x of items) {
      need(!/\{\{|\}\}|undefined|null|NaN|\u2014/.test(x.text), "a hole in " + x.text);
      need(sentencesOf(x.text).length <= 2 && sentencesOf(x.text).every((s) => words(s) <= (x === r.thesis ? 18 : 14) && /^[A-Z0-9+\u2212$<]/.test(s) && /[.]$/.test(s)), "short whole sentences: " + x.text);
      need(x.cut === undefined || (x.text[x.cut - 1] === "." && x.text[x.cut] === " "), "the cut falls between two sentences: " + x.text);
      for (const [a, b, id] of x.marks) { const f = index.get(id), said = x.text.slice(a, b); need(f && x.cites.includes(id) && (said.toLowerCase() === f.display.toLowerCase() || bodyOf(f.display).startsWith(bodyOf(said)) && said.length > 0), "a mark that is not its figure: " + id + " " + said + " / " + (f && f.display)); }
      for (const [a, b, id] of x.marks) { const f = index.get(id), before = /\b(rose|gained|climbed|fell|lost|added)( only)? $/.exec(x.text.slice(0, a)); if (before && typeof f.v === "number" && ["move", "usd", "points"].includes(f.unit) && !/^(?:Gamma|Before)$/.test(id)) need(/rose|gained|climbed|added/.test(before[1]) === f.v > 0 || /high|low/.test(id), "A FIGURE GOES THE WAY ITS VERB SAYS: " + before[1] + " " + f.display + here); }
      for (const id of x.cites) need(r.facts[id] && r.facts[id].display === index.get(id).display, "a cited figure is stored with the reading: " + id);
      if (d.slot === "mid") for (const s of sentencesOf(x.text)) if (/\b(?:closed|finished|ended|the close)\b/.test(s)) need(false, "a session that still runs has not closed: " + s);
    }
    for (const x of told) { need(x.pic !== null || x.cites.every((id) => id.startsWith("boards.")), "a point without a picture: " + x.text); need(x.pic === null || x.cites.every((id) => R.covers(x.pic, id)), "THE PICTURE BESIDE A POINT HOLDS EVERY FIGURE OF IT: " + x.pic + " for " + x.cites.filter((id) => !R.covers(x.pic, id)).join(" ") + here); }
    const pics = r.points.map((x) => x.pic).filter(Boolean), other = r.tension && !r.tension.none ? r.tension.pic : null;
    need(new Set(pics).size === pics.length, "one subject a point: " + pics.join(" ") + here);
    need(!other || !pics.includes(other) || !T.heldTensions(d, [r.thesis.theme, r.thesis.also].filter(Boolean)).some((x) => !x.said && !pics.includes(R.pictureOf(x.ids[0])) && !x.ids.some((id) => r.points.some((p) => p.cites.includes(id)))), "the objection takes a picture of its own where one is free: " + other + here);
    const figures = told.concat(r.watch).flatMap((x) => [...new Set(x.marks.map((m) => m[2]))]).filter((id) => id !== "breadth.n" && typeof index.get(id).v === "number");
    need(new Set(figures).size === figures.length, "a figure is said once: " + figures.filter((id, k) => figures.indexOf(id) !== k).join(" ") + here);
    const shownAs = told.flatMap((x) => [...new Set(x.marks.map((m) => m[2]).filter((id) => /^(?:tide\.(?:net|low|high)|sectors\.(?:best|worst|turn)Day)$/.test(id)).map((id) => id.split(".")[0] + " " + index.get(id).display))]);
    need(new Set(shownAs).size === shownAs.length, "A FIGURE IS PRINTED ONCE, under whichever name: " + shownAs.join(", ") + here);
    const prose = R.readingText(r).join(" "), sided = [...prose.matchAll(/\ball the value (gained|lost)\b|\bThe (rise|fall) leaned on\b/g)].map((m) => ((m[1] || m[2]) === "gained" || m[2] === "rise" ? 1 : -1));
    need(sided.every((s) => s === Math.sign(g.v("breadth.leadDay")) && s === Math.sign(g.v("index.day"))), "A GAIN IS A GAIN OF THE LIST ITSELF, on the side of the day" + here);
    const ran = /Net option premium (?:fell|climbed) from (?!.*into the close)/.test(prose) ? g.v(g.v("tide.run") < 0 ? "tide.high" : "tide.low") : null;
    need(ran === null || r.thesis.theme === "premium-ran" || Math.abs(ran) >= 0.1 * Math.abs(g.v("tide.net")), "a run that began at next to nothing" + here);
    need(!/\bSuch a (?:rise|fall)\b/.test(prose) || Math.abs(g.v("index.day")) >= 0.0025, "A DAY THAT HARDLY MOVED BRINGS NO USUAL CHANGE" + here);
    need(d.slot === "night" ? !/live/.test(prose) : !/\b(?:of|most) stocks\b|\baverage stock\b/.test(prose) && (!/% of those names/.test(prose) || prose.indexOf("% of the 117 names read live") >= 0 && prose.indexOf("% of the 117 names read live") < prose.indexOf("% of those names")) && (prose.match(/117 names read live/g) || []).length <= 1, "A LIVE READING SAYS HOW MANY NAMES IT READ, a night's speaks of stocks" + here);
    need(!/(?<!100, |100 is |100 was )\b[Tt]he index\b/.test(prose.replace(/against the index|with the index/g, "")) && !/\bQQQ\b(?! (?:lost|added))/.test(prose), "THE CLAIM NAMES ITS INDEX, one name in every slot" + here);
    need(!/\bcauses?|adds to|damps|because\b/.test(prose), "no cause is claimed" + here);
    need(!/ small majority /.test(r.thesis.text) || (Math.max(g.v("breadth.up"), g.v("breadth.down")) > 0.55 && Math.max(g.v("breadth.up"), g.v("breadth.down")) < 0.65), "A SMALL MAJORITY IS ONE" + here);
    need(!/nothing else stood out/.test(r.thesis.text) || (d.slot !== "mid" && g.v("index.times") < 0.7 && (g.v("index.spyTimes") ?? 0) < 1 && Math.abs(g.v("tide.year") - 0.5) < 0.25 && Math.abs(g.v("vol.median")) < 1 && Math.max(g.v("breadth.up"), g.v("breadth.down")) < 0.65), "nothing else stood out, and something did" + here);
    need(!/barely moved/.test(prose) || g.v("index.times") < 0.35, "BARELY MOVED IS UNDER A THIRD OF A USUAL DAY: " + g.v("index.times") + here);
    need(!/little changed/.test(prose) || Math.abs(g.v("index.day")) < 0.0025, "LITTLE CHANGED IS UNDER A QUARTER OF A PERCENT: " + g.v("index.day") + here);
    need(Math.abs(g.v("index.day")) >= 0.0025 || !/Nasdaq 100 (?:rose|fell|gained|lost)\b/.test(prose), "and such a day neither rose nor fell: " + g.v("index.day") + here);
    const went = g.v("breadth." + (g.v("index.day") > 0 ? "up" : "down"));
    need(!/\babout half\b/.test(r.thesis.text) || (went >= 0.45 && went <= 0.55), "ABOUT HALF IS WITHIN FIVE POINTS OF HALF: " + went + here);
    need(g.v("index.day") === null || told.some((x) => x.cites.includes("index.day")) || r.thesis.cites.includes("index.day") && /\{\{|%/.test(r.thesis.text), "the day itself is told" + here);
    if (r.thesis.also) { const t = T.heldThemes(d).find((x) => x.code === r.thesis.also); const want = T.duetOf(T.heldThemes(d), g).order.map((c) => R.TELL[R.PROOF[c]](g, { proof: true }).pic); need(JSON.stringify(r.points.slice(0, 2).map((p) => p.pic)) === JSON.stringify(want) && t.ids.every((id) => r.thesis.cites.includes(id)), "A CLAIM OF TWO PATTERNS PROVES BOTH, in the order it names them" + here); }
    if (r.thesis.theme) {
      const t = T.heldThemes(d)[0], all = T.heldTensions(d, [t.code, r.thesis.also].filter(Boolean)), open = all.filter((x) => !x.said);
      need(r.thesis.theme === t.code && t.ids.every((id) => r.thesis.cites.includes(id)), "the thesis is the strongest pattern and cites what holds it");
      need(new Set(t.ids.map((id) => id.split(".")[0])).size >= 2, t.code + " rests on one packet");
      need(r.thesis.also || r.points[0].pic === R.TELL[R.PROOF[t.code]](g, { proof: true }).pic, "the first point proves the claim" + here);
      need(!(r.tension && r.tension.none) || !T.heldTensions(d, []).some((x) => !x.context), "NOTHING DISAGREES ONLY WHEN NO DISAGREEMENT HOLDS: " + T.heldTensions(d, []).map((x) => x.code).join(" ") + here);
      need(!r.tension || r.tension.none || open.some((x) => x.code === r.tension.code), "an objection that the claim already says" + here);
      need(r.tension || all.length > 0, "a claim nothing argues with says so" + here);
      need(r.tension || open.every((x) => x.ids.some((id) => r.points.some((p) => p.cites.includes(id)) || /^(?:tide\.(?:low|high)|sectors\.(?:best|worst|turn)Day)$/.test(id))), "A DISAGREEMENT THAT HOLDS IS TOLD SOMEWHERE: " + open.map((x) => x.code).join(" ") + here);
    } else need(T.heldThemes(d).length === 0 && r.tension === null && (/^No single story(?: yet)?: .*(?:\d|barely moved)/.test(r.thesis.text) || r.thesis.text === NOTHING), "WITH NO PATTERN THE HEADLINE IS A MEASURED FACT: " + r.thesis.text);
    need(JSON.stringify(r).length <= R.MARKET_READING.capBytes, "a reading fits its row: " + JSON.stringify(r).length);
  }
  return bad;
}
{
  const bad = sayBattery(R);
  ok(!bad.length, "THE SITE'S OWN READING over " + (SWEEP + 8) + " markets: " + bad.join("\n    "));
  checks += SWEEP;
  eq(bareOf(R), BARE.map((b) => b[2]), "NO PATTERN: the headline is the fact furthest from its yardstick, and a small day is called small only when nothing else stood out");
}

const five = { "breadth.five": 0.46, "breadth.fiveChance": 0.33, "breadth.fivePlace": 0.98, "breadth.leadShare": 0.18, "breadth.leadDay": 0.12 };
const EXAMPLES = [
  ["how wide a day was, against its own year", { ...broad, "breadth.since": "the most since Nov 5" }, {}, { 1: "70% of stocks rose with the Nasdaq 100, the most since Nov 5. It gained 1.4%, and the average stock 0.1%." }],
  ["or its place in it", { ...broad, "breadth.wider": 0.91 }, {}, { 1: "70% of stocks rose, more than on 91% of days. The Nasdaq 100 gained 1.4%, and the average stock 0.1%." }],
  ["AND NOTHING OF AN ORDINARY ONE", { ...broad, "breadth.wider": 0.79 }, {}, { 1: "70% of stocks rose with the Nasdaq 100. It gained 1.4%, and the average stock 0.1%." }],
  ["a record of the index is told in its own point", { ...broad, "index.since": "its largest rise since Oct 12" }, {}, { 1: "70% of stocks rose with the Nasdaq 100. The average stock gained 0.1%.", 2: "The Nasdaq 100 rose 1.4%, its largest rise since Oct 12. SPY rose 1.0% and small companies 0.1%." }],
  ["a narrow rise, and no objection it has already made itself", { ...rise, "breadth.up": 0.4, "breadth.down": 0.59, "breadth.equal": -0.003 }, {}, { 0: "The Nasdaq 100 rose while most stocks did not.", 1: "Only 40% of stocks rose with the Nasdaq 100. It gained 1.4%, while the average stock lost 0.3%.", 4: null }],
  ["FIVE NAMES ARE SAID BESIDE WHAT CHANCE GIVES THEM", { ...broad, ...five, "breadth.leadPlace": 0.5 }, {}, { 4: "Five names made 46% of all the value gained, against 33% by chance." }],
  ["with the first of them where it stands out itself", { ...broad, ...five, "breadth.leadPlace": 0.93 }, {}, { 4: "Five names made 46% of all the value gained, against 33% by chance. SYA101 alone made 18%." }],
  ["and one name beside what chance gives the first", { ...rise, "breadth.up": 0.58, "breadth.down": 0.41, ...five, "breadth.leadPlace": 0.95, "breadth.leadShare": 0.4 }, {}, { 0: "The rise leaned on one name, SYA101.", 1: "SYA101 rose 12.0% and made 40% of all the value gained. By chance the first name makes 11%." }],
  ["FUND MONEY SAYS WHICH FOUR WEEKS, and its place among the year's own", { ...broad, "funds.spySum": -2.9e10, "funds.spyPlace": 0.03 }, {}, { 4: "SPY lost $29.0B to redemptions in the four weeks to Thursday. That is the 3rd percentile of its year." }],
  ["DEALER GAMMA AT BOTH CLOSES, the previous one with its figure", { ...fall, ...some, ...short, "tide.net": -4e7, "tide.year": 0.4 }, {}, { 0: "SPY fell further than usual, with dealers short gamma at both closes.", 1: "Each percent SPY moves brings $4.00B of hedging with it. At the previous close it was $2.00B.", 2: "The Nasdaq 100 fell 1.4%, 1.3x its usual day. SPY fell 2.0% while small companies rose 0.1%." }],
  ["on a day the index did not carry, five names are a point of their own", { ...five, "breadth.leadPlace": 0.5 }, {}, { 2: "Five names made 46% of all the value gained, against 33% by chance." }],
  ["A BOOK WITH NO EARLIER SIDE IS SAID WITH ITS FLIP", { "dealers.spyGamma": 4e9, "dealers.spyFlip": 500, "dealers.spyGap": 0.3 }, {}, { 2: "Each percent SPY moves brings $4.00B of hedging against it. SPY closed 0.3 usual days above the price where that changes." }],
  ["LONG GAMMA LEANS AGAINST A MOVE", { ...book(4e9, 2e9) }, {}, { 1: "Each percent SPY moves brings $4.00B of hedging against it. At the previous close it was $2.00B." }],
  ["WHAT MOVED OUTSIDE STOCKS, against its own usual day", { ...fall, "breadth.up": 0.3, "breadth.down": 0.69, "tide.net": -4e7, "tide.year": 0.4, "rates.note": -0.006, "rates.noteTimes": 2.1, "rates.gold": 0.012, "rates.goldTimes": 1.1 }, {}, { 2: "Outside stocks, ten-year notes fell 0.6%, 2.1x their usual day. Gold rose 1.2% and crude fell 0.4%." }],
  ["A MOVE UNDER A QUARTER OF A PERCENT IS NO MOVE", { "index.day": -0.001, "index.spyDay": 0.005, "index.spyTimes": 0.65, "index.smallDay": -0.003 }, {}, { 1: "The Nasdaq 100 was little changed at \u22120.1%. SPY rose 0.5% while small companies fell 0.3%." }],
  ["THE WIDEST GAP OF A YEAR IS CALLED SO", { places: { "sectors.spread": 1 }, "sectors.wider": 1, "sectors.bestDay": 0.031, "sectors.worstDay": -0.024 }, {}, { 1: "Energy led at +3.1%, and Utilities trailed at \u22122.4%. That is the widest gap in a year." }],
  ["and a wide one is given its place", { places: { "sectors.spread": 0.9 }, "sectors.wider": 0.9, "sectors.bestDay": 0.021, "sectors.worstDay": -0.014 }, {}, { 1: "Energy led at +2.1%, and Utilities trailed at \u22121.4%. That gap is wider than on 90% of days." }],
  ["A SECTOR'S PREMIUM IS SAID IN DOLLARS, never as a share of the other sectors'", { ...rise, "breadth.up": 0.58, "breadth.down": 0.41, "sectors.best": "Energy", ...turn(0.03, -9e7, -0.06, 0.05) }, {}, { 0: "Energy led the rise, and its option premium leaned the other way.", 1: "Energy stocks rose 3.0%, and the sector's net premium closed at \u2212$90.0M. The two share a sign on 70% of days." }],
  ["AN OBJECTION TAKES A PICTURE OF ITS OWN before a louder one that shares the proof's", { ...rise, "breadth.up": 0.58, "breadth.down": 0.41, ...turn(0.012, -9e7, -0.06, 0.02), "sectors.worstDay": -0.009, ...five, "breadth.fivePlace": 0.9, "breadth.leadPlace": 0.5, "tide.net": -4e7, "tide.year": 0.6, places: { "sectors.turnLean": 0.02, "sectors.behind": 1 } }, {}, { 0: "Energy stocks rose, and their option premium leaned the other way.", 4: "Five names made 46% of all the value gained, against 33% by chance." }],
  ["A LIVE READING SAYS HOW MANY NAMES IT READ, once", { ...broad, ...calm, "vol.usual": -0.4 }, { slot: "close" }, { 0: "The Nasdaq 100 rose with most names read live, and implied volatility fell more than usual.", 1: "70% of the 117 names read live rose with the Nasdaq 100. It gained 1.4%, and the average name 0.1%.", 2: "Implied volatility fell at 75% of those names. The median change was \u22121.2 points, against a usual \u22120.4 points." }],
  ["volatility beside what such a day usually brings", { ...broad, ...calm, "vol.usual": -0.4 }, {}, { 2: "Implied volatility fell at 75% of stocks, a median change of \u22121.2 points. Such a rise usually brings \u22120.4 points." }],
  ["A RUN IN PREMIUM IS SAID WITH BOTH ITS ENDS", { "tide.range": 0.03, "tide.runTimes": 1, "tide.high": 3.1e8, "tide.highAt": "19:05 TRT", "tide.run": -2.7e8 }, {}, { 2: "Net option premium fell from +$310M at 19:05 TRT to +$40.0M at the close." }],
];
const toldBy = (M, over, opt) => { const r = M.marketFallback(mini(over, opt)); return [r.thesis.text, ...r.points.map((p) => p.text), r.tension && r.tension.text]; };
const exampleBattery = (M) => EXAMPLES.flatMap(([name, over, opt, want]) => { const got = toldBy(M, over, opt); return Object.entries(want).filter(([i, t]) => got[i] !== t).map(([i, t]) => name + ": " + JSON.stringify(got[i]) + " is not " + JSON.stringify(t)); });
{
  const bad = exampleBattery(R);
  ok(!bad.length, "MARKETS WORD FOR WORD: " + bad.join("\n    "));
  checks += EXAMPLES.reduce((n, x) => n + Object.keys(x[3]).length, 0);
  const dealt = R.marketFallback(mini({ ...broad, ...book(3e9, 2e9, 0.8), "calendar.release": null, "calendar.releaseAt": null, "calendar.releaseIn": null, grades: { "dealers.spyGamma": 1, "dealers.spyBefore": 1 } }, { slot: "close", older: ["dealers", "groups", "rates"] }));
  eq([dealt.older && dealt.older.said, dealt.watch.map((w) => w.text), /feed's convention/.test(dealt.note)], ["dealer gamma from Thursday's close", ["SPY stands 0.8 usual days above $500.00, where its dealer gamma changes sign."], true], "a figure of an earlier session is named with its day, and the dealers' convention is said once");
  ok(R.marketFallback(mini(broad)).note === null && R.marketFallback(mini(broad)).older === null, "and neither where none is used");
  eq([R.storedMarket(JSON.parse(JSON.stringify(dealt))) !== null, R.storedMarket({ ...dealt, v: 0 }), R.storedMarket("x"), R.marketFallback({ v: 9 })], [true, null, null, null], "a stored reading of this version is served, and no other");
  const index = marketIndex(mini(rise)), speck = marketIndex(mini({ "breadth.equal": -0.0002 }));
  eq([R.fillRaw("The index fell {{index.day}}.", index).why, R.fillRaw("It is {{index.nope}}.", index).why, R.fillRaw("The index rose {{index.day}} and SPY {{index.spyDay~}}.", index).text], ["sign", "slot", "The index rose 1.4% and SPY 1.0%."], "a direction the figure does not have does not fill, nor a slot nobody knows; an understood verb drops the sign");
  eq([R.fillRaw("The average stock fell {{breadth.equal}}.", speck).text, R.fillRaw("The average stock stood at {{breadth.equal}}.", speck).text, R.fillRaw("The average stock rose {{breadth.equal}}.", speck).ok], ["The average stock fell <0.1%.", "The average stock stood at \u2212<0.1%.", false], "a speck gives its sign to the word like any figure");
}

function unknownBattery(MR) {
  const bad = [], need = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(m + ": " + JSON.stringify(a)); }, whole = mini({}), said = (over) => { const d = structuredClone(whole); for (const [k, v] of Object.entries(over)) d.packets[k] = { ...d.packets[k], ...v }; return MR.unknownOf(d).map((u) => u.text); };
  const gone = (reason) => ({ status: "withheld", facts: [], reason }), absent = gone("the figures did not arrive for this session");
  for (const k of MARKET_KINDS) if (whole.packets[k].status === "withheld") whole.packets[k].status = "ok";
  need(said({}), [], "with every packet read nothing is unknown");
  need(said({ boards: absent, rates: gone("the feed gave no dated series"), calendar: absent }), ["The boards, rates and currencies and the calendar did not arrive for this session."], "PACKETS THAT SHARE A REASON SHARE A LINE");
  need(said({ groups: gone("the groups in the store are from Thursday, Dec 17") }), ["The groups stop at Thursday, Dec 17."], "an old row says where it stops");
  need(said({ funds: gone("the feed's fund shares stop at Friday, Dec 11"), tide: gone("a"), vol: gone("b"), sectors: gone("c"), boards: gone("d"), flagged: gone("e") }), ["Fund money: the feed's fund shares stop at Friday, Dec 11.", "Option premium: a.", "Implied volatility: b.", "Also the sectors, the flagged windows and the boards."], "A LIST THAT IS CUT NAMES THE REST");
  need(said({ rates: { status: "ok", late: [["Treasury yields", "2026-12-17"], ["spot crude", "2026-12-15"]] } }), ["Treasury yields since Thursday; spot crude since Tuesday."], "EACH LATE SERIES HAS ITS OWN LAST DAY");
  need(said({ dealers: { status: "partial", withheld: [{ k: "spyGamma", reason: "SPY: two ways of counting the book disagree on its sign" }, { k: "qqqGamma", reason: "QQQ: two ways of counting the book disagree on its sign" }] } }), ["Dealer gamma in SPY and QQQ: two ways of counting the book disagree."], "a book two counts disagree on");
  return bad;
}
{
  const bad = unknownBattery(R);
  ok(!bad.length, "WHAT IS NOT KNOWN, SAID SHORTLY: " + bad.join("; "));
  checks += 5;
}

const seen = (...runs) => runs.some((run) => { try { return run().length > 0; } catch { return true; } });
const THEME_PLANTS = [
  ["breadth counts the names that fell", "c.rose && c.stirred && and(c.up) && c.up >= LINES.broad", "c.rose && c.stirred && and(c.down) && c.down >= LINES.broad"],
  ["a still index is one that moved half a day", "still: 0.35,", "still: 0.5,"],
  ["half a session is a finished one", "still: g.settled && times !== null && times < LINES.still", "still: times !== null && times < LINES.still"],
  ["a move of a tenth of a percent is a move", "real = day !== null && Math.abs(day) >= LINES.little", "real = day !== null"],
  ["premium of either sign follows a rise", "const away = and(c.net) && c.net < 0;", "const away = true;"],
  ["any fall in volatility is more than usual", "1 - c.extra >= LINES.odd && {", "true && {"],
  ["any rise in volatility is more than usual", "c.ivUp >= LINES.ivMost && c.extra >= LINES.odd && {", "c.ivUp >= LINES.ivMost && {"],
  ["long gamma at one close is enough", "gap >= LINES.gap && gammaKept(g, 1) &&", "gap >= LINES.gap && (g.v(\"dealers.spyGamma\") ?? 0) > 0 &&"],
  ["short gamma at one close is enough", "month >= LINES.far && gammaKept(g, -1) &&", "month >= LINES.far && (g.v(\"dealers.spyGamma\") ?? 0) < 0 &&"],
  ["a book that all but vanished was kept", "Math.min(Math.abs(now), Math.abs(before)) >= LINES.held * Math.max(Math.abs(now), Math.abs(before))", "true"],
  ["a move is far by a calm month's measure alone", "times >= LINES.far && month >= LINES.far", "month >= LINES.far"],
  ["a move is far by its year alone", "times >= LINES.far && month >= LINES.far", "times >= LINES.far"],
  ["a context figure holds a pattern", "return f && f.here && f.grade >= min ? f : null;", "return f && f.here ? f : null;"],
  ["last night's figure holds today's pattern", "return f && f.here && f.grade >= min", "return f && f.grade >= min"],
  ["a release three sessions out is tomorrow's", "wait <= LINES.release", "wait <= 3"],
  ["any disagreement argues with any pattern", "if (t.only && !t.only.includes(told[0])) return;", ""],
  ["the second pattern's disagreements are news", "said: told.some((x) => t.same.includes(x))", "said: t.same.includes(told[0])"],
  ["two indices that parted are one move", "if (head.code === \"short-gamma\" && reader.v(\"index.day\") !== null && wayOf(reader.v(\"index.day\")) !== head.hit.way) continue;", ""],
  ["one packet makes a claim of two", "|| head.kinds[0] === tail.kinds[0]) continue;", ") continue;"],
  ["a claim may run on", "if (wordsOf(raw) <= LINES.duetWords) return", "return"],
  ["fund money that went with the day argues with it", "wayOf(r.sum) === -wayOf(c.day) &&", "wayOf(r.sum) === wayOf(c.day) &&"],
  ["fund money is news anywhere in its year", "(r.sum > 0 ? r.p >= line : 1 - r.p >= line)", "true"],
  ["premium in the middle of its year leans", "c.year <= LINES.side25) && { s: over(Math.abs(c.year - 0.5), 0.25", "c.year <= 0.5) && { s: over(Math.abs(c.year - 0.5), 0.25"],
  ["a trickle of premium is a lean", "(size === null || size >= LINES.floor) ? raw : null", "true ? raw : null"],
  ["one name carries a day it went against", "g.settled && c.stirred && c.sided && and(share, p, t)", "g.settled && c.stirred && and(share, p, t)"],
  ["the first name is news whatever chance gives it", "p >= LINES.chance && c.wideMost < LINES.broad", "c.wideMost < LINES.broad"],
  ["one name carries a day everybody rose", "p >= LINES.chance && c.wideMost < LINES.broad", "p >= LINES.chance"],
  ["five names are news whatever chance gives them", "p) && p >= LINES.chance && { s: over(p, LINES.chance, 0.1), ids: [\"breadth.five\"", "p) && { s: over(p, LINES.chance, 0.1), ids: [\"breadth.five\""],
  ["five names answer a day they went against", "return c.stirred && c.sided && and(g.v(\"breadth.five\")", "return c.stirred && and(g.v(\"breadth.five\")"],
  ["a sector aside leads the market's day", "less: lead ? 0 : LINES.aside", "less: 0"],
  ["a sector led a day it moved less than", "g.said(\"sectors.best\") === t && hit.move >= c.day)", "g.said(\"sectors.best\") === t)"],
  ["the worst sector led a fall it moved less than", "g.said(\"sectors.worst\") === t && hit.move <= c.day)", "g.said(\"sectors.worst\") === t)"],
  ["a sector's ordinary lean is a turn", "return p >= LINES.odd ? { p, move", "return true ? { p, move"],
  ["a sector's premium that went with its stocks turned", "|| wayOf(net) !== -wayOf(move)) return null;", ") return null;"],
  ["half is anything under the wide line", "c.up > LINES.narrow && c.up <= LINES.even", "c.up > LINES.narrow && c.up <= LINES.broad"],
  ["a fall is counted by the names that rose", "c.down >= LINES.evenLow && c.down <= LINES.even", "c.up >= LINES.evenLow && c.up <= LINES.even"],
  ["half a market is news on a day that did not move", "c.rose && c.moved && and(c.up) && c.up > LINES.narrow", "c.rose && c.stirred && and(c.up) && c.up > LINES.narrow"],
  ["a small majority is any majority", "c.up > LINES.even && c.up < LINES.broad && plain(", "c.up > LINES.even && plain("],
  ["sectors always go separate ways", "p >= LINES.odd && hi >= LINES.side", "hi >= LINES.side"],
  ["two doubts are joined by but", "DOUBTED.test(head.code) ? \"and\" : \"but\"", "\"but\""],
  ["the sector that went with the day argues with it", "g.v(c.fell ? \"sectors.bestDay\" : \"sectors.worstDay\")", "g.v(c.fell ? \"sectors.worstDay\" : \"sectors.bestDay\")"],
  ["any small day barely moved", "still: c.times < LINES.still }", "still: true }"],
  ["premium that leaned away hardly followed", "ids: [\"index.day\", \"tide.net\", \"tide.year\"], low: !away }", "ids: [\"index.day\", \"tide.net\", \"tide.year\"], low: true }"],
];
const STALE = mini(broad, { older: ["breadth"] }), WEAK = mini({ ...broad, grades: { "breadth.up": 1 } }), MID = mini({}, { slot: "mid" });
const firmBattery = (M) => [[STALE, "broad-rise"], [WEAK, "broad-rise"], [MID, "quiet"]].filter(([d, code]) => codes(d, M).includes(code)).map(([, code]) => code);
eq(firmBattery(T), [], "ONE SESSION PER PATTERN, on figures graded two or more, and none of a quiet day while it runs");
for (const [name, a, b] of THEME_PLANTS) {
  const M = await loadMutated("shared/flows-market-themes.js", [[a, b]]);
  ok(seen(() => firmBattery(M), () => lineBattery(M), () => clashBattery(M), () => duetBattery(M), () => phraseBattery(M), () => rankBattery(M), () => worldBattery(M)), "a planted wrong pattern passes: " + name);
}

const SAY_PLANTS = [
  ["the proof is not first", "for (const code of duet ? duet.order : codes) add(proofOf(code));", ""],
  ["the second pattern goes unproved", "for (const code of duet ? duet.order : codes) add(proofOf(code));", "for (const code of codes.slice(0, 1)) add(proofOf(code));"],
  ["a fall is said as a rise", "const moved = (v) => way(v, \"rose\", \"fell\"),", "const moved = (v) => way(-v, \"rose\", \"fell\"),"],
  ["a figure is said twice", "const free = (x) => !idsOf(x).filter((id) => id !== COUNTED).flatMap(namesOf).some((name) => told.has(name)),", "const free = () => true,"],
  ["the same figure under two names", "...(TWINNED.test(id) && g.any(id) ? [id.split(\".\")[0] + \" \" + g.any(id).display] : [])", ""],
  ["five names prove a move they did not make", "if (!sidesAgree(g) || p === null", "if (p === null"],
  ["chance is left out", ", against {{breadth.fiveChance}} by chance.\"]", ".\"]"],
  ["the average stock goes the way of most", "\" + gained(equal) + \" {{breadth.equal}}.\";\n    const second", "\" + gained(day) + \" {{breadth.equal}}.\";\n    const second"],
  ["the marks are off by a character", "marks.push([out.length, out.length + said.display.length, id]);", "marks.push([out.length + 1, out.length + 1 + said.display.length, id]);"],
  ["the second sentence's marks are the first's", "f.marks.map(([a, b, id]) => [a + at, b + at, id])", "f.marks"],
  ["the cut falls inside a word", "cut = text.length;", "cut = text.length + 1;"],
  ["the wrong side of the flip", "way(gap, \"above\", \"below\") + \" the price where that changes.\"", "way(gap, \"below\", \"above\") + \" the price where that changes.\""],
  ["hedging against is hedging with", "way(now, \"against\", \"with\")", "way(now, \"with\", \"against\")"],
  ["a running session has closed", "\"Net option premium stands at {{tide.net}} so far.\"", "\"Net option premium closed at {{tide.net}}.\""],
  ["every day without a story is a small one", "(smallDay(g) && !stoodOut(g, spare))", "(!stoodOut(g, spare))"],
  ["nothing stood out, whatever did", "s.odd >= MARKET_READING.stands || s.kind === \"funds\"", "s.kind === \"funds\""],
  ["four weeks of redemptions did not stand out", " || s.kind === \"funds\"", ""],
  ["two stocks in three on one side did not stand out", "Math.max(g.v(\"breadth.up\") ?? 0, g.v(\"breadth.down\") ?? 0) >= LINES.broad", "false"],
  ["premium in the last quarter of its year did not stand out", "(year <= LINES.side25 || year >= LINES.side75)", "false"],
  ["premium stood at nothing when it began", "(!proof && Math.abs(far) < LINES.started * Math.abs(net)) || ", ""],
  ["the objection takes a picture already shown", "open.find((t) => !shown.has(pictureOf(t.cites[0]))) || open[0] || null", "open[0] || null"],
  ["nothing disagrees, whatever does", "quiet = Boolean(theme) && !passing.some((t) => !t.context)", "quiet = Boolean(theme)"],
  ["the names are counted in every sentence", "named = true; return out;", "return out;"],
  ["a day that hardly moved brings a usual change", "known = usual !== null && day !== null && Math.abs(day) >= LINES.little;", "known = usual !== null && day !== null;"],
  ["a wide gap is the widest", "wide >= LINES.top ? \"That is the widest gap in a year.\"", "wide >= LINES.odd ? \"That is the widest gap in a year.\""],
  ["an ordinary day has a place", "wide !== null && wide >= LINES.odd;", "wide !== null;"],
  ["a move of a tenth of a percent rose", "const flat = Math.abs(day) < LINES.little,", "const flat = false,"],
];
for (const [name, a, b] of SAY_PLANTS) {
  const M = await loadMutated("shared/flows-market-reading.js", [[a, b]]);
  ok(seen(() => exampleBattery(M), () => bareOf(M).filter((t, i) => t !== BARE[i][2]), () => sayBattery(M, SWEEP, true)), "a planted wrong sentence passes: " + name);
}
const UNKNOWN_PLANTS = [
  ["a list that is cut drops the rest", "return rest.length ? [...kept, { kinds: rest, text: \"Also \" + joined(rest.map((k) => SHORT[k])) + \".\" }] : kept;", "return kept;"],
  ["a series that stopped is not said", "if (late.length) lines.push(", "if (false) lines.push("],
  ["a book two counts disagree on is not said", "if (dealers.status === \"partial\" && clash.length)", "if (false)"],
  ["a packet that stopped earlier did not arrive", ": old ? old.groups.day : null;", ": old ? \"\" : null;"],
];
for (const [name, a, b] of UNKNOWN_PLANTS) { const M = await loadMutated("shared/flows-market-reading.js", [[a, b]]); ok(seen(() => unknownBattery(M)), "a planted wrong list of what is not known passes: " + name); }

if (fails.length) { console.error("✗ flows-market-reading: " + fails.length + " of " + checks + " failed\n  " + fails.slice(0, 10).join("\n  ")); process.exit(1); }
console.log(`✓ flows-market-reading: ${checks} checks, ${THEME_PLANTS.length + SAY_PLANTS.length + UNKNOWN_PLANTS.length + 7} planted wrong builds each failed: ${T.THEMES.length} patterns and ${T.TENSIONS.length} disagreements held to their lines from both sides, eight synthetic markets that hold their own and no other, how often a pattern held, ${EXAMPLES.length} markets word for word, and the site's own reading over ${SWEEP} markets`);
