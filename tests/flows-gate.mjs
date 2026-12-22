import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SMILE_GATE, GATE_STATES, OPEN_WINDOW, smileGate, kinkWidth, quoteGap, openingExpiry, pathClock, insideWideQuotes, missLine, ownFit, OWN_CURVE_QUOTES } from "../shared/flows-gate.js";
import { SMILE_LINES, quoteSpacing, sigmaFloor, ssviPhi, fitStats, twoSidedOf } from "../shared/flows-quant-smile.js";
import { ENGINE_LINES } from "../shared/flows-quant-engine.js";
import { loadMutated, ROOT } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const LEAF = "shared/flows-gate.js";
const SRC = readFileSync(path.join(ROOT, LEAF), "utf8");
ok(!/^\s*import\s/m.test(SRC), "THE GATE IS A LEAF: it imports nothing, so the Worker, the nightly and the page bundle read one rule");
ok(!/Date\.now|new Date\(\)|Math\.random/.test(SRC), "and it reads no clock and draws no number");

const svi = (o = {}) => ({ method: "svi", n: 20, rmseIvPts: 0.5, fitInSpread: 1, atmIv: 0.3, kq: [-0.19, 0.19], dk: 0.02, params: { a: 0.01, b: 0.1, rho: -0.4, m: 0, sigma: 0.1 }, ...o });
const ssvi = (rho, o = {}) => ({ method: "ssvi", n: 9, rmseIvPts: 0.4, kq: [-0.3, 0.3], dk: 0.02, params: { eta: 1.5, gamma: 0.3, rho, theta: 0.04 }, ...o });
const PHI = 1.5 * Math.pow(0.04, -0.3) * Math.pow(1.04, -0.7);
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
    const v = { none: G.smileGate(null), flat: G.smileGate({ method: "flat" }), bound: G.smileGate(withParams({ sigma: 0.001 })), thin: G.smileGate(svi({ n: 1 })), loose: G.smileGate(svi({ rmseIvPts: 9 })) }[s];
    say(v.state === s && v.sound === false && typeof v.why === "string" && v.why.length > 12 && v.why.length <= 64 && /\.$/.test(v.why), "state " + s + " is unsound and says why in one short sentence");
  }
  say(st(withParams({ sigma: 0.0089 })) === "bound" && st(withParams({ sigma: 0.0091 })) === "sound", "A KINK NARROWER THAN 0.45 OF THE QUOTE SPACING IS THE LIMIT: 0.0089 against a spacing of 0.02 fails and 0.0091 passes");
  say(st(withParams({ sigma: 0.45 * 0.04 }, { dk: 0.04 })) === "sound" && st(withParams({ sigma: 0.45 * 0.04 - 1e-9 }, { dk: 0.04 })) === "bound", "a kink exactly on the line passes, one a hair narrower does not");
  say(st(withParams({ sigma: 0.001, m: 0.25 })) === "bound" && st(withParams({ sigma: 0.001, m: -0.3 })) === "bound" && st(withParams({ sigma: 0.001, m: 2 })) === "bound", "A CORNER BEYOND THE LAST QUOTE IS STILL A CORNER: the curve is drawn and priced past its quotes, so where the corner sits excuses nothing");
  say(st(withParams({ sigma: 0.2, m: 0.25 })) === "sound" && st(withParams({ sigma: 0.2, m: -0.3 })) === "sound", "and a smooth low beyond the quotes is a wing, not a corner");
  say(st(withParams({ rho: 1 })) === "sound" && st(withParams({ rho: -1 })) === "sound" && st(withParams({ rho: -0.9999, sigma: 0.05 })) === "sound", "RHO AT ITS LIMIT ALONE IS A ONE-SIDED CURVE, NOT A KINK");
  say(st(withParams({ rho: -1, sigma: 0.001 })) === "bound", "and a one-sided curve with a sharp kink still fails");
  say(st(withParams({ sigma: 0.0089 }, { method: "svi-repaired" })) === "bound" && st(withParams({ sigma: 0.0091 }, { method: "svi-repaired" })) === "sound", "a repaired fit is held to the same line");
  say(st(withParams({ sigma: 0.0089 }, { dk: null })) === "bound" && st(withParams({ sigma: 0.0091 }, { dk: null })) === "sound", "a card that stores no spacing gives its range over its gaps: 0.38 over 19");
  say(st(withParams({ sigma: 0.017 }, { dk: 0.04 })) === "bound" && st(withParams({ sigma: 0.017 }, { dk: 0.02 })) === "sound", "and the stored spacing wins when there is one");
  say(st(withParams({ sigma: 0.00505 }, { dk: null, kq: null })) === "bound" && st(withParams({ sigma: 0.0051 }, { dk: null, kq: null })) === "sound", "with no range at all the fitter's old floor is the line");
  say(st(withParams({ sigma: 0.004 }, { dk: null, n: 1 })) === "bound" && st(withParams({ sigma: 0.004 }, { dk: null, kq: [0.1, 0.1] })) === "bound" && st(withParams({ sigma: 0.004 }, { dk: 0, kq: [0.1, 0.1] })) === "bound", "and so it is when the range cannot give a spacing");
  say(st(ssvi(-0.9999)) === "bound" && st(ssvi(-0.5)) === "sound", "an SSVI fit is read through its own kink: as wide as the root of one minus rho squared over phi");
  say(Math.abs(G.kinkWidth("ssvi", ssvi(-0.6).params) - 0.8 / PHI) < 1e-12 && G.kinkWidth("ssvi", ssvi(1).params) === 0 && G.kinkWidth("ssvi", ssvi(-0.6, { params: { eta: 1.5, gamma: 0.3, rho: -0.6, theta: 0 } }).params) === null, "with phi from eta, gamma and theta as the fitter writes it");
  say(st(ssvi(-0.9999, { kq: [-0.2, 0.2] })) === "bound" && st(ssvi(0.9999, { kq: [-0.3, 0.2] })) === "bound" && st(ssvi(0.9, { kq: [-0.2, 0.3] })) === "sound", "wherever its corner lies, and on either side");
  say(st({ method: "ssvi", n: 9, rmseIvPts: 0.4, kq: [-0.3, 0.3], dk: 0.02, params: { rho: -0.9999, theta: 0.04, phi: 1 } }) === "sound" && st(ssvi(-0.9999, { dk: null, kq: null })) === "sound", "an SSVI record that cannot give its kink, or its range, fails nothing");
  say(st({ method: "mixture", n: 9, rmseIvPts: 0.4, kq: [-0.2, 0.2], dk: 0.02, params: { rho: 1, sigma: 0, m: 0 } }) === "sound" && G.kinkWidth("mixture", { m: 0, sigma: 0 }) === null, "a mixture has no kink to read");
  say(G.kinkWidth("svi", { m: 0.03, sigma: 0.07 }) === 0.07 && G.kinkWidth("svi-repaired", { sigma: 0.02 }) === 0.02 && G.kinkWidth("svi", { m: 0.03 }) === null && G.kinkWidth("svi", null) === null, "an SVI kink is as wide as sigma");
  say(G.quoteGap(svi()) === 0.02 && Math.abs(G.quoteGap(svi({ dk: null })) - 0.02) < 1e-12 && G.quoteGap(svi({ dk: null, n: null })) === null && G.quoteGap(null) === null, "the spacing is the stored one, else range over gaps, else unknown");
  say(st(svi({ n: 7 })) === "sound" && st(svi({ n: 6 })) === "thin", "an SVI curve needs seven quotes");
  say(st(svi({ method: "svi-repaired", n: 7 })) === "sound" && st(svi({ method: "svi-repaired", n: 6 })) === "thin", "so does a repaired one");
  say(st({ method: "ssvi", n: 4, params: { rho: 0 } }) === "sound" && st({ method: "ssvi", n: 3, params: { rho: 0 } }) === "thin", "an SSVI curve needs four");
  say(st({ method: "mixture", n: 6, params: {} }) === "sound" && st({ method: "mixture", n: 5, params: {} }) === "thin", "a mixture needs six");
  say(st({ method: "curve", base: "essvi", n: 6, rmseIvPts: 0.2, atmIv: 0.15, dk: 0.02, kq: [-0.2, 0.1], params: { sigma: 0.0001 } }) === "sound" && st({ method: "curve", base: "essvi", n: 5, rmseIvPts: 0.2, atmIv: 0.15, params: { sigma: 0.3 } }) === "thin", "A QUOTED CURVE NEEDS SIX, and the corner of the slice beneath it is not its own: it is read at its knots");
  const own = (o) => G.ownFit({ method: "curve", base: "essvi", twoSided: 8, fitInTwoSided: 1, ...o });
  say(own() === true && own({ twoSided: 7 }) === false && own({ twoSided: null }) === false && own({ twoSided: undefined }) === false, "A CURVE IS THE EXPIRY'S OWN FIT FROM EIGHT TWO-SIDED QUOTES: on six or seven it is drawn, and still leans on the slice its neighbours shaped");
  say(own({ fitInTwoSided: 0.8 }) === true && [0.799, null, undefined].every((fitInTwoSided) => own({ fitInTwoSided }) === false), "AND ONLY WHERE FOUR OF THEM IN FIVE LIE INSIDE: a slice whose wing alone was bent is no fit of its own where it missed its quotes before");
  say(own({ base: "svi", twoSided: 7, fitInTwoSided: 0.5 }) === true && G.ownFit(svi()) === true && ["essvi", "essvi-interp", "svi-af", "svi-repaired", "mixture", "flat"].every((method) => G.ownFit({ method, twoSided: 40 }) === false) && G.ownFit(null) === false, "as an SVI fitted to its quotes alone is, with a curve on it or without, and as no borrowed, repaired or mixed fit is");
  const quoted = (o = {}) => svi({ method: "curve", base: "essvi", ...o });
  {
    const kinds = ["svi", "svi-repaired", "ssvi", "mixture", "essvi", "essvi-interp", "svi-af", "flat"], odd = [];
    for (const base of kinds) for (const n of [2, 3, 5, 6, 7, 20]) for (const rmseIvPts of [0.4, 2, 4]) for (const sigma of [0.004, 0.1]) for (const fitInTwoSided of [0.5, 0.9]) {
      const own = base === "ssvi" ? ssvi(sigma < 0.01 ? -0.9999 : -0.5, { n, rmseIvPts, fitInTwoSided, twoSided: n, atmIv: 0.15 }) : svi({ method: base, n, rmseIvPts, fitInTwoSided, twoSided: n, atmIv: 0.15, params: { ...svi().params, sigma } });
      if (G.smileGate({ ...own, method: "curve", base, bent: true }) !== G.smileGate(own) || G.ownFit({ ...own, method: "curve", base, bent: true }) !== G.ownFit(own)) odd.push([base, n, rmseIvPts, sigma]);
    }
    say(odd.length === 0, "A SLICE WHOSE UNQUOTED WING WAS BENT IS JUDGED AS THE SLICE IT IS: its kink, its count of quotes, its line and whether it is a fit of its own, though it is stored as a curve");
    say(st(quoted({ n: 5 })) === "thin" && st(quoted({ n: 5, bent: true })) === "sound" && st(quoted({ n: 5, bent: "yes" })) === "thin" && st({ method: "curve", bent: true, n: 20 }) === "none", "only a true mark counts, and a bent slice that does not say what it was is none");
  }
  const at = (level, rmse) => st(quoted({ atmIv: level, rmseIvPts: rmse }));
  say(at(0.6, 3) === "sound" && at(0.6, 3.001) === "loose" && st(svi({ rmseIvPts: 3 })) === "sound" && st(svi({ rmseIvPts: 3.001 })) === "loose", "a fit more than three volatility points from its quotes is loose");
  say(at(0.15, 1.2) === "sound" && at(0.15, 1.201) === "loose", "AND SO IS A CURVE THAT MISSES BY MORE THAN EIGHT PER CENT OF ITS LEVEL: at fifteen per cent of volatility the line is 1.2 points, where three would be a fifth of the level");
  say(at(1.5, 3) === "sound" && at(1.5, 3.001) === "loose" && at(0.375, 3) === "sound" && at(0.374, 3) === "loose", "whichever is nearer: from 37.5 per cent up the three points stand");
  say([null, undefined, 0, -0.2, "0.15"].every((level) => at(level, 3) === "sound" && at(level, 3.001) === "loose") && G.missLine(null) === 3 && Math.abs(G.missLine({ method: "curve", atmIv: 0.2 }) - 1.6) < 1e-12, "a card that stores no level keeps the three points alone");
  say(["svi", "svi-repaired", "ssvi", "mixture", "essvi", "essvi-interp", "svi-af"].every((method) => [0.05, 0.13, 0.15, 0.37, 0.8, 2].every((atmIv) => [0.5, 1.21, 2.4, 2.99, 3, 3.001, 4].every((rmseIvPts) => st(svi({ method, atmIv, rmseIvPts, fitInTwoSided: 0.2, twoSided: 40 })) === (rmseIvPts > 3 ? "loose" : "sound")))), "A SLICE'S VERDICT IS WHAT IT WAS BEFORE THERE WERE CURVES, AT EVERY LEVEL: the cards in the store, a night with curves off and a live chain hold slices, and none of them is withheld by a curve's line");
  const wide = (o = {}) => svi({ rmseIvPts: 5, fitInSpread: 1, fitInTwoSided: 0.8, twoSided: 10, ...o });
  say(["sound", "loose"].every((state, i) => st(wide({ method: "curve", base: "essvi", atmIv: 0.15, rmseIvPts: 1.5, fitInTwoSided: [0.8, 0.2][i] })) === state), "at a low level too, a curve's miss past the line is excused only inside the spreads of four in five of its quotes");
  say(st(wide()) === "sound" && G.insideWideQuotes(wide()) === true,
    "A FIT FIVE POINTS FROM THE MIDS IS DRAWN WHEN IT SITS INSIDE THE SPREAD OF FOUR IN FIVE OF ITS TWO-SIDED QUOTES: the quotes are wide and do not contradict it");
  say(st(wide({ fitInTwoSided: 0.7999 })) === "loose" && st(wide({ fitInTwoSided: 0.8 })) === "sound", "the share's line is four in five, from both sides");
  say(st(wide({ rmseIvPts: 8 })) === "sound" && st(wide({ rmseIvPts: 8.001 })) === "loose", "and the mids may be no more than eight points away: past that the quotes say too little about the curve");
  say(st(wide({ twoSided: 3, fitInTwoSided: 1 })) === "sound" && st(wide({ twoSided: 2, fitInTwoSided: 1 })) === "loose", "three two-sided quotes at least");
  say(st(wide({ fitInTwoSided: null, twoSided: 0 })) === "loose" && st(wide({ fitInTwoSided: undefined, twoSided: undefined })) === "loose",
    "A CARD STORED BEFORE THE TWO-SIDED SHARE KEEPS THE OLD RULE, and quotes with one side never count: a curve under an ask with no bid is inside any spread");
  say(st(wide({ fitInTwoSided: "0.9", twoSided: "10" })) === "loose", "a share written as text is no share");
  say(st(svi({ rmseIvPts: 1, fitInTwoSided: 0.1, twoSided: 20 })) === "sound", "and the share never withholds a fit close to its mids: tight spreads would fail tight fits");
  say(st(svi({ rmseIvPts: null })) === "sound" && st(svi({ n: null })) === "sound" && st(svi({ n: "3" })) === "sound" && st(withParams({ rho: null, sigma: null })) === "sound" && st(withParams({ m: null, sigma: 0.2 })) === "sound", "A NULL NEVER BECOMES A ZERO: a figure the card does not carry fails nothing");
  say(st(svi({ fitInSpread: 0.1 })) === "sound", "the share of quotes inside their spread is not a check: tight spreads would fail tight fits");
  say(st(withParams({ sigma: 0.001 }, { n: 3, rmseIvPts: 9, dk: 0.02 })) === "bound" && st(svi({ n: 2, rmseIvPts: 9 })) === "thin", "the first failed check names the state: kink, then quotes, then error");
  say(Object.isFrozen(G.smileGate(svi())) && G.smileGate(svi()) === G.smileGate(svi({ n: 30 })), "a verdict is one frozen object per state");

  const rows = (list) => list.map(([dte, sound, gamma], i) => ({ expiry: "e" + i, dte, sound, gamma }));
  const open = (list) => { const r = G.openingExpiry(rows(list)); return r ? r.expiry : null; };
  say(open([[2, true], [7, true], [30, true]]) === "e1", "the page opens on the nearest sound curve from seven days out");
  say(open([[2, true], [6, true], [7, false], [9, false], [18, true], [60, true]]) === "e4", "an unsound expiry is passed over for the next sound one");
  say(open([[7, false], [60, true]]) === "e1" && open([[7, false], [61, true]]) === "e0", "sixty days is the far edge of the window, and it is inside");
  say(open([[6, true], [7, false], [90, true]]) === "e1", "with no sound curve in the window the page opens where it always did, not on a far expiry");
  say(open([[1, true], [3, false]]) === "e1" && open([[5, false]]) === "e0", "with nothing at seven days the last expiry stands");
  say(open([]) === null && G.openingExpiry(null) === null && open([[0, true], [-3, true]]) === null, "no expiry ahead is no choice");
  say(open([[7, "yes"], [30, true]]) === "e1", "only a true sound flag counts");
  say(G.openingExpiry([{ expiry: "a", dte: NaN, sound: true }, null, { expiry: "b", dte: 20, sound: true }]).expiry === "b", "a row with no day count is not a candidate");
  say(open([[7, true, null], [25, true, [0, 2, null]], [40, true, [3]]]) === "e1", "within the window a sound curve that also has dealer gamma by strike opens first, so the rail shows both");
  say(open([[7, true, [0, null]], [25, true, [0, 3]]]) === "e1" && open([[7, true, [0, null]], [25, true, null]]) === "e0", "a column of zeros and gaps is not gamma");
  say(open([[7, true, null], [61, true, [1]]]) === "e0" && open([[7, true, null], [25, false, [1]]]) === "e0", "gamma never pulls the page outside the window or onto an unsound curve");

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

eq(battery({ smileGate, kinkWidth, quoteGap, openingExpiry, pathClock, insideWideQuotes, missLine, ownFit }), [], "the gate holds every line from both sides");
eq(GATE_STATES.slice().sort(), ["bound", "flat", "loose", "none", "sound", "thin"], "six states, and no other");
ok(Object.isFrozen(SMILE_GATE) && Object.isFrozen(SMILE_GATE.MIN_QUOTES) && Object.isFrozen(OPEN_WINDOW), "the lines are frozen");
eq([OPEN_WINDOW.FROM, OPEN_WINDOW.TO], [7, 60], "the opening window is seven to sixty days");

ok(SMILE_GATE.KINK_OVER_SPACING < SMILE_LINES.SIGMA_OVER_SPACING && SMILE_LINES.SIGMA_OVER_SPACING - SMILE_GATE.KINK_OVER_SPACING <= 0.05 + 1e-12, "THE GATE'S LINE SITS JUST INSIDE THE FITTER'S OWN FLOOR: a fit the fitter is allowed to return is never called kinked for rounding");
ok(Math.abs(SMILE_GATE.SIGMA_EDGE - SMILE_LINES.SIGMA_FLOOR * 1.01) < 1e-12, "and with no range, sigma within one per cent of the fitter's absolute floor, which is where a stored, rounded floor lands");
{
  const ks = [-0.2, -0.15, -0.1, -0.05, -0.025, 0, 0.025, 0.05, 0.1, 0.2];
  ok(Math.abs(quoteSpacing(ks) - 0.05) < 1e-12, "the fitter's spacing is the median gap between neighbouring quotes");
  ok(Math.abs(sigmaFloor(ks) - 0.025) < 1e-12, "and its floor is half of it");
  eq(sigmaFloor([0, 0.001, 0.002]), SMILE_LINES.SIGMA_FLOOR, "never under the absolute floor");
  eq([quoteSpacing([0.1]), quoteSpacing([0.1, 0.1]), sigmaFloor([0.1])], [null, null, SMILE_LINES.SIGMA_FLOOR], "one strike, or one strike twice, has no spacing");
  ok(ssviPhi(0.04, 1.5, 0.3) === PHI, "the gate's phi is the fitter's own");
}

ok(SMILE_GATE.WIDE_IN_SPREAD === ENGINE_LINES.FIT_CLEAN_IN_SPREAD, "THE WIDE LINE IS THE ENGINE'S OWN LINE FOR A CLEAN FIT: four in five quotes inside their spread");
{
  const T = 0.1, params = { a: 0.004, b: 0.02, rho: -0.3, m: 0, sigma: 0.15 };
  const iv = (k) => Math.sqrt((params.a + params.b * (params.rho * (k - params.m) + Math.sqrt((k - params.m) ** 2 + params.sigma ** 2))) / T);
  const at = (k, lo, hi, o = {}) => ({ k, iv: iv(k) + 0.06, ivBid: lo === null ? null : iv(k) + lo, ivAsk: hi === null ? null : iv(k) + hi, ...o });
  const pts = [at(-0.2, -0.1, 0.2), at(-0.1, 0.01, 0.2), at(0, -0.05, 0.05), at(0.1, null, 0.2), at(0.2, -0.02, 0.01), at(0.25, -0.01, null)];
  const s = fitStats(params, pts, T);
  ok(s.twoSided === 4 && Math.abs(s.fitInTwoSided - 0.75) < 1e-12 && Math.abs(s.fitInSpread - 5 / 6) < 1e-12,
    "THE FITTER COUNTS TWO-SIDED QUOTES APART: of four quotes with a bid and an ask the fit sits inside three, while the one-sided ask and bid both count as inside the old share");
  const zero = fitStats(params, [at(0, null, 0.1), { k: 0.1, iv: iv(0.1), ivBid: 0, ivAsk: iv(0.1) + 0.1 }], T);
  ok(zero.twoSided === 0 && zero.fitInTwoSided === null, "a zero bid is not a side: with no two-sided quote there is no share, never zero");
  eq(twoSidedOf(s), { fitInTwoSided: s.fitInTwoSided, twoSided: 4 }, "and the slice takes both figures as the fitter gave them");
  eq(twoSidedOf(null), { fitInTwoSided: null, twoSided: null }, "a slice with no statistics takes neither");
}

const PLANTS = [
  ["a kink is called sound", [["  if (kinked(smile)) return verdicts.bound;\n", ""]]],
  ["the kink line is at or below", [[": width < SMILE_GATE.KINK_OVER_SPACING * gap;", ": width <= SMILE_GATE.KINK_OVER_SPACING * gap;"]]],
  ["a corner beyond the last quote passes", [[": width < SMILE_GATE.KINK_OVER_SPACING * gap;", ": width < SMILE_GATE.KINK_OVER_SPACING * gap && Math.abs(fin((smile.params || {}).m) || 0) < 0.19;"]]],
  ["the kink line is a quarter of the spacing", [["KINK_OVER_SPACING: 0.45,", "KINK_OVER_SPACING: 0.25,"]]],
  ["the range over the quote count, not its gaps", [["(hi - lo) / (n - 1)", "(hi - lo) / n"]]],
  ["the stored spacing ignored", [["  if (dk !== null && dk > 0) return dk;\n", ""]]],
  ["a card with no range passes any kink", [["return gap === null ? method !== \"ssvi\" && width <= SMILE_GATE.SIGMA_EDGE :", "return gap === null ? false :"]]],
  ["an SSVI fit is read as an SVI one", [["  if (method !== \"ssvi\") return null;\n", "  if (method !== \"ssvi\") return null;\n  if (true) return fin(p.sigma);\n"]]],
  ["the SSVI kink ignores phi", [["return phi > 0 ? Math.sqrt(Math.max(0, 1 - rho * rho)) / phi : null;", "return phi > 0 ? Math.sqrt(Math.max(0, 1 - rho * rho)) : null;"]]],
  ["an SSVI kink with no total variance is read as zero wide", [[" || !(theta > 0)) return null;", ") return null;"]]],
  ["rho at its limit fails alone", [["  if (kinked(smile)) return verdicts.bound;\n", "  if (kinked(smile) || Math.abs(fin((smile.params || {}).rho) || 0) >= 0.999) return verdicts.bound;\n"]]],
  ["the quote count is not checked", [["if (n !== null && n < min) return verdicts.thin;", ""]]],
  ["an SVI curve is accepted on four quotes", [["MIN_QUOTES: Object.freeze({ svi: 7,", "MIN_QUOTES: Object.freeze({ svi: 4,"]]],
  ["the error line is not checked", [["  if (rmse !== null && rmse > missLine(smile) && !insideWideQuotes(smile)) return verdicts.loose;\n", ""]]],
  ["three points at every level", [["return level !== null && level > 0 ? Math.min(SMILE_GATE.RMSE_PTS, 100 * SMILE_GATE.RMSE_OF_LEVEL * level) : SMILE_GATE.RMSE_PTS;", "return SMILE_GATE.RMSE_PTS;"]]],
  ["the wider of the two lines", [["? Math.min(SMILE_GATE.RMSE_PTS, 100", "? Math.max(SMILE_GATE.RMSE_PTS, 100"]]],
  ["the level read as points", [["100 * SMILE_GATE.RMSE_OF_LEVEL * level", "SMILE_GATE.RMSE_OF_LEVEL * level"]]],
  ["a level of zero withholds everything", [["level !== null && level > 0 ?", "level !== null ?"]]],
  ["the curve's line asked of the slices too", [["  const level = judgedAs(smile) === \"curve\" ? fin(smile.atmIv) : null;", "  const level = fin(smile && smile.atmIv);"]]],
  ["the curve's line asked of the calibrated slices alone", [["judgedAs(smile) === \"curve\" ? fin(smile.atmIv) : null;", "judgedAs(smile) !== \"svi\" ? fin(smile && smile.atmIv) : null;"]]],
  ["a bent slice held to a curve's lines", [["(smile && smile.method === \"curve\" && smile.bent === true ? smile.base : smile ? smile.method : null)", "(smile ? smile.method : null)"]]],
  ["a bent slice's count alone read as its base's", [["  const method = judgedAs(smile), width = kinkWidth(method, smile.params);", "  const method = smile.method, width = kinkWidth(method, smile.params);"]]],
  ["any curve read as its base", [["smile.method === \"curve\" && smile.bent === true ?", "smile.method === \"curve\" ?"]]],
  ["any mark at all bends a curve", [["smile.bent === true ?", "smile.bent ?"]]],
  ["a quoted curve on five quotes", [["\"svi-af\": 7, curve: 6 }", "\"svi-af\": 7, curve: 5 }"]]],
  ["a curve on six quotes is the expiry's own fit", [["fin(smile.twoSided) >= OWN_CURVE_QUOTES", "fin(smile.twoSided) >= 6"]]],
  ["a curve that misses its quotes is the expiry's own fit", [[" && fin(smile.fitInTwoSided) >= SMILE_GATE.WIDE_IN_SPREAD);", ");"]]],
  ["a card that stores no count passes as its own fit", [["fin(smile.twoSided) >= OWN_CURVE_QUOTES", "!Number.isInteger(smile.twoSided) || smile.twoSided >= OWN_CURVE_QUOTES"]]],
  ["a quoted curve is not known", [["\"svi-af\": 7, curve: 6 }", "\"svi-af\": 7 }"]]],
  ["a quoted curve is held to the corner of its slice", [["if (method === \"svi\" || method === \"svi-repaired\"", "if (method === \"curve\" || method === \"svi\" || method === \"svi-repaired\""]]],
  ["a wide fit is never drawn", [[" && !insideWideQuotes(smile)) return verdicts.loose;", ") return verdicts.loose;"]]],
  ["a fit inside any share of its spreads is drawn", [["share >= SMILE_GATE.WIDE_IN_SPREAD", "share >= 0"]]],
  ["no ceiling on a wide fit's error", [["rmse !== null && rmse <= SMILE_GATE.WIDE_RMSE_PTS && two", "rmse !== null && two"]]],
  ["one two-sided quote is enough", [["two >= SMILE_GATE.WIDE_MIN_TWO_SIDED", "two >= 1"]]],
  ["quotes with one side counted", [["share = fin(smile && smile.fitInTwoSided)", "share = fin(smile && smile.fitInSpread)"]]],
  ["the error line is at or above", [["rmse > missLine(smile)", "rmse >= missLine(smile)"]]],
  ["a flat volatility is a sound curve", [["if (m === \"flat\") return verdicts.flat;", "if (m === \"flat\") return verdicts.sound;"]]],
  ["an unknown method is sound", [["if (min === undefined) return verdicts.none;", ""]]],
  ["a missing figure fails the check", [["if (n !== null && n < min) return verdicts.thin;", "if (!(n >= min)) return verdicts.thin;"]]],
  ["a null figure is read as zero", [["const fin = (v) => (typeof v === \"number\" && Number.isFinite(v) ? v : null);", "const fin = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);"]]],
  ["thin is named before the kink", [["  if (kinked(smile)) return verdicts.bound;\n", "  if (n !== null && n < min) return verdicts.thin;\n  if (kinked(smile)) return verdicts.bound;\n"]]],
  ["an unsound verdict carries no reason", [["why: state === \"sound\" ? null : SMILE_WHY[state]", "why: null"]]],
  ["the page opens on the first expiry at seven days whatever its curve", [["list.find((r) => inWindow(r) && gammaOf(r)) || list.find(inWindow) || ", ""]]],
  ["gamma ignored when the page opens", [["list.find((r) => inWindow(r) && gammaOf(r)) || ", ""]]],
  ["a column of zeros counted as gamma", [["Number.isFinite(g) && g !== 0", "Number.isFinite(g)"]]],
  ["the page opens on any sound curve however far", [["const inWindow = (r) => r.sound === true && r.dte >= OPEN_WINDOW.FROM && r.dte <= OPEN_WINDOW.TO;", "const inWindow = (r) => r.sound === true && r.dte >= OPEN_WINDOW.FROM;"]]],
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
