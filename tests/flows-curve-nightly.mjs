import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadLinked } from "./lib/linked.mjs";
import { ROOT, closure } from "./lib/source-scan.mjs";

const CURVES = "scripts/flows-legs/curves.mjs", PIPE = "scripts/flows-quant-pipeline.mjs";
const ROOTS = [CURVES, PIPE, "shared/flows-quant-card.js", "shared/flows-quant-bands.js", "shared/flows-quant-time.js"];
const SOLVERS = ["shared/flows-quant-qp.js", "shared/flows-quant-curve-fit.js", "shared/flows-quant-curve-chain.js", "shared/flows-quant-exercise.js", CURVES, "scripts/flows-legs/exercise.mjs"];
const FIX = JSON.parse(readFileSync(new URL("./fixtures-curve.json", import.meta.url), "utf8"));
const NIGHT = { SYA103: { from: "2026-11-03", spot: 600 }, SYA101: { from: "2026-11-03", spot: 250 } };
const RATE = { r: 0.04, method: "given", n: 1 }, STATE = { state: "trending", direction: "bullish", g: 3 };
let asked = 0, planted = 0;

const later = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const symbol = (id, day, type, K) => id + day.slice(2).replace(/-/g, "") + type + String(Math.round(K * 1000)).padStart(8, "0");
const chainOf = (id) => FIX.worlds.find((w) => w.id === id).expiries.flatMap((e) => e.rows.map(([K, type, bid, ask]) => (
  { option_symbol: symbol(id, later(NIGHT[id].from, e.days), type, K), nbbo_bid: String(bid), nbbo_ask: String(ask), open_interest: "500", volume: "100" })));
const bytes = (v) => new TextEncoder().encode(JSON.stringify(v)).length;
const copy = (v) => JSON.parse(JSON.stringify(v));

function night(M, id, mode) {
  const was = process.env.FLOWS_CURVE;
  if (mode === undefined) delete process.env.FLOWS_CURVE; else process.env.FLOWS_CURVE = mode;
  try {
    const { from, spot } = NIGHT[id], prep = M.preparePass({ rowsByTicker: new Map([[id, chainOf(id)]]), sessionDate: from, rate: RATE, spotOf: () => spot, atrOf: () => null, expiriesOf: () => [] }).preps.get(id);
    const block = M.engineBlock({ ticker: id, sessionDate: from, spot, atr: null, card: {}, prep, rate: RATE, garch: null, law: null, event: null, state: STATE, strikes: [] });
    return { prep, block, text: JSON.stringify(block) };
  } finally { if (was === undefined) delete process.env.FLOWS_CURVE; else process.env.FLOWS_CURVE = was; }
}

const smiles = (block) => JSON.stringify(block.expiries.map((e) => [e.expiry, e.smile]));

function battery(M, stopAtFirst = false) {
  const bad = [];
  const rule = (name, pass) => { asked++; if (pass !== true) { bad.push(name); if (stopAtFirst) throw bad; } };
  rule("ONE WORD TURNS IT ON, AND ANYTHING ELSE KEEPS THE SLICES", ["on", "ON", " on "].every((v) => M.curveMode(v) === "on" && typeof M.curveSolver(v) === "function") && [undefined, null, "", "off", "1", "true", "yes", "only", true].every((v) => M.curveMode(v) === "off" && M.curveSolver(v) === null));
  const off = night(M, "SYA103", undefined);
  rule("WITH THE SWITCH OFF THE NIGHT'S CARD KNOWS OF NO CURVE", !/curve|knots|bands/.test(off.text) && off.block.expiries.length === 8 && ["off", "1"].every((v) => night(M, "SYA103", v).text === off.text));
  {
    const from = M.curveCost(), on = night(M, "SYA103", "on"), then = M.curveCost(), other = night(M, "SYA101", "on"), last = M.curveCost();
    rule("WITH IT ON THE CARD CARRIES THE CURVES", on.block.expiries.every((e) => e.smile.method === "curve" && e.bands) && on.block.surface.curves === 8 && other.block.expiries.some((e) => e.smile.method === "curve"));
    rule("THE FIT THE FACTS ARE READ FROM AND THE FIT THE STRUCTURES ARE PRICED ON ARE ONE", on.prep.built.length === 8 && on.prep.built.every((e, i) => e.slice.method === "curve" && JSON.stringify(e.slice.knots) === JSON.stringify(on.block.expiries[i].smile.knots)));
    rule("A CHAIN FITTED TWICE A NIGHT IS SOLVED ONCE, and another name's is its own", then.chains - from.chains === 1 && then.again - from.again === 1 && last.chains - then.chains === 1 && last.again - then.again === 1 && then.ms > from.ms && last.failed === 0);
  }
  const list = off.prep.built.map((e) => ({ slice: e.slice, points: e.points }));
  {
    const key = M.chainKey(list), fresh = M.chainKey(list.map(({ slice, points }) => ({ slice: { ...slice, params: Object.fromEntries(Object.entries(slice.params).reverse()) }, points: points.map((p) => ({ ...p })) })));
    const bend = (i, slice, j, point) => M.chainKey(list.map((x, n) => (n !== i ? x : { slice: { ...x.slice, ...slice, params: { ...x.slice.params, ...(slice.params || {}) } }, points: x.points.map((p, m) => (m === j ? { ...p, ...point } : p)) })));
    const p = list[3].points[20], s = list[3].slice, changed = [
      bend(3, {}, 20, { ivBid: p.ivBid - 1e-9 }), bend(3, {}, 20, { ivAsk: p.ivAsk + 1e-9 }), bend(3, {}, 20, { iv: p.iv + 1e-9 }), bend(3, {}, 20, { k: p.k + 1e-9 }), bend(3, {}, 20, { ivBid: null }),
      bend(3, { params: { rho: s.params.rho + 1e-9 } }), bend(3, { T: s.T + 1e-9 }), bend(3, { F: s.F + 1e-6 }), bend(3, { method: "flat" }), M.chainKey(list.slice(1)), M.chainKey(list.map((x, n) => (n === 3 ? { slice: null, points: x.points } : x))),
    ];
    rule("IT KNOWS A CHAIN BY ITS SLICES AND ITS QUOTES: the same ones again are the same chain, and any one of them moved is another", key === fresh && new Set([key, ...changed]).size === changed.length + 1);
  }
  {
    let calls = 0;
    const keeper = M.curveKeeper(() => { calls++; throw new Error("no answer"); });
    const at = NIGHT.SYA103, expiries = M.chainRowsByExpiry(chainOf("SYA103"), { ticker: "SYA103", sessionDate: at.from }).expiries, fit = (curve) => M.buildSlices(expiries, { spot: at.spot, asOfMs: M.closeUtcMs(at.from), rate: 0.04, curve });
    let got = null;
    try { got = [fit(keeper.chain), fit(keeper.chain)]; } catch { got = null; }
    const plain = fit(null), of = (b) => JSON.stringify(b.built.map((e) => e.slice));
    rule("A CHAIN THAT CANNOT BE SOLVED KEEPS ITS SLICES, IS COUNTED ONCE AND IS NOT TRIED AGAIN", got !== null && of(got[0]) === of(plain) && of(got[1]) === of(plain) && keeper.tally.failed === 1 && calls === 1);
    let refit = null;
    fit(M.curveKeeper((list, help) => { refit = help && help.refit; return list.map(() => ({ slice: null })); }).chain);
    const without = typeof refit === "function" ? refit(3) : null, left = without && [0, 1, 2, 3, 4].map((f) => without(f, 5));
    rule("THE SOLVER CAN ASK FOR ANY SLICE AS IT WOULD BE WITHOUT A FIFTH OF ITS QUOTES", !!left && left.every((s) => s && s.T === plain.built[3].slice.T && JSON.stringify(s.params) !== JSON.stringify(plain.built[3].slice.params)) && new Set(left.map((s) => JSON.stringify(s.params))).size === 5);
  }
  {
    const shares = M.emptyShares(), smile = (method, twoSided, fitInTwoSided) => ({ smile: { method, twoSided, fitInTwoSided } });
    M.countShares(shares, { expiries: [smile("curve", 40, 1), smile("curve", 25, 0.96), smile("essvi", 20, 0.4), smile("svi", 19, 0.1), smile("flat", 3, 1), { smile: null }] });
    M.countShares(shares, { expiries: [smile("essvi", 60, 0.2), smile("curve", 30, 0.9), { smile: { ...smile("curve", 12, 1).smile, bent: true } }] });
    M.countShares(shares, null); M.countShares(shares, { status: "split" });
    const told = M.shareSummary(shares, { failed: 1, ms: 1234.6 });
    rule("THE RUN RECORD SAYS HOW MANY TOOK A CURVE, and how much of twenty quotes or more lies inside", JSON.stringify(told) === JSON.stringify({ expiries: 8, curve: 3, quoted: 5, inside: [0.2, 0.4, 0.9], failed: 1, ms: 1235 }));
    rule("AND THE LINE SAYS THE SAME", M.curveLine("on", told) === "  curves (on): 3 of 8 expiry smile(s) take the quoted curve; of 5 with 20 or more two-sided quotes the median has 90% of them inside and a tenth have under 20%; 1235ms of CPU, 1 chain(s) failed and kept their slices" &&
      M.curveLine("off", M.shareSummary(M.emptyShares(), { failed: 0, ms: 0 })) === "  curves (off): 0 of 0 expiry smile(s) take the quoted curve; of 0 with 20 or more two-sided quotes the median has none of them inside and a tenth have under none");
  }
  {
    const { hedge, ...block } = copy(night(M, "SYA103", "on").block), card = { ticker: "SYA103", sessionDate: "2026-11-03", generatedAt: "2026-11-03T22:00:00Z", panels: { a: "x".repeat(400) } };
    const whole = bytes({ ...card, engine: block }), less = { ...block, expiries: block.expiries.map((e) => { const c = { ...e }; delete c.bands; return c; }) }, bare = bytes({ ...card, engine: less });
    const at = (cap) => M.attachEngine(card, block, { cap }), full = at(whole), shed = at(whole - 1), tight = at(bare), split = at(bare - 1);
    rule("A CARD THAT FITS KEEPS THE QUOTES IT IS DRAWN WITH", JSON.stringify(full.card.engine) === JSON.stringify(block) && !full.split && full.bytes === whole);
    rule("ONE THAT DOES NOT GIVES UP THE QUOTES AND NOTHING ELSE, before its engine leaves for the second record", [shed, tight].every((x) => !x.split && x.bytes === bare && JSON.stringify(x.card.engine) === JSON.stringify(less)) && whole > bare);
    rule("AND ONLY THEN DOES THE ENGINE LEAVE", split.split === true && split.card.engine.status === "split" && JSON.stringify(split.extra.engine) === JSON.stringify(less));
    rule("A CARD WITH NO ENGINE IS LEFT ALONE", JSON.stringify(M.attachEngine(card, null)) === JSON.stringify({ card, extra: null, bytes: bytes(card), split: false }));
  }
  return bad;
}

const text = (file) => readFileSync(path.join(ROOT, file), "utf8");
const switched = (yml, word = "FLOWS_CURVE") => yml.split("\n").includes(`          ${word}: \${{ vars.${word} || 'on' }}`);
const kept = (files) => files.filter((f) => SOLVERS.includes(f));

const loadFresh = (plants, salt) => loadLinked(ROOTS, { [CURVES]: [], ...plants }, salt);
assert.deepEqual(battery(await loadFresh({}, 0)), [], "THE NIGHTLY TAKES THE CURVES BEHIND ITS SWITCH");
let rules = asked;
assert.deepEqual(battery(await loadFresh({ [PIPE]: [] }, 900)), [], "an unchanged copy, loaded the way a planted build is, passes: a planted build fails for its own change");
const hold = (pass, name) => { assert.ok(pass, name); rules++; };
const workflow = text(".github/workflows/flows-pipeline.yml");
hold(switched(workflow), "the workflow turns it on, and a repository variable turns it off");
hold(switched(workflow, "FLOWS_EXERCISE") && !switched(workflow.replace("vars.FLOWS_EXERCISE || 'on'", "vars.FLOWS_EXERCISE || 'off'"), "FLOWS_EXERCISE"), "and so it does the reading of American quotes, by a word of its own");
hold(!switched(workflow.replace("vars.FLOWS_CURVE || 'on'", "vars.FLOWS_CURVE || 'off'")) && !switched(workflow.replace(/^.*FLOWS_CURVE:.*\n/m, "")), "PLANTED: a workflow that leaves it off, or out, is caught");
const worker = closure("worker.js"), night0 = closure("scripts/flows-pipeline.mjs");
hold(kept(worker).length === 0 && worker.includes("shared/flows-quant-engine.js"), "NO REQUEST OF THE WORKER CAN REACH THE SOLVER: it is the nightly's alone");
hold(kept(night0).length === SOLVERS.length && kept([...worker, "shared/flows-quant-qp.js"]).length === 1, "PLANTED: a Worker that reached it would be caught, as the nightly is seen to");
for (const [entry, bundle] of [["shared/flows-quant-browser.js", "flows-quant.bundle.js"], ["shared/flows-quant-read.js", "flows-quant-read.bundle.js"]]) hold(kept(closure(entry)).length === 0 && !/DENSITY_FIRST/.test(text("assets/js/" + bundle)), "nor does the page's " + bundle + " carry it");

const PLANTS = [
  ["any word but off turns it on", { [CURVES]: [["value.trim().toLowerCase() === \"on\" ? \"on\" : \"off\"", "value.trim().toLowerCase() !== \"off\" ? \"on\" : \"off\""]] }],
  ["the switch not read", { [CURVES]: [["(curveMode(mode) === \"on\" ? KEEPER.chain : null)", "(curveMode(mode) === \"on\" ? KEEPER.chain : KEEPER.chain)"]] }],
  ["the facts read from the slices", { [PIPE]: [["rate: rate.r, event, curve: curveSolver(process.env.FLOWS_CURVE), exercise:", "rate: rate.r, event, exercise:"]] }],
  ["the structures priced on the slices", { [PIPE]: [["rank: rankModeOf(process.env.FLOWS_RANK), curve: curveSolver(process.env.FLOWS_CURVE),", "rank: rankModeOf(process.env.FLOWS_RANK),"]] }],
  ["each fit solves again", { [CURVES]: [["      held.set(key, got);\n", ""]] }],
  ["a chain known without its bids", { [CURVES]: [["quoted(p.iv), quoted(p.ivBid), quoted(p.ivAsk)", "quoted(p.iv), quoted(p.ivAsk)"]] }],
  ["a chain known without its slices", { [CURVES]: [["...Object.keys(slice.params).sort().map((k) => quoted(slice.params[k]))", ""]] }],
  ["a chain known without its slices' kinds", { [CURVES]: [["words.push(slice ? slice.method : \"none\");", "words.push(\"slice\");"]] }],
  ["a chain known by the order its parameters were written in", { [CURVES]: [["Object.keys(slice.params).sort().map(", "Object.keys(slice.params).map("]] }],
  ["a chain that fails stops the night", { [CURVES]: [["try { got = solve(list, help); } catch { tally.failed++; got = list.map(() => ({ slice: null, mode: \"slice\", why: \"solver\" })); }", "got = solve(list);"]] }],
  ["the solver not told how to rebuild a slice", { [CURVES]: [["got = solve(list, help); } catch", "got = solve(list); } catch"]] }],
  ["a failure not counted", { [CURVES]: [["catch { tally.failed++; got =", "catch { got ="]] }],
  ["the share counted from any expiry", { [CURVES]: [["if (s.twoSided >= 20 && ", "if ("]] }],
  ["a slice with a bent wing counted as a curve", { [CURVES]: [["s.method === \"curve\" && s.bent !== true", "s.method === \"curve\""]] }],
  ["the worst tenth called the median", { [CURVES]: [["[0.1, 0.25, 0.5].map(", "[0.5, 0.25, 0.1].map("]] }],
  ["the quotes never given up", { [PIPE]: [["block.expiries.some((e) => e.bands)", "block.expiries.some((e) => !e)"]] }],
  ["the quotes given up on every card", { [PIPE]: [["  if (bytes > cap && Array.isArray(block.expiries)", "  if (Array.isArray(block.expiries)"]] }],
  ["the smile given up with the quotes", { [PIPE]: [["block.expiries.map(({ bands, ...e }) => e)", "block.expiries.map(({ bands, smile, ...e }) => e)"]] }],
  ["the second record given the quotes the first could not hold", { [PIPE]: [["generatedAt: card.generatedAt, engine: block };", "generatedAt: card.generatedAt, engine };"]] }],
];
const only = process.env.CURVE_PLANT ? new RegExp(process.env.CURVE_PLANT) : null;
for (const [name, transforms] of PLANTS) {
  if (only && !only.test(name)) continue;
  let found;
  const M = await loadFresh(transforms, ++planted);
  try { found = battery(M, !process.env.CURVE_SHOW); } catch (e) { found = Array.isArray(e) ? e : ["crashed: " + String(e && e.message).slice(0, 160)]; }
  assert.ok(found.length > 0 && !/^crashed/.test(found[0]), "PLANTED WRONG BUILD FAILS BY A RULE: " + name + " (" + (found[0] || "nothing was reported") + ")");
  if (process.env.CURVE_SHOW) console.log("  " + name + " -> " + found.map((x) => x.slice(0, 90)).join(" | "));
}
console.log(`✓ flows-curve-nightly: ${rules} assertions, ${planted} planted wrong builds each failed: the switch, one solve a chain, a failure that keeps its slices, the run record, what a full card gives up, and a solver the Worker and the pages cannot reach`);
