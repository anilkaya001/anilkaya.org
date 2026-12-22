import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadLinked } from "./lib/linked.mjs";
import { card, block, structure } from "./lib/oracle-fixtures.mjs";

const S = (name) => "shared/flows-" + name + ".js";
const LEAF = S("quant-exercise"), BS = S("quant-bs"), ENGINE = S("quant-engine"), CARD = S("quant-card"), ORACLE = S("oracle"), LEG = "scripts/flows-legs/exercise.mjs", PIPE = "scripts/flows-quant-pipeline.mjs";
const ROOTS = [LEAF, BS, ENGINE, CARD, S("quant-smile"), S("quant-density"), S("quant-curve-fit"), S("quant-curve-chain"), S("quant-time"), ORACLE, LEG, PIPE];
const FIX = JSON.parse(readFileSync(new URL("./fixtures-exercise.json", import.meta.url), "utf8"));
const FROM = "2026-12-21";
let checks = 0, planted = 0, asked = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const max = (xs) => xs.reduce((a, b) => Math.max(a, b), -Infinity);
const later = (n) => new Date(Date.parse(FROM + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

const LIMIT = { SYA106: 0.3, SYA107: 0.6, SYA108: 0.15 };

function lattice(S0, K, T, r, q, vol, call, n) {
  const dt = T / n, u = Math.exp(vol * Math.sqrt(dt)), p = (Math.exp((r - q) * dt) - 1 / u) / (u - 1 / u), disc = Math.exp(-r * dt), worth = (x) => Math.max(0, call ? x - K : K - x);
  const free = Float64Array.from({ length: n + 1 }, (_, i) => worth(S0 * u ** (2 * i - n))), held = Float64Array.from(free);
  for (let step = n - 1; step >= 0; step--) for (let i = 0; i <= step; i++) {
    free[i] = Math.max(disc * (p * free[i + 1] + (1 - p) * free[i]), worth(S0 * u ** (2 * i - step)));
    held[i] = disc * (p * held[i + 1] + (1 - p) * held[i]);
  }
  return free[0] - held[0];
}
const PRICED = [[680, 660, 32, 0.0433, 0, 0.14, false], [680, 700, 178, 0.0433, 0.012, 0.16, false], [180, 175, 88, 0.0433, 0, 0.38, false], [40, 36, 60, 0.043, 0.45, 0.8, true], [100, 104, 120, 0.05, 0.03, 0.25, true], [100, 85, 365, 0.05, 0.02, 0.3, false]]
  .map(([S0, K, days, r, q, vol, call]) => ({ S: S0, K, T: days / 365, r, q, vol, call, premium: (lattice(S0, K, days / 365, r, q, vol, call, 900) + lattice(S0, K, days / 365, r, q, vol, call, 901)) / 2 }));

const chainOf = (w) => w.expiries.map((e) => ({ expiry: later(e.days), rows: e.rows.map(([K, type, bid, ask]) => ({ K, type, bid, ask, oi: 500, volume: 100, sym: null, ivSeed: null })) }));
const read = (M, w, o = {}) => M.buildSlices(chainOf(w), { spot: w.spot, asOfMs: M.closeUtcMs(FROM), rate: w.r, ...o }).built;

const symbol = (id, day, type, K) => id + day.slice(2).replace(/-/g, "") + type + String(Math.round(K * 1000)).padStart(8, "0");
function night(M, w, word) {
  const was = process.env.FLOWS_EXERCISE;
  if (word === undefined) delete process.env.FLOWS_EXERCISE; else process.env.FLOWS_EXERCISE = word;
  try {
    const rows = w.expiries.flatMap((e) => e.rows.map(([K, type, bid, ask]) => ({ option_symbol: symbol(w.id, later(e.days), type, K), nbbo_bid: String(bid), nbbo_ask: String(ask), open_interest: "500", volume: "100" }))), rate = { r: w.r, method: "given", n: 1 };
    const prep = M.preparePass({ rowsByTicker: new Map([[w.id, rows]]), sessionDate: FROM, rate, spotOf: () => w.spot, atrOf: () => null, expiriesOf: () => [] }).preps.get(w.id);
    const got = M.engineBlock({ ticker: w.id, sessionDate: FROM, spot: w.spot, atr: null, card: {}, prep, rate, garch: null, law: null, event: null, state: { state: "trending", direction: "bullish", g: 3 }, strikes: [] });
    return { facts: prep.built.map((b) => b.F), stored: got.expiries.map((e) => e.forward.F), says: got.assumptions.early, text: JSON.stringify(got) };
  } finally { if (was === undefined) delete process.env.FLOWS_EXERCISE; else process.env.FLOWS_EXERCISE = was; }
}

function battery(M, stopAtFirst = false) {
  const bad = [];
  const rule = (name, pass) => { asked++; if (pass !== true) { bad.push(name); if (stopAtFirst) throw bad; } };
  rule("THE RIGHT TO EXERCISE EARLY IS WORTH WHAT A LATTICE OF NINE HUNDRED STEPS SAYS, for calls and for puts", PRICED.every((c) => Math.abs(M.exerciseTable({ T: c.T, r: c.r, q: c.q, lo: 0.1, hi: 0.9, call: c.call })(c.S, c.K, c.vol) - c.premium) < 4e-5 * c.S));
  rule("A CALL ON A SHARE THAT PAYS NOTHING IS NEVER WORTH EXERCISING", [90, 100, 110].every((K) => M.exerciseTable({ T: 0.5, r: 0.05, q: 0, lo: 0.1, hi: 0.4, call: true })(100, K, 0.2) < 1e-9));
  for (const w of FIX.worlds) {
    const raw = read(M, w), on = read(M, w, { exercise: M.withoutExercise }), drawn = read(M, w, { exercise: M.withoutExercise, curve: M.curveChain }), true_ = (e, r) => e.rows.find((q) => q[0] === r.K && q[1] === r.type)[4];
    const used = (b) => b.rows.filter((r) => (r.type === "P" ? r.K < b.F * 1.02 : r.K >= b.F * 0.98)), point = (b, K) => { const v = M.sliceVolK(b.slice, Math.log(K / b.F)) * Math.sqrt(b.T), d = Math.log(b.F / K) / v + v / 2; return b.F * b.D * Math.exp(-d * d / 2) / Math.sqrt(2 * Math.PI) * Math.sqrt(b.T) / 100; };
    const premium = (b, e) => max(used(b).map((r) => Math.abs((r.eep || 0) - true_(e, r)) / point(b, r.K))), chance = (b, e) => { const lo = b.points[0].K, hi = b.points[b.points.length - 1].K; return max(e.chance.filter(([x]) => x >= lo && x <= hi).map(([x, p]) => 100 * Math.abs(1 - M.riskNeutralCdf(b.slice, x) - p))); };
    const quotedRows = raw.map((b, i) => ({ ...on[i], rows: b.rows })), kept = read(M, w, { curve: M.curveChain }), all = (list, f) => list.map((b, i) => f(b, w.expiries[i]));
    const [fee, unfee, near, far, sliceNear, sliceFar] = [all(on, premium), all(quotedRows, premium), all(drawn, chance), all(kept, chance), all(on, chance), all(raw, chance)], F = (list) => all(list, (b, e) => Math.abs(b.F - e.F)), [there, away] = [F(on), F(raw)];
    if (process.env.EXERCISE_SHOW && M === pristine) console.log("  " + w.id, w.expiries.map((e, i) => `${e.days}d premium ${unfee[i].toFixed(2)}->${fee[i].toFixed(3)} points, forward ${away[i].toFixed(3)}->${there[i].toFixed(3)}, chance on the slice ${sliceFar[i].toFixed(2)}->${sliceNear[i].toFixed(2)}, on the curve ${far[i].toFixed(2)}->${near[i].toFixed(2)}`).join("; "));
    rule(`${w.id}: THE PREMIUM TAKEN OFF A QUOTE IS THE TRUE ONE to three tenths of what reading it as European costs`, max(fee) < 0.3 * max(unfee));
    rule(`${w.id}: THE FORWARD COMES TO WITHIN A SEVENTH OF ITS ERROR at the last expiry, and is nearer by a third at every one`, there.every((v, i) => v < 0.67 * away[i]) && there[there.length - 1] < away[away.length - 1] / 6.5);
    rule(`${w.id}: THE CHANCE OF FINISHING ABOVE A STRIKE IS OUT BY ${LIMIT[w.id]} POINTS AT MOST on the curve, by six tenths of what it was at most, and by a third over the world`, near.every((v, i) => v < LIMIT[w.id] && v < 0.6 * far[i]) && sliceNear.every((v, i) => v < 0.6 * sliceFar[i]) && max(near) < max(far) / 3);
    rule(`${w.id}: AND NINETY-SEVEN QUOTES IN A HUNDRED LIE AROUND THE CURVE`, drawn.every((b) => { const q = M.quoteScore(b.slice, b.points); return q.inside >= 0.97 * q.n && q.n >= 15; }));
    const both = (b) => b.rows.filter((r) => r.type === "P" && b.rows.some((q) => q.type === "C" && q.K === r.K)).sort((a, c) => Math.abs(a.K - b.F) - Math.abs(c.K - b.F))[0].K;
    const priced = on.flatMap((b) => ["P", "C"].map((type) => {
      const setup = M.labSetup({ asOfMs: M.closeUtcMs(FROM), spot: w.spot, facts: [], state: null, pLaw: null, levels: null, event: null, books: [{ fit: M.expiryFit(b), rows: b.rows }] }), K = both(b);
      return { row: b.rows.find((r) => r.type === type && r.K === K), got: M.priceStructure(setup, { family: type === "P" ? "long-put" : "long-call", expiry: b.expiry, basis: "mid", legs: [{ type, K, side: 1, qty: 1, expiry: b.expiry }] }) };
    }));
    rule(`${w.id}: AN OPTION COSTS WHAT IT TRADES AT, the right to exercise early included, and that part is told apart`, priced.every(({ row, got }) => got.legs[0].bid === row.bid && got.legs[0].ask === row.ask && Math.abs(got.price.mid - (row.bid + row.ask) / 2) < 1e-4 && (row.eep > 0 ? Math.abs(got.legs[0].eep - row.eep) < 1e-4 : got.legs[0].eep === undefined) && Math.abs(got.price.model - got.price.mid) < 0.6 * (row.ask - row.bid)));
    rule(`${w.id}: AND BOUGHT AT THE MIDDLE IT GAINS NOTHING UNDER THE MARKET'S OWN LAW`, priced.every(({ row, got }) => Math.abs(got.ev.q) < 60 * (row.ask - row.bid)) && priced.some(({ row }) => 100 * row.eep > 2 * 60 * (row.ask - row.bid)));
    if (!(w.q > 0)) rule(`${w.id}: no call is marked down where nothing is paid out`, on.every((b) => b.rows.every((r) => r.type !== "C" || !(r.eep > 0.02))));
    const off = JSON.stringify(raw.map((b) => [b.F, b.slice, b.points, b.rows]));
    rule(`${w.id}: WITH NOBODY TO ASK THE QUOTES ARE READ AS THEY WERE`, JSON.stringify(read(M, w, { exercise: null }).map((b) => [b.F, b.slice, b.points, b.rows])) === off && !/"eep"/.test(off));
  }
  {
    const w = FIX.worlds[2], b = read(M, w)[1], at = { S: w.spot, T: b.T, r: w.r, forward: () => ({ F: b.F, D: b.D }) }, one = { K: 180, type: "P", bid: 0, ask: 12 }, wide = { K: 180, type: "P", bid: 11, ask: 12 };
    rule("A QUOTE WITH NO BID KEEPS WHAT IT HAS, and no forward leaves the chain alone", M.withoutExercise([one, wide], at).every((r, i) => (i ? r.eep > 0.05 : r.eep === undefined)) && [{ ...at, forward: () => null }, { ...at, S: 0 }, { ...at, T: 0 }, { ...at, r: NaN }].every((x) => M.withoutExercise([wide], x)[0] === wide));
  }
  {
    rule("ONE WORD TURNS IT ON, AND ANYTHING ELSE READS THE QUOTES AS THEY STAND", ["on", " ON "].every((v) => typeof M.exerciseSolver(v, "SYA108") === "function") && [undefined, null, "", "off", "1", "true", true].every((v) => M.exerciseSolver(v, "SYA108") === null));
    rule("AN INDEX OPTION IS EXERCISED AT EXPIRY ALONE, AND KEEPS ITS QUOTES", ["SPX", "SPXW", "NDX", "RUT", "VIX", "XSP"].every((t) => M.exerciseSolver("on", t) === null) && ["SPY", "QQQ", "IWM"].every((t) => typeof M.exerciseSolver("on", t) === "function"));
    let calls = 0;
    const w = FIX.worlds[1], keeper = M.exerciseKeeper((rows, at) => { calls++; return M.withoutExercise(rows, at); }), first = read(M, w, { exercise: keeper.take }), again = read(M, w, { exercise: keeper.take }), other = read(M, FIX.worlds[2], { exercise: keeper.take }), of = (list) => JSON.stringify(list.map((b) => [b.F, b.slice, b.rows]));
    rule("AN EXPIRY READ TWICE A NIGHT IS WORKED OUT ONCE, and another name's is its own", of(first) === of(again) && of(first) === of(read(M, w, { exercise: M.withoutExercise })) && of(other) === of(read(M, FIX.worlds[2], { exercise: M.withoutExercise })) && calls === 6 && keeper.tally.chains === 6 && keeper.tally.again === 3);
    const broken = M.exerciseKeeper(() => { throw new Error("no answer"); });
    let kept = null;
    try { kept = read(M, w, { exercise: broken.take }); } catch { kept = null; }
    rule("ONE THAT CANNOT BE WORKED OUT IS READ AS QUOTED AND COUNTED", kept !== null && of(kept) === of(read(M, w)) && broken.tally.failed === 3);
    rule("AND THE LINE SAYS SO", M.exerciseLine("on", { chains: 9, ms: 12.4, failed: 1 }) === "  early exercise (on): taken off the quotes of 9 expiry chain(s), 12ms of CPU, 1 failed and read as quoted");
  }
  {
    const at = { S: 100, r: 0.04 }, paid = (T, sum, width, first) => { const F = 100 * Math.exp(at.r * T - sum); return M.paidOut({ ...at, F, T, width: width * F, first }); }, first = { F: 100 * Math.exp(at.r * 0.02 - 0.03), T: 0.02, width: 0 };
    rule("A YIELD IS BELIEVED WHERE IT STANDS CLEAR OF THE QUOTES AND OF THE SPOT: six thousandths are half believed at the first expiry, which three times what the spot may be off, and six hundredths wholly", Math.abs(paid(0.02, 0.006, 0) / 0.003 - 1) < 1e-9 && Math.abs(paid(0.02, 0.06, 0) / 0.06 - 1) < 0.011 && Math.abs(paid(0.02, 0.06, 0.02) / 0.03 - 1) < 0.02 && paid(0.02, 0, 0.1) < 1e-15 && paid(0.02, -0.06, 0) < -0.059);
    rule("PAST THE FIRST EXPIRY IT IS COUNTED FROM THAT ONE'S FORWARD, WHERE A SPOT THAT IS OFF CANNOT REACH IT", Math.abs(paid(0.1, 0.034, 0, first) - paid(0.02, 0.03, 0) - 0.004) < 1e-12 && Math.abs(paid(0.1, 0.034, 0.004, first) - paid(0.02, 0.03, 0) - 0.002) < 1e-9);
    const T = 0.1, F = 101, S = 1.003 * F * Math.exp(-at.r * T), one = { K: 104, type: "P", bid: 6.4, ask: 6.6 }, D = Math.exp(-at.r * T), vol = M.impliedVolB76(F, D, one.K, T, 6.5, "P"), q = M.paidOut({ F, S, T, r: at.r, width: 0 }) / T;
    rule("THE RIGHT IS PRICED WHERE THE FORWARD STANDS, not at a spot three thousandths above it", Math.abs(M.withoutExercise([one], { S, T, r: at.r, forward: () => ({ F, D }) })[0].eep / M.exerciseTable({ T, r: at.r, q, lo: vol, hi: vol, call: false })(F * Math.exp((q - at.r) * T), one.K, vol) - 1) < 1e-9);
    const w = FIX.worlds[0], off = read(M, { ...w, spot: w.spot * 1.0005 }, { exercise: M.withoutExercise, curve: M.curveChain }), out = (b, e) => { const lo = b.points[0].K, hi = b.points[b.points.length - 1].K; return max(e.chance.filter(([x]) => x >= lo && x <= hi).map(([x, p]) => 100 * Math.abs(1 - M.riskNeutralCdf(b.slice, x) - p))); };
    rule("A SPOT READ A MINUTE OFF THE QUOTES DOES NOT PASS FOR A YIELD", off.every((b, i) => out(b, w.expiries[i]) < LIMIT.SYA106 + 0.05));
  }
  {
    const w = FIX.worlds[1], off = night(M, w, undefined), on = night(M, w, "on"), near = (list) => list.every((F, i) => Math.abs(F / w.expiries[i].F - 1) < 2e-3);
    rule("THE NIGHT READS BOTH THE FACTS AND THE STRUCTURES THAT WAY, or neither", near(on.facts) && near(on.stored) && !near(off.facts) && !near(off.stored) && night(M, w, "off").text === off.text);
    rule("AND THE CARD SAYS WHICH", on.says === "priced" && off.says === undefined);
  }
  {
    const told = (leg) => { const c = card({ engine: block({ structures: [structure({ legs: [{ ...structure().legs[0], ...leg }] })] }) }), r = M.callsFor(c, null, { ticker: "SYO001" }); return r.calls[0]; };
    const plain = told({}), early = told({ model: structure().legs[0].model + 0.2, eep: 0.2 });
    rule("A FAIR VOLATILITY IS READ OFF THE PRICE LESS THAT RIGHT", !!plain && !!early && early.fairIv === plain.fairIv && early.edgeVol === plain.edgeVol);
  }
  return bad;
}

const pristine = await loadLinked(ROOTS);
ok(FIX.provenance.sha256 === createHash("sha256").update(readFileSync(new URL("./gen-exercise-fixtures.py", import.meta.url))).digest("hex"), "the fixture was written by the committed generator");
ok(FIX.provenance.premiumAgainstLattice < 3e-6 && FIX.provenance.europeanAgainstClosedForm < 3e-6, "whose own answers agree with a lattice of four thousand steps and with the closed form");
assert.deepEqual(battery(pristine), [], "THE QUOTES OF AN AMERICAN OPTION ARE READ AS WHAT THEY ARE");
checks += asked;

const PLANTS = [
  ["the premium added to the quotes", { [BS]: [["bid: Math.max(0, row.bid - row.eep), ask: Math.max(0, row.ask - row.eep)", "bid: row.bid + row.eep, ask: row.ask + row.eep"]] }],
  ["the forward read off the quotes as they stand", { [ENGINE]: [["parityInput(list.map(asEuropean), S, T)", "parityInput(list, S, T)"]] }],
  ["the smile fitted to the quotes as they stand", { [ENGINE]: [["rows: traded.map(asEuropean) });", "rows: traded });"]] }],
  ["exercise never better than waiting", { [LEAF]: [["FREE[j] = wait > NOW[j] ? wait : NOW[j];", "FREE[j] = wait;"]] }],
  ["the yield and the rate changed over", { [LEAF]: [["return clear(r * T - Math.log(F / S),", "return clear(Math.log(F / S) - r * T,"]] }],
  ["the yield taken for nothing", { [LEAF]: [["const q = paidOut({ F, S, T, r, width, first: opening }) / T,", "const q = 0,"]] }],
  ["a yield believed whatever the quotes can show", { [LEAF]: [["paid * paid * paid / (paid * paid + blur * blur)", "paid"]] }],
  ["the spot taken as exact", { [LEAF]: [["SPOT_BLUR: 2e-3,", "SPOT_BLUR: 0,"]] }],
  ["every expiry's yield read off the spot", { [LEAF]: [["  if (!first) return clear(", "  return clear("]] }],
  ["the engine names no first expiry", { [ENGINE]: [["first: input.first || null }) : clean;", "first: null }) : clean;"]] }],
  ["the exercise read at a spot the forward does not stand on", { [LEAF]: [["at = F * Math.exp((q - r) * T),", "at = S,"]] }],
  ["one round and no more", { [LEAF]: [["ROUNDS: 6,", "ROUNDS: 1,"]] }],
  ["puts alone marked down", { [LEAF]: [["C: q > 0 ? exerciseTable(", "C: false ? exerciseTable("]] }],
  ["calls and puts changed over", { [LEAF]: [["sign = call ? 1 : -1;", "sign = call ? -1 : 1;"]] }],
  ["the coarse grid averaged in, not taken away", { [LEAF]: [["2 * a - b; });", "(a + b) / 2; });"]] }],
  ["every strike at one volatility", { [LEAF]: [["table(at, row.K, nearest(vols, row.K))", "table(at, row.K, hi)"]] }],
  ["the grid read at the strike over the spot", { [LEAF]: [["const z = Math.log(S / K) /", "const z = Math.log(K / S) /"]] }],
  ["the price shown without the right to exercise", { [ENGINE]: [["q = { bid: row.bid, ask: row.ask, oi: row.oi,", "q = { bid: held.bid, ask: held.ask, oi: row.oi,"]] }],
  ["the model's price short of that right", { [ENGINE]: [["black76(e.slice.F, e.slice.D, l.K, iv, T, l.type) + (qt ? qt.eep : 0);", "black76(e.slice.F, e.slice.D, l.K, iv, T, l.type);"]] }],
  ["the right to exercise counted as a loss", { [ENGINE]: [["const evQ = (D * eQ - cost + early) * LOT;", "const evQ = (D * eQ - cost) * LOT;"]] }],
  ["that right not told apart", { [ENGINE]: [["...(l.eep > 0 ? { eep: rp(l.eep) } : {}), ", ""]] }],
  ["a fair volatility read off the whole price", { [ORACLE]: [["l.model - (l.eep > 0 ? l.eep : 0) + l.side", "l.model + l.side"]] }],
  ["a quote with no bid marked down", { [LEAF]: [["const quoted = (row) => fin(row.bid) && row.bid > 0 && ", "const quoted = (row) => fin(row.bid) && "]] }],
  ["the facts read off the quotes as they stand", { [PIPE]: [["curve: curveSolver(process.env.FLOWS_CURVE), exercise: exerciseSolver(process.env.FLOWS_EXERCISE, ticker) });", "curve: curveSolver(process.env.FLOWS_CURVE) });"]] }],
  ["the structures priced off the quotes as they stand", { [PIPE]: [["curve: curveSolver(process.env.FLOWS_CURVE), exercise: exerciseSolver(process.env.FLOWS_EXERCISE, ticker),", "curve: curveSolver(process.env.FLOWS_CURVE),"]] }],
  ["the card silent about it", { [CARD]: [["...(extra.early ? { early: \"priced\" } : {}), ", ""]] }],
  ["any word turns it on", { [LEG]: [["value.trim().toLowerCase() === \"on\" ? \"on\" : \"off\"", "value.trim().toLowerCase() !== \"off\" ? \"on\" : \"off\""]] }],
  ["index options marked down too", { [LEG]: [[" && !AT_EXPIRY.has(ticker) ? KEEPER.take : null", " ? KEEPER.take : null"]] }],
  ["each fit works it out again", { [LEG]: [["      held.set(key, Float64Array.from(got, (row) => (row.eep > 0 ? row.eep : 0)));\n", ""]] }],
  ["an expiry known without its strikes and prices", { [LEG]: [["  for (const row of rows) nums.push(row.K, row.type === \"C\" ? 1 : 0, told(row.bid), told(row.ask));\n", ""], ["const f = forward(rows) || {}, nums = [S, T, r, told(f.F), told(f.D), ...(first ? [first.F, first.T, widthOfForward(first.rows)] : [])];", "const nums = [1];"]] }],
  ["a failure stops the night", { [LEG]: [["try { got = solve(rows, at); } catch { tally.failed++; got = rows; }", "got = solve(rows, at);"]] }],
];
const only = process.env.EXERCISE_PLANT ? new RegExp(process.env.EXERCISE_PLANT) : null;
for (const [name, transforms] of PLANTS) {
  if (only && !only.test(name)) continue;
  let found;
  try { found = battery(await loadLinked(ROOTS, transforms, ++planted), !process.env.EXERCISE_SHOW); } catch (e) { if (!Array.isArray(e)) { if (/mutant did not apply/.test(e.message)) throw e; found = ["crashed: " + String(e.message).slice(0, 100)]; } else found = e; }
  assert.ok(found.length > 0, "PLANTED WRONG BUILD FAILS: " + name + " (nothing was reported)");
  if (process.env.EXERCISE_SHOW) console.log("  " + name + " -> " + found.map((x) => x.slice(0, 90)).join(" | "));
}
console.log(`✓ flows-exercise: ${checks} assertions, ${planted} planted wrong builds each failed: the premium for early exercise taken off a chain's quotes before the forward and the smile are read, against three worlds priced by finite differences, with the traded price kept as the cost, the switch, one answer a chain a night and a failure that reads the quotes as they stand`);
