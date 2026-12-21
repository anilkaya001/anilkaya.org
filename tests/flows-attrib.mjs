import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as LEAF from "../shared/flows-attrib.js";
import { marketResidual } from "../shared/flows-relations.js";
import { loadMutated } from "./truth/mutants.mjs";
import { makeRng } from "./truth/rng.mjs";

const PATH = "shared/flows-attrib.js";
const FIX = JSON.parse(readFileSync(new URL("./fixtures-attrib.json", import.meta.url), "utf8"));
let checks = 0, planted = 0, ruled = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

ok(FIX.provenance.sha256 === createHash("sha256").update(readFileSync(new URL("./gen-attrib-fixtures.py", import.meta.url))).digest("hex"), "THE FIXTURE CAME FROM THE COMMITTED GENERATOR: run it again after a change");
ok(/^\d+\.\d+/.test(FIX.provenance.numpy), "the reference names the version it was computed with");

const near = (a, b, tol = 1e-9) => ((a ?? null) === null || (b ?? null) === null ? (a ?? null) === (b ?? null) : Math.abs(a - b) <= tol);
const bars = (closes) => closes.map((c, i) => ({ d: FIX.days[i], c }));
const input = () => ({
  payload: FIX.payload, market: { t: "SPY", bars: bars(FIX.market), breaks: [] },
  names: FIX.names.map((x) => ({ t: x.t, industry: x.industry, bars: bars(x.closes), breaks: x.breaks })),
  funds: FIX.funds.map((x) => ({ t: x.t, set: x.set, bars: bars(x.closes), breaks: x.breaks })),
});
const mapOf = (o) => (t) => (Object.hasOwn(o, t) ? o[t] : null);

function battery(M) {
  const bad = [];
  ruled = 0;
  const rule = (name, pass) => { ruled++; if (pass !== true) bad.push(name); };
  const split = M.buildSplit(input()), payload = { ...FIX.payload, split };
  rule("the night's block is built", split !== null && near(split.m / 1e5, FIX.last));
  if (!split) return bad;
  const views = new Map(FIX.expect.map((e) => [e.t, M.splitOf(payload, e.t)]));
  for (const e of FIX.expect) {
    const v = views.get(e.t);
    if (!v) { rule(`${e.t}: has a view`, false); continue; }
    rule(`${e.t}: what it is split against, and its name`, v.by === e.by && (v.label ?? null) === e.label);
    rule(`${e.t}: beta and the loading are numpy's least squares`, near(v.beta, e.beta) && near(v.loading, e.loading));
    rule(`${e.t}: how much the set moves as one`, near(v.shared, e.shared));
    rule(`${e.t}: the shares of its variance add to one hundred`, near(v.share.market, e.market / 100) && near(v.share.group, e.group / 100) && near(v.share.market + v.share.group + v.share.own, 1, 1e-12));
    rule(`${e.t}: its own typical day and last session`, near(v.typical, e.typical) && near(v.last, e.last));
    rule(`${e.t}: the others, never itself`, v.others.map((o) => o[0]).sort().join() === [...e.others].sort().join() && !v.others.some((o) => o[0] === e.t));
    rule(`${e.t}: each other name's beta is its own`, v.others.every((o) => near(o[1], views.get(o[0]).beta)));
    rule(`${e.t}: the day it stands on`, v.day === FIX.days[FIX.days.length - 1] && near(v.market.last, FIX.last));
  }
  let k = 0;
  for (const s of FIX.splits) {
    const q = M.splitMove(views.get(s.t), { move: s.move, market: s.market, others: mapOf(s.moves) }), e = s.expect;
    k++;
    if (!q) { rule(`split ${k}: is made`, false); continue; }
    rule(`split ${k} of ${s.t}: the parts are the reference's`, q.parts.length === e.parts.length && q.parts.every((p, i) => near(p.v, e.parts[i], 1e-12)));
    rule(`split ${k}: the parts add up to the move`, near(q.parts.reduce((a, p) => a + p.v, 0), s.move, 1e-12));
    rule(`split ${k}: how many were priced, and why a part is missing`, q.priced === e.priced && q.of === e.of && (q.missing ?? null) === e.missing);
    rule(`split ${k}: the own part in its own typical days`, near(q.times, e.times, 1e-9) && near(q.loading, e.loading ?? null, 1e-9));
    rule(`split ${k}: the last part is called own only when nothing is left unread`, q.parts[q.parts.length - 1].id === (e.missing ? "rest" : "own"));
  }
  const v = views.get("SYA101"), others = (t) => ({ SYA102: -0.02, SYA103: -0.03, SYA104: -0.01, SYA105: -0.02, SYA106: 0 })[t] ?? null;
  const calm = M.splitMove(v, { move: 0.001, market: 0.004, others }), wild = M.splitMove(v, { move: 0.25, market: 0.004, others });
  const part = (q, id) => { const p = q.parts.find((x) => x.id === id); return p ? p.v * (Math.log1p(q.move) / q.move) : NaN; };
  rule("A NAME'S OWN MOVE NEVER LEAKS INTO ITS GROUP PART: a 25% day leaves market and group where a quiet one had them", near(part(calm, "group"), part(wild, "group"), 1e-12) && near(part(calm, "market"), part(wild, "market"), 1e-12));
  const shocked = input();
  shocked.names = shocked.names.map((x) => (x.t === "SYA101" ? { ...x, bars: x.bars.map((b, i) => (i > 60 && i < 90 ? { ...b, c: b.c * (1 + 0.01 * ((i * 7) % 11)) } : b)) } : x));
  const after = M.buildSplit(shocked), before = FIX.payload.t.indexOf("SYA102");
  rule("the others' loadings do move when a member's history does, so the test above can see a leak", after !== null && after.gl[before] !== split.gl[before]);
  const two = M.splitMove(v, { move: 0.01, market: 0, others: (t) => (t === "SYA102" || t === "SYA103" ? 0.02 : null) });
  rule("TWO PRICED MEMBERS ARE NOT A GROUP", two.missing === "few" && two.parts.length === 2 && two.times === null && two.priced === 2);
  const early = M.splitMove({ beta: 1.2 }, { move: 0.01, market: 0.005 });
  rule("BEFORE THE FIRST NIGHT THERE IS MARKET AND REST, and it says which", early.missing === "unfitted" && early.parts.map((p) => p.id).join() === "market,rest" && near(early.parts[0].v, 1.2 * Math.log1p(0.005) * (0.01 / Math.log1p(0.01)), 1e-12));
  rule("nothing is split without a price, a market or a beta", M.splitMove(v, { move: null, market: 0 }) === null && M.splitMove(v, { move: 0.01, market: NaN }) === null && M.splitMove({ beta: null }, { move: 0.01, market: 0 }) === null && M.splitMove(null, { move: 0, market: 0 }) === null);
  const still = M.splitMove(v, { move: 0, market: 0, others: () => 0 });
  rule("a day with no move has three zeros", still.parts.length === 3 && still.parts.every((p) => p.v === 0 || Object.is(p.v, -0)));
  rule("an unknown name, a thin night and a night with no block have no view", M.splitOf(payload, "SYZ999") === null && M.splitOf(FIX.payload, "SYA101") === null && M.splitOf({ ...payload, status: "thin" }, "SYA101") === null && M.splitOf(null, "SYA101") === null);
  const absent = input();
  absent.names = absent.names.slice(1);
  rule("A NIGHT THAT CANNOT READ A NAME IT LISTED WRITES NO BLOCK", M.buildSplit(absent) === null);
  rule("a market record that ends a session early writes none either", M.buildSplit({ ...input(), market: { t: "SPY", bars: [{ d: "2026-05-01", c: 499 }, ...bars(FIX.market).slice(0, -1)], breaks: [] } }) === null);
  rule("the industries are read back by name", (() => { const m = M.industriesOf(payload); return m.get("SYA101") === "Semiconductors" && !m.has("SYE501") && M.industriesOf(FIX.payload).size === 0; })());
  return bad;
}

const clean = battery(LEAF);
assert.deepEqual(clean, [], "the leaf breaks a rule: " + clean.join(" | "));
checks += ruled;

{
  const rng = makeRng("attrib:foot");
  let moved = 0;
  for (let k = 0; k < 4000; k++) {
    const n = 2 + Math.floor(rng.uniform() * 3), dp = rng.uniform() < 0.5 ? 1 : 2, parts = Array.from({ length: n }, () => rng.normal() * 0.02), total = parts.reduce((a, b) => a + b, 0);
    const out = LEAF.footed(parts, total, dp), unit = 10 ** -(dp + 2);
    assert.ok(Math.abs(out.reduce((a, b) => a + b, 0) / unit - LEAF.unitsOf(total, dp)) < 1e-6, "printed parts add to the printed move");
    assert.ok(out.every((v, i) => Math.abs(v - parts[i]) < unit * (1 + 1e-6)), "no part moves by a whole unit");
    if (out.some((v, i) => Math.abs(v - parts[i]) > unit / 2 + 1e-12)) moved++;
  }
  ok(moved > 200, `PRINTED PARTS ADD TO THE PRINTED MOVE and none is off by a whole unit, over 4,000 splits; plain rounding would have missed in ${moved}`);
  ok(LEAF.unitsOf(-0.0250, 2) === -250 && LEAF.unitsOf(0.00125, 2) === 13 && LEAF.unitsOf(0.0046, 1) === 5, "units are rounded half away from zero, as the header prints them");
}

{
  const rng = makeRng("attrib:planted"), W = 126, K = 21, errors = { scaled: 0, plain: 0 }, z = [], ratio = [];
  for (let g = 0; g < 40; g++) {
    const load = Array.from({ length: K }, () => 0.7 + 0.6 * rng.uniform()), own = Array.from({ length: K }, () => 0.8 + 0.6 * rng.uniform());
    const day = () => { const f = rng.normal(); return load.map((a, i) => 0.01 * (a * f + own[i] * rng.normal())); };
    const E = load.map(() => new Float64Array(W));
    for (let t = 0; t < W; t++) day().forEach((v, i) => { E[i][t] = v; });
    const set = load.map((_, i) => i), shared = LEAF.sharedPart(E, set);
    for (let i = 0; i < K; i++) {
      const fit = marketResidual(E[i], LEAF.othersMean(E, set, i)), rest = set.filter((j) => j !== i), a = rest.reduce((s, j) => s + load[j], 0) / rest.length;
      const truth = (load[i] * a) / (a * a + rest.reduce((s, j) => s + own[j] ** 2, 0) / rest.length ** 2);
      ratio.push(fit.beta / truth);
      const view = { by: "group", beta: 1, loading: fit.beta, shared, share: { market: 0, group: fit.r2, own: 1 - fit.r2 }, typical: LEAF.typicalOf(fit.e), others: rest.map((j) => ["N" + j, 1, null]) };
      for (let d = 0; d < 6; d++) {
        const f = rng.normal(), moves = load.map((b, j) => 0.01 * (b * f + own[j] * rng.normal())), seen = new Set(rest.filter((j) => rng.uniform() < 0.25));
        const q = LEAF.splitMove(view, { move: Math.expm1(moves[i]), market: 0, others: (t) => (seen.has(Number(t.slice(1))) ? Math.expm1(moves[Number(t.slice(1))]) : null) });
        if (q.missing) continue;
        z.push(Math.abs(q.times));
        const plain = fit.beta * (q.members.reduce((s, m) => s + m.after, 0) / q.priced), scaled = q.loading * q.mean, real = 0.01 * load[i] * f;
        errors.scaled += (scaled - real) ** 2;
        errors.plain += (plain - real) ** 2;
      }
    }
  }
  const middle = ratio.sort((a, b) => a - b)[ratio.length >> 1], calm = z.sort((a, b) => a - b)[z.length >> 1], beyond = z.filter((v) => v > 2).length / z.length;
  ok(Math.abs(middle - 1) < 0.02, `PLANTED LOADINGS COME BACK (middle of ${ratio.length} fitted over planted: ${middle.toFixed(3)})`);
  ok(errors.scaled < errors.plain * 0.97, `WITH FEW MEMBERS PRICED THE SMALLER LOADING IS CLOSER TO THE TRUTH (squared error ${(errors.scaled / errors.plain).toFixed(3)} of the night's loading)`);
  ok(Math.abs(calm - 0.6745) < 0.03 && beyond > 0.03 && beyond < 0.065, `THE OWN PART'S TYPICAL DAY IS TYPICAL: half of ${z.length} days are under ${calm.toFixed(3)} deviations and ${(100 * beyond).toFixed(1)}% over two`);
  console.log(`planted loadings: middle ratio ${middle.toFixed(3)} over ${ratio.length}; squared error of the group part ${(errors.scaled / errors.plain).toFixed(3)} of the unscaled one; own days beyond two typical ${(100 * beyond).toFixed(1)}%`);
}

ok(["BANKS - DIVERSIFIED", "SEMICONDUCTORS", "REIT - RETAIL", "  Oil  &  gas ", "<b>x</b>", "", null, 7, "x".repeat(60)].map(LEAF.industryLabel).join("|") === "Banks|Semiconductors|REITs|Oil & gas|||||", "an industry's name is cut at its dash, set in sentence case, and refused when it is not a plain name");

const PLANTS = [
  ["the group's mean includes the name itself", [["if (j !== i && has(E[j][t]))", "if (has(E[j][t]))"]]],
  ["a name is listed among its own others", [["others: set.filter((k) => k !== i).map(", "others: set.map("]]],
  ["the others' market parts are left in", [["after: Math.log1p(v) - b * Math.log1p(market)", "after: Math.log1p(v)"]]],
  ["the others are read with this name's beta", [["after: Math.log1p(v) - b * Math.log1p(market)", "after: Math.log1p(v) - view.beta * Math.log1p(market)"]]],
  ["the loading ignores how many are priced", [["const q = grouped ? reliability(view.shared, K, k) : 1", "const q = 1"]]],
  ["two others are enough", [["  OTHERS: 3,", "  OTHERS: 2,"]]],
  ["the parts add to the log move, not the printed one", [["Math.abs(r) > 1e-9 ? move / r : 1", "1"]]],
  ["the market's simple return is multiplied", [["m = view.beta * Math.log1p(market)", "m = view.beta * market"]]],
  ["an unread group part is called the name's own", [["grouped || alone ? \"own\" : \"rest\"", "\"own\""]]],
  ["a stand-in that runs against the name is used", [["loadingT(f) >= ATTRIB.LOADING_T", "Math.abs(loadingT(f)) >= ATTRIB.LOADING_T"]]],
  ["any stand-in is used, however weak", [["loadingT(f) >= ATTRIB.LOADING_T", "true"]]],
  ["the group's share is of what the market left, not of the whole", [["at((1 - x.fit.r2) * fit.r2, 2)", "at(fit.r2, 2)"]]],
  ["the typical day is a standard deviation", [["ATTRIB.MAD * median(v.map((x) => Math.abs(x - m)))", "Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length)"]]],
  ["the typical day includes the group's part", [["typicalOf(fit ? fit.e : E[i])", "typicalOf(E[i])"]]],
  ["the last session is the first one", [["last = m.length - 1;", "last = 0;"]]],
  ["the industry is asked after the sector", [["[[2, industry.get(lines[i])], [3, sector.get(payload.sectors[payload.sec[i]])]]", "[[3, sector.get(payload.sectors[payload.sec[i]])], [2, industry.get(lines[i])]]"]]],
  ["a group of three is split against its two others", [["const enough = (set) => (set && set.length > ATTRIB.OTHERS ? set : null);", "const enough = (set) => (set && set.length > 1 ? set : null);"], ["othersMean(E, set, i))", "othersMean(E, set, i, 1))"]]],
  ["the label is the commonest line, whatever its share", [["top && top[1].length / set.length >= ATTRIB.LABEL_SHARE", "top"], ["LABEL_SHARE: 0.6", "LABEL_SHARE: 0"]], "label"],
  ["a missing price is a price of zero", [["const v = others ? others(t) : null;", "const v = others ? others(t) ?? 0 : null;"]]],
  ["how the set moves as one counts each name with itself", [["both += (s * s - q) / (n * (n - 1));", "both += (s * s) / (n * n);"]]],
  ["the own part is measured by the night's typical day whatever is priced", [["view.typical * Math.sqrt((1 - held * q) / (1 - held))", "view.typical"]]],
  ["before the first night the rest is called own", [["fitted = view.by !== undefined", "fitted = true"]]],
  ["a name the night cannot read is skipped", [["if (rows.some((x) => !x)) return null;", ""], ["{ t: x.t, r, fit } : null; };", "{ t: x.t, r, fit } : { t: x.t, r: m, fit: marketResidual(m, m) }; };"], ["(known.has(t) ? read(known.get(t)) : null)", "read(known.get(t) || { t, bars: market.bars, breaks: [] })"], ["payload.t.map((t) => known.get(t).industry || null)", "payload.t.map((t) => (known.get(t) || {}).industry || null)"]]],
  ["the reading is of the day before the night's session", [["if (!dates || dates[dates.length - 1] !== payload.basis.to) return null;", "if (!dates) return null;"]]],
  ["a split day is read as a move", [["returnsOn(dates, x.bars, x.breaks), fit", "returnsOn(dates, x.bars, []), fit"]]],
];
for (const [name, transforms] of PLANTS) {
  const M = await loadMutated(PATH, transforms);
  let bad;
  try { bad = battery(M); } catch (error) { bad = ["throws " + error.message]; }
  if (name.startsWith("the label is")) {
    const p = structuredClone(FIX.payload), i = input();
    p.groups[0].m = [0, 1, 2, 3, 4, 5];
    i.names = i.names.map((x, k) => (k < 6 ? { ...x, industry: ["Semiconductors", "Semiconductors", "Semiconductors", "Software", "Computer hardware", "Biotechnology"][k] } : x));
    const view = (L) => L.splitOf({ ...p, split: L.buildSplit({ ...i, payload: p }) }, "SYA101").label;
    ok(view(LEAF) === "Technology", "a group with no line held by 60% of it is named by its sector");
    bad = view(M) === "Technology" ? [] : ["the label"];
  }
  assert.ok(bad.length > 0, `PLANTED BUILD NOT CAUGHT: ${name}`);
  planted++;
}
for (const [name, transforms] of [["printed parts are rounded one by one", [["const left = unitsOf(total, dp) - out.reduce((a, b) => a + b, 0);", "const left = 0; out.forEach((_, i) => { out[i] = unitsOf(values[i], dp); });"]]], ["the difference is put on the last part", [[".sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, Math.max(0, left)).forEach(([, i]) => { out[i]++; })", ".forEach(([, i]) => { if (i === values.length - 1) out[i] += left; })"]]]]) {
  const M = await loadMutated(PATH, transforms), rng = makeRng("attrib:foot-plant");
  let wrong = 0;
  for (let k = 0; k < 500; k++) {
    const parts = [rng.normal() * 0.02, rng.normal() * 0.02, rng.normal() * 0.02, rng.normal() * 0.02], total = parts.reduce((a, b) => a + b, 0), out = M.footed(parts, total, 1);
    if (Math.abs(out.reduce((a, b) => a + b, 0) * 1e3 - LEAF.unitsOf(total, 1)) > 1e-6 || out.some((v, i) => Math.abs(v - parts[i]) >= 0.001 * (1 + 1e-6))) wrong++;
  }
  assert.ok(wrong > 0, `PLANTED BUILD NOT CAUGHT: ${name}`);
  planted++;
}
console.log(`✓ flows-attrib: ${checks} assertions, ${planted} planted wrong builds caught`);
