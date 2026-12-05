import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SMILE_GATE, GATE_STATES, OPEN_WINDOW, smileGate, openingExpiry, pathClock } from "../shared/flows-gate.js";
import { SMILE_LINES } from "../shared/flows-quant-smile.js";
import { loadMutated, ROOT } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const LEAF = "shared/flows-gate.js";
const SRC = readFileSync(path.join(ROOT, LEAF), "utf8");
ok(!/^\s*import\s/m.test(SRC), "THE GATE IS A LEAF: it imports nothing, so the Worker, the nightly and the page bundle read one rule");
ok(!/Date\.now|new Date\(\)|Math\.random/.test(SRC), "and it reads no clock and draws no number");

const svi = (o = {}) => ({ method: "svi", n: 20, rmseIvPts: 0.5, fitInSpread: 1, atmIv: 0.3, params: { a: 0.01, b: 0.1, rho: -0.4, m: 0, sigma: 0.1 }, ...o });
const withParams = (p, o = {}) => svi({ ...o, params: { ...svi().params, ...p } });

function battery(G) {
  const out = [];
  const say = (c, m) => { if (!c) out.push(m); };
  const st = (s) => G.smileGate(s).state;
  say(st(svi()) === "sound", "an ordinary fit is sound");
  say(G.smileGate(svi()).sound === true && G.smileGate(svi()).why === null, "a sound verdict carries no reason");
  say(st(null) === "none" && st(undefined) === "none" && st("svi") === "none" && st({}) === "none" && st({ method: 7 }) === "none", "no smile, or one with no method, is none");
  say(st({ method: "spline", n: 60 }) === "none", "a method the gate does not know is none");
  say(st({ method: "flat", n: 20, params: { sigma: 0.3 } }) === "flat", "one published volatility is flat, never a curve");
  for (const s of ["none", "flat", "bound", "thin", "loose"]) {
    const v = { none: G.smileGate(null), flat: G.smileGate({ method: "flat" }), bound: G.smileGate(withParams({ rho: 1 })), thin: G.smileGate(svi({ n: 1 })), loose: G.smileGate(svi({ rmseIvPts: 9 })) }[s];
    say(v.state === s && v.sound === false && typeof v.why === "string" && v.why.length > 12 && v.why.length <= 64 && /\.$/.test(v.why), "state " + s + " is unsound and says why in one short sentence");
  }
  say(st(withParams({ rho: 0.9989 })) === "sound" && st(withParams({ rho: 0.999 })) === "bound", "rho at 0.999 is the limit, 0.9989 is inside it");
  say(st(withParams({ rho: -0.9989 })) === "sound" && st(withParams({ rho: -0.999 })) === "bound" && st(withParams({ rho: -1 })) === "bound", "and the same on the put side");
  say(st(withParams({ sigma: 0.0051 })) === "sound" && st(withParams({ sigma: 0.00505 })) === "bound" && st(withParams({ sigma: 0.005 })) === "bound", "sigma at its floor is the limit");
  say(st(withParams({ sigma: 0.005 }, { method: "svi-repaired" })) === "bound", "a repaired fit at the floor is at the limit too");
  say(st({ method: "ssvi", n: 9, rmseIvPts: 0.4, params: { rho: -0.999, theta: 0.02, phi: 1 } }) === "bound", "an SSVI fit with rho at its limit is bound");
  say(st({ method: "ssvi", n: 9, rmseIvPts: 0.4, params: { rho: -0.5, theta: 0.02, phi: 1, sigma: 0.001 } }) === "sound", "sigma is not an SSVI parameter, so it is not read there");
  say(st({ method: "mixture", n: 9, rmseIvPts: 0.4, params: { rho: 1, sigma: 0 } }) === "sound", "a mixture has neither parameter, so neither is read");
  say(st(svi({ n: 7 })) === "sound" && st(svi({ n: 6 })) === "thin", "an SVI curve needs seven quotes");
  say(st(svi({ method: "svi-repaired", n: 7 })) === "sound" && st(svi({ method: "svi-repaired", n: 6 })) === "thin", "so does a repaired one");
  say(st({ method: "ssvi", n: 4, params: { rho: 0 } }) === "sound" && st({ method: "ssvi", n: 3, params: { rho: 0 } }) === "thin", "an SSVI curve needs four");
  say(st({ method: "mixture", n: 6, params: {} }) === "sound" && st({ method: "mixture", n: 5, params: {} }) === "thin", "a mixture needs six");
  say(st(svi({ rmseIvPts: 3 })) === "sound" && st(svi({ rmseIvPts: 3.001 })) === "loose", "a fit more than three volatility points from its quotes is loose");
  say(st(svi({ rmseIvPts: null })) === "sound" && st(svi({ n: null })) === "sound" && st(svi({ n: "3" })) === "sound" && st(withParams({ rho: null, sigma: null })) === "sound", "A NULL NEVER BECOMES A ZERO: a figure the card does not carry fails nothing");
  say(st(svi({ fitInSpread: 0.1 })) === "sound", "the share of quotes inside their spread is not a check: tight spreads would fail tight fits");
  say(st(withParams({ rho: 0.9995 }, { n: 2, rmseIvPts: 9 })) === "bound" && st(svi({ n: 2, rmseIvPts: 9 })) === "thin", "the first failed check names the state: limit, then quotes, then error");
  say(Object.isFrozen(G.smileGate(svi())) && G.smileGate(svi()) === G.smileGate(svi({ n: 30 })), "a verdict is one frozen object per state");

  const rows = (list) => list.map(([dte, sound], i) => ({ expiry: "e" + i, dte, sound }));
  const open = (list) => { const r = G.openingExpiry(rows(list)); return r ? r.expiry : null; };
  say(open([[2, true], [7, true], [30, true]]) === "e1", "the page opens on the nearest sound curve from seven days out");
  say(open([[2, true], [6, true], [7, false], [9, false], [18, true], [60, true]]) === "e4", "an unsound expiry is passed over for the next sound one");
  say(open([[7, false], [60, true]]) === "e1" && open([[7, false], [61, true]]) === "e0", "sixty days is the far edge of the window, and it is inside");
  say(open([[6, true], [7, false], [90, true]]) === "e1", "with no sound curve in the window the page opens where it always did, not on a far expiry");
  say(open([[1, true], [3, false]]) === "e1" && open([[5, false]]) === "e0", "with nothing at seven days the last expiry stands");
  say(open([]) === null && G.openingExpiry(null) === null && open([[0, true], [-3, true]]) === null, "no expiry ahead is no choice");
  say(open([[7, "yes"], [30, true]]) === "e1", "only a true sound flag counts");
  say(G.openingExpiry([{ expiry: "a", dte: NaN, sound: true }, null, { expiry: "b", dte: 20, sound: true }]).expiry === "b", "a row with no day count is not a candidate");

  const a = Date.parse("2026-08-24T13:31:00Z"), b = Date.parse("2026-08-24T20:00:00Z");
  const ck = G.pathClock({ startedAt: "2026-08-24T13:31:00Z", endedAt: "2026-08-24T20:00:00Z", minutes: 160 });
  say(ck.start === a && ck.end === b && ck.exact === true, "a path with both ends has an exact clock");
  say(ck.at(77, 78) === b && ck.at(0, 78) === a + (b - a) / 78 && Math.abs(ck.at(38, 78) - (a + 39 * (b - a) / 78)) < 1e-6, "each step ends at its share of the span, the last one at the last print");
  say(ck.at(78, 78) === null && ck.at(-1, 78) === null && ck.at(0, 0) === null, "a step outside the series has no time");
  const open1 = G.pathClock({ startedAt: "2026-08-24T13:31:00Z", minutes: 160 });
  say(open1.start === a && open1.end === null && open1.exact === false && open1.at(10, 78) === null, "WITH NO END THE CLOCK INVENTS NONE: the count of active minutes is not a span");
  say(G.pathClock({ startedAt: "2026-08-24T13:31:00Z", endedAt: "2026-08-24T13:31:00Z" }).end === null && G.pathClock({ startedAt: "2026-08-24T13:31:00Z", endedAt: "2026-08-24T13:00:00Z" }).end === null, "an end at or before the start is no end");
  say(G.pathClock({ endedAt: "2026-08-24T20:00:00Z" }).start === null && G.pathClock({ endedAt: "2026-08-24T20:00:00Z" }).end === null, "and an end with no start is no clock");
  say(G.pathClock(null).start === null && G.pathClock({ startedAt: "soon" }).start === null, "an unreadable start is null, never zero");
  return out;
}

eq(battery({ smileGate, openingExpiry, pathClock }), [], "the gate holds every line from both sides");
eq(GATE_STATES.slice().sort(), ["bound", "flat", "loose", "none", "sound", "thin"], "six states, and no other");
ok(Object.isFrozen(SMILE_GATE) && Object.isFrozen(SMILE_GATE.MIN_QUOTES) && Object.isFrozen(OPEN_WINDOW), "the lines are frozen");
eq([OPEN_WINDOW.FROM, OPEN_WINDOW.TO], [7, 60], "the opening window is seven to sixty days");

ok(SMILE_GATE.RHO_EDGE === SMILE_LINES.SSVI_RHO_MAX, "THE GATE'S LIMIT IS THE FITTER'S OWN: rho at the bound the fitter clamps to");
ok(Math.abs(SMILE_GATE.SIGMA_EDGE - SMILE_LINES.SIGMA_FLOOR * 1.01) < 1e-12, "and sigma within one per cent of the fitter's floor, which is where a stored, rounded floor lands");

const PLANTS = [
  ["a fit at the limit of rho is called sound", [["if (m !== \"mixture\" && rho !== null && Math.abs(rho) >= SMILE_GATE.RHO_EDGE) return verdicts.bound;", ""]]],
  ["sigma at its floor is called sound", [["if ((m === \"svi\" || m === \"svi-repaired\") && sigma !== null && sigma <= SMILE_GATE.SIGMA_EDGE) return verdicts.bound;", ""]]],
  ["the rho line is read without its sign", [["Math.abs(rho) >= SMILE_GATE.RHO_EDGE", "rho >= SMILE_GATE.RHO_EDGE"]]],
  ["the limit is strict", [["Math.abs(rho) >= SMILE_GATE.RHO_EDGE", "Math.abs(rho) > SMILE_GATE.RHO_EDGE"]]],
  ["the quote count is not checked", [["if (n !== null && n < min) return verdicts.thin;", ""]]],
  ["an SVI curve is accepted on four quotes", [["MIN_QUOTES: Object.freeze({ svi: 7,", "MIN_QUOTES: Object.freeze({ svi: 4,"]]],
  ["the error line is not checked", [["if (rmse !== null && rmse > SMILE_GATE.RMSE_PTS) return verdicts.loose;", ""]]],
  ["the error line is at or above", [["rmse > SMILE_GATE.RMSE_PTS", "rmse >= SMILE_GATE.RMSE_PTS"]]],
  ["a flat volatility is a sound curve", [["if (m === \"flat\") return verdicts.flat;", "if (m === \"flat\") return verdicts.sound;"]]],
  ["an unknown method is sound", [["if (min === undefined) return verdicts.none;", ""]]],
  ["a missing figure fails the check", [["if (n !== null && n < min) return verdicts.thin;", "if (!(n >= min)) return verdicts.thin;"]]],
  ["a null figure is read as zero", [["const fin = (v) => (typeof v === \"number\" && Number.isFinite(v) ? v : null);", "const fin = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);"]]],
  ["thin is named before the limit", [["  if (m !== \"mixture\" && rho !== null && Math.abs(rho) >= SMILE_GATE.RHO_EDGE) return verdicts.bound;", "  if (n !== null && n < min) return verdicts.thin;\n  if (m !== \"mixture\" && rho !== null && Math.abs(rho) >= SMILE_GATE.RHO_EDGE) return verdicts.bound;"]]],
  ["an unsound verdict carries no reason", [["why: state === \"sound\" ? null : SMILE_WHY[state]", "why: null"]]],
  ["the page opens on the first expiry at seven days whatever its curve", [["list.find((r) => r.sound === true && r.dte >= OPEN_WINDOW.FROM && r.dte <= OPEN_WINDOW.TO) || ", ""]]],
  ["the page opens on any sound curve however far", [["r.sound === true && r.dte >= OPEN_WINDOW.FROM && r.dte <= OPEN_WINDOW.TO", "r.sound === true && r.dte >= OPEN_WINDOW.FROM"]]],
  ["the window ends before sixty days", [["r.dte <= OPEN_WINDOW.TO", "r.dte < OPEN_WINDOW.TO"]]],
  ["a truthy sound flag counts", [["r.sound === true &&", "r.sound &&"]]],
  ["the clock takes the active minutes for its span", [["const start = Number.isFinite(a) ? a : null, end = start !== null && Number.isFinite(b) && b > start ? b : null;", "const start = Number.isFinite(a) ? a : null, end = start !== null && Number.isFinite(b) && b > start ? b : start !== null && path && path.minutes > 0 ? start + path.minutes * 60000 : null;"]]],
  ["an end before the start is kept", [["Number.isFinite(b) && b > start ? b : null", "Number.isFinite(b) ? b : null"]]],
  ["a step's time is its start, not its end", [["start + (i + 1) * (end - start) / n", "start + i * (end - start) / n"]]],
  ["a step past the series has a time", [[" || i >= n ? null", " ? null"]]],
];
for (const [name, transforms] of PLANTS) {
  const G = await loadMutated(LEAF, transforms);
  const failed = battery(G);
  ok(failed.length > 0, `planted wrong build "${name}" is caught (${failed[0] || "NOT CAUGHT"})`);
}

console.log(`flows-gate: ${checks} checks passed - the gate's lines from both sides, the opening expiry, the path clock, and ${PLANTS.length} planted wrong builds`);
