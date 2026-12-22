import assert from "node:assert/strict";
import * as RF from "../shared/flows-rotation-flow.js";
import { ROTATION_FUNDS, ROTATION_QUADRANTS, conventions, quadOf } from "../shared/flows-rotation.js";
import { validate } from "../shared/flows-contracts.js";
import { productOf } from "../shared/flows-products.js";
import { runRotationFlow, ROTATION_FLOW_CALLS } from "../scripts/flows-legs/rotation-flow.mjs";
import { fakeRotationFlowFeed, fakeFlowRow } from "../scripts/flows-legs/rotation-flow-fake.mjs";
import { flowBody, rotationBody, ROTATION_ROW_CEILING } from "../server/routes/flows-rotation.js";
import { CALL_COST, callModel, NOMINAL_SHAPE } from "../scripts/flows-nightly/vendor-params.mjs";
import { STAGES } from "../scripts/flows-nightly/stages.mjs";
import { loadMutated } from "./truth/mutants.mjs";
import { rotationFlow, rotationSeries, rotationCard } from "./lib/rotation-fixture.mjs";
import { clearTaint } from "../scripts/flows-legs/taint.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const TICKERS = ROTATION_FUNDS.map((f) => f.t);

function referencePoint(p, t, norm, vel, k) {
  const tickers = TICKERS.filter((u) => p.g[u]);
  const x = (j) => {
    let G = 0, N = 0;
    for (const u of tickers) { G += p.g[u][j]; N += p.n[u][j]; }
    return p.n[t][j] - (G > 0 ? (N * p.g[t][j]) / G : 0);
  };
  const lamOf = (h) => 1 - 2 ** (-1 / h);
  const lam = lamOf(63);
  const typical = (j) => {
    let num = 0, den = 0;
    for (let i = 0; i < j; i++) { const w = lam * (1 - lam) ** (j - 1 - i); num += w * p.g[t][i]; den += w; }
    return num / den;
  };
  const stock = [0];
  for (let j = 1; j <= k; j++) stock.push(stock[j - 1] + x(j) / typical(j));
  const ln = lamOf(norm);
  const gap = (j) => {
    let num = 0, den = 0;
    for (let i = 0; i < j; i++) { const w = ln * (1 - ln) ** (j - 1 - i); num += w * stock[i]; den += w; }
    return stock[j] - num / den;
  };
  return { x: gap(k), y: (gap(k) - gap(k - vel)) * (5 / vel) };
}

const detect = (m) => {
  const P = rotationFlow();
  if (m.flowProblems(P).length) return "PROBLEMS: a well-formed payload is refused: " + m.flowProblems(P).join(", ");
  const L = m.flowPlane(P);
  if (L.status !== "ok" || L.funds.length !== 12) return "PLANE: twelve funds with full flow did not all reach the plane";
  if (L.asOf !== P.d[P.d.length - 1]) return "AS OF: the plane is not dated by its last session";
  const aligned = m.alignFlow(P);
  const ex = m.excessFlows(aligned);
  for (let k = 0; k < aligned.dates.length; k++) {
    let sum = 0, G = 0, N = 0;
    for (const t of aligned.tickers) { sum += ex.x[t][k]; G += aligned.g[t][k]; N += aligned.n[t][k]; }
    if (sum !== 0) return `EXACT: the excess flows of ${aligned.dates[k]} add to ${sum} dollars, not zero`;
    for (const t of aligned.tickers) {
      if (!Number.isSafeInteger(ex.x[t][k])) return `EXACT: ${t}'s excess on ${aligned.dates[k]} is not whole dollars`;
      const exact = aligned.n[t][k] - (N * aligned.g[t][k]) / G;
      if (Math.abs(ex.x[t][k] - exact) >= 1) return `SHARE: ${t}'s excess on ${aligned.dates[k]} is ${ex.x[t][k]}, more than a dollar from ${exact}`;
    }
  }
  const flipped = { ...P, n: Object.fromEntries(Object.entries(P.n).map(([t, a]) => [t, a.map((v) => -v)])) };
  const ef = m.excessFlows(m.alignFlow(flipped));
  for (const t of aligned.tickers) if (ef.x[t].some((v, k) => v !== -ex.x[t][k])) return "SIGN: negating every fund's flow does not negate its excess";
  const last = aligned.dates.length - 1;
  for (const c of conventions()) {
    for (const f of L.funds) {
      const got = f.tails[c.norm + "|" + c.vel][L.weeks.length - 1];
      const want = referencePoint(P, f.t, c.norm, c.vel, last);
      if (Math.abs(got.x - want.x) > 1e-6 * Math.max(1, Math.abs(want.x))) return `GAP: ${f.t} at norm ${c.norm} is ${got.x}, the direct sums give ${want.x}`;
      if (Math.abs(got.y - want.y) > 1e-6 * Math.max(1, Math.abs(want.y))) return `VELOCITY: ${f.t} at ${c.norm}|${c.vel} is ${got.y}, the direct sums give ${want.y}`;
    }
  }
  const from = last - 20;
  let stockSum = 0;
  for (const f of L.funds) {
    let want = 0;
    for (let k = from; k <= last; k++) want += ex.x[f.t][k];
    if (f.last.stock !== want) return `STOCK: ${f.t}'s excess over the last 21 sessions is ${f.last.stock}, the sum is ${want}`;
    if (f.last.x !== ex.x[f.t][last] || f.last.g !== aligned.g[f.t][last] || f.last.n !== aligned.n[f.t][last]) return `LAST: ${f.t}'s last session is not the aligned series' last`;
    stockSum += f.last.stock;
  }
  if (stockSum !== 0) return `STOCK: the funds' 21-session excesses add to ${stockSum}, not zero`;
  if (L.group.stockSessions !== 21 || L.group.stockFrom !== aligned.dates[from]) return "STOCK: the stock's window is not the last 21 sessions";
  for (const f of L.funds) {
    if (f.robust !== f.quads.every((q) => q === f.quads[0])) return "ROBUST: a fund is named although a window disagrees";
  }
  const short = { ...P, g: { ...P.g, SIL: P.g.SIL.map((v, i) => (i < 100 ? null : v)) }, n: { ...P.n, SIL: P.n.SIL.map((v, i) => (i < 100 ? null : v)) } };
  const LS = m.flowPlane(short);
  if (LS.absent.SIL !== "short" || LS.funds.some((f) => f.t === "SIL") || LS.funds.length !== 11) return "ABSENT: a fund with too few sessions is drawn, or others were lost";
  const holed = { ...P, g: { ...P.g, GDX: P.g.GDX.map((v, i) => (i === 150 ? null : v)) }, n: { ...P.n, GDX: P.n.GDX.map((v, i) => (i === 150 ? null : v)) } };
  const LH = m.flowPlane(holed);
  if (LH.absent.GDX !== "gaps") return "ALIGN: a fund missing a session the others have is not set aside";
  if (LH.sessions !== P.d.length) return "ALIGN: one fund's missing session removed the session for every fund";
  const failed = { ...P, read: { ...P.read, CPER: "failed" } };
  delete failed.g;
  failed.g = Object.fromEntries(Object.entries(P.g).filter(([t]) => t !== "CPER"));
  failed.n = Object.fromEntries(Object.entries(P.n).filter(([t]) => t !== "CPER"));
  if (m.flowPlane(failed).absent.CPER !== "failed") return "ABSENT: a fund whose read failed is not said to have failed";
  const two = { ...P, g: { SPY: P.g.SPY, QQQ: P.g.QQQ }, n: { SPY: P.n.SPY, QQQ: P.n.QQQ } };
  if (m.flowPlane(two).status !== "unavailable") return "TOO FEW: a plane of two funds was drawn";
  const row = { date: "2026-08-24", call_premium: "1000.00", put_premium: "500.40", net_call_premium: "300.50", net_put_premium: "-100.25" };
  const r1 = m.flowDays({ data: [row] }, "2026-08-24");
  const day = r1.days.get("2026-08-24");
  if (!day || day.g !== 1500 || day.n !== 401) return "READER: a row's gross and directional premium are not read in whole dollars, calls less puts";
  const neg = m.flowDays({ data: [{ ...row, net_call_premium: "-300.50", net_put_premium: "100.00" }] }, "2026-08-24").days.get("2026-08-24");
  if (!neg || neg.n !== -401) return "READER: a negative half dollar of directional premium is not rounded away from zero";
  const bad = [{ ...row, net_call_premium: "1000.01" }, { ...row, put_premium: "-1" }, { ...row, date: "2026-02-30" }, { ...row, call_premium: "x" }];
  const rb = m.flowDays(bad, "2026-08-24");
  if (rb.days.size !== 0 || rb.refused !== 4 || rb.read !== "unshaped") return "READER: a row whose net premium exceeds its premium, a negative premium, an impossible day or a figure that is not a number is kept";
  const late = m.flowDays([{ ...row, date: "2026-08-25" }, row], "2026-08-24");
  if (late.days.has("2026-08-25") || late.days.size !== 1) return "READER: a row after the session is kept";
  if (m.flowDays([], "2026-08-24").read !== "empty" || m.flowDays(null, "2026-08-24").read !== "unshaped") return "READER: an empty read and an unshaped read are not told apart";
  const broken = [
    { ...P, d: [...P.d.slice(0, 5), P.d[3], ...P.d.slice(6)] },
    { ...P, g: { ...P.g, SPY: P.g.SPY.map((v, i) => (i === 7 ? -1 : v)) } },
    { ...P, n: { ...P.n, QQQ: P.n.QQQ.map((v, i) => (i === 9 ? P.g.QQQ[9] + 1 : v)) } },
    { ...P, g: { ...P.g, SPY: P.g.SPY.slice(1) } },
    { ...P, g: { ...P.g, ZZZ: P.g.SPY } },
    { ...P, n: { ...P.n, GLD: P.n.GLD.map((v, i) => (i === 4 ? null : v)) } },
  ];
  for (const b of broken) if (!m.flowProblems(b).length) return "PROBLEMS: a payload with a broken day column, a negative premium, a net past its premium, a short column, an unknown fund or a lone null passes";
  return null;
};

eq(detect(RF), null, "THE CORRECT BUILD PASSES EVERY CHECK OF THE DETECTOR");

{
  eq(RF.ROTATION_FLOW_KEY, "rotation-flow", "KEY: the stored key");
  ok(productOf("rotation-flow") && productOf("rotation-flow").capBytes === RF.ROTATION_FLOW_CAP_BYTES, "REGISTRY: the product is registered with its cap");
  ok(Object.values(RF.ROTATION_FLOW_WHY).every((s) => /^[A-Z].*\.$/.test(s) && !/\b(buy|sell|tape|vendor|will)\b/i.test(s)), "every absence reason is a sentence with no advice or banned word");
  eq(ROTATION_FLOW_CALLS, 12, "CALLS: one read a fund");
  eq(CALL_COST.rotationFlow, 12, "and the call model counts them");
  eq(callModel(NOMINAL_SHAPE).legs.rotationFlow, 12, "in the nightly's legs");
  const st = STAGES.find((s) => s.id === "rotation-flow");
  ok(st && st.isolation === "isolated" && st.publishes.includes("rotation-flow"), "STAGE: an isolated stage that publishes the key");
  ok(ROTATION_QUADRANTS.length === 4 && quadOf({ x: 1, y: 1 }) === 0, "the flow plane names its states with the price plane's quadrants");
}

{
  clearTaint();
  const published = [];
  const built = await runRotationFlow({ uw: fakeRotationFlowFeed({ sessionDate: "2026-08-24" }), sessionDate: "2026-08-24", generatedAt: "2026-08-24T21:45:00.000Z", publish: async (k, p) => published.push([k, p]), fixture: true });
  eq(built.state, "published", "LEG: the fake feed's twelve funds publish");
  eq([published.length, published[0][0]], [1, "rotation-flow"], "one write, of the key");
  const p = published[0][1];
  eq(RF.flowProblems(p), [], "the payload passes its own check");
  eq(built.out.calls, 12, "in twelve calls");
  eq([p.d.length, p.d[p.d.length - 1], p.fixture], [252, "2026-08-24", true], "a year of sessions through the session, stamped as a fixture");
  ok(JSON.stringify(p).length < RF.ROTATION_FLOW_CAP_BYTES, "under its cap");
  const v = validate("rotation-flow", p, { allowSynthetic: true });
  ok(v.ok && !v.structural.length, "CONTRACT: the door's contract accepts it");
  ok(!validate("rotation-flow", { ...p, d: [...p.d].reverse() }, { allowSynthetic: true }).ok, "and refuses a day column out of order");
  ok(!validate("rotation-flow", { ...p, g: { ...p.g, SPY: p.g.SPY.slice(1) } }, { allowSynthetic: true }).ok, "and a column of another length");
  ok(!validate("rotation-flow", { ...p, n: { ...p.n, SPY: p.n.SPY.map((x, i) => (i ? x : 0.5)) } }, { allowSynthetic: true }).ok, "and a figure that is not whole dollars");
  const row = fakeFlowRow("SPY", "2026-08-24");
  const read = RF.flowDays([row], "2026-08-24").days.get("2026-08-24");
  ok(read && read.g > 0 && Math.abs(read.n) <= read.g, "the fake's row reads as a premium and a directional premium inside it");
  const one = [];
  const miss = await runRotationFlow({ uw: fakeRotationFlowFeed({ sessionDate: "2026-08-24", without: ["CPER"] }), sessionDate: "2026-08-24", publish: async (k, q) => one.push(q) });
  eq([miss.state, miss.out.failed, one[0].read.CPER, "CPER" in one[0].g], ["published", 1, "failed", false], "a fund whose read fails is named failed and left out, the rest publish");
  eq(RF.flowPlane(one[0]).absent.CPER, "failed", "and the plane says why it is not drawn");
  const none = [];
  const thin = await runRotationFlow({ uw: fakeRotationFlowFeed({ sessionDate: "2026-08-24", without: TICKERS.slice(2) }), sessionDate: "2026-08-24", publish: async (k, q) => none.push(q) });
  eq([thin.state, none.length], ["thin", 0], "THIN: with two funds read nothing is written, so the stored row stands");
  const late = await runRotationFlow({ uw: fakeRotationFlowFeed({ sessionDate: "2026-08-24" }), sessionDate: "2026-08-24", publish: async () => { throw new Error("no"); }, stop: () => true });
  eq([late.state, late.out.late, late.out.calls], ["thin", 12, 0], "LATE: a passed deadline reads nothing and writes nothing");
  let leaked = null;
  try { await runRotationFlow({ uw: async () => { throw Object.assign(new Error("fixture"), { fixtureLeak: true }); }, sessionDate: "2026-08-24", publish: async () => {} }); } catch (e) { leaked = e; }
  ok(leaked && leaked.fixtureLeak, "a fixture leak is never swallowed");
  clearTaint();
}

{
  eq(ROTATION_ROW_CEILING, 13, "ROUTE: the twelve cards and the stored flow, thirteen rows");
  eq(flowBody(null), { status: "pending", why: "not_stored" }, "no stored flow is pending, never an empty plane");
  eq(flowBody({}).status, "unavailable", "an unreadable stored flow is unavailable");
  const P = rotationFlow({ tilt: { GLD: 0.05 } });
  const B = flowBody(P);
  eq(B.status, "ok", "a stored flow makes a flow plane");
  const L = RF.flowPlane(P);
  for (const f of B.funds) {
    const g = L.funds.find((x) => x.t === f.t);
    ok(!("tails" in f) && [126, 63].every((k) => f.gap[k].length === B.days.length && f.gap[k].every((v, i) => Math.abs(v - g.gap[k][i]) <= 1.001e-3)), "the route sends each day's flow gap to three places and no weekly points");
    for (const c of conventions()) {
      const i = B.days.length - 1, want = g.tails[c.norm + "|" + c.vel][L.weeks.length - 1], x = f.gap[c.norm][i], y = (x - f.gap[c.norm][i - c.vel]) * 5 / c.vel;
      ok(Math.abs(x - want.x) <= 1.001e-3 && Math.abs(y - want.y) <= 2.01e-3 * 5 / c.vel, "and the last point is worked from it, under every window");
    }
  }
  eq(B.stored, { session: P.sessionDate, at: P.generatedAt }, "and names the stored row's session");
  ok(!/"sessionDate"|"generatedAt"/.test(JSON.stringify(B)), "under names the page kernel does not read as the page's own session");
  const cards = new Map(Object.entries(rotationSeries()).map(([t, s]) => [t, rotationCard(s)]));
  const body = rotationBody(cards, P);
  eq([body.status, body.flow.status], ["ok", "ok"], "the route's body carries the price plane and the flow plane");
  ok(JSON.stringify(body).length < 56 * 1024, "in under 56 KiB");
  const gld = L.funds.find((f) => f.t === "GLD");
  ok(gld.quads[0] === 0 || gld.quads[0] === 1, "a fund that leans further than the group every session sits above its norm");
}

const MUTANTS = [
  ["share-by-count", [["const share = apportion(N, tickers.map((t) => g[t][k]));", "const share = apportion(N, tickers.map(() => 1));"]], /SHARE|EXACT/],
  ["no-allocation", [["x[t][k] = n[t][k] - (share ? Number(share[i]) : 0);", "x[t][k] = n[t][k];"]], /EXACT/],
  ["float-share", [["x[t][k] = n[t][k] - (share ? Number(share[i]) : 0);", "x[t][k] = n[t][k] - (G > 0 ? (N * g[t][k]) / G : 0);"]], /EXACT/],
  ["scale-sees-today", [["num = (1 - lam) * num + lam * gs[k - 1];", "num = (1 - lam) * num + lam * gs[k];"]], /GAP/],
  ["no-scale", [["s[k] = s[k - 1] + (typical > 0 ? xs[k] / typical : 0);", "s[k] = s[k - 1] + xs[k];"]], /GAP/],
  ["not-in-days", [[".map((v) => (v === null ? null : v / 100))", ""]], /GAP/],
  ["gaps-drawn", [["    if (keep.every((i) => p.g[t][i] !== null)) tickers.push(t);\n    else absent[t] = \"gaps\";\n", "    tickers.push(t);\n"]], /ALIGN|EXACT|GAP|PLANE|threw/],
  ["short-drawn", [["if (gs.filter((v) => v !== null).length < ROTATION_FLOW_MIN_DAYS) { absent[f.t] = \"short\"; continue; }", ""]], /ABSENT|EXACT|GAP|threw/],
  ["stock-window", [["export const ROTATION_FLOW_STOCK_SESSIONS = 21;", "export const ROTATION_FLOW_STOCK_SESSIONS = 20;"]], /STOCK/],
  ["net-sign", [["const n = dollarsOf(ncp.cents - npp.cents);", "const n = dollarsOf(ncp.cents + npp.cents);"]], /READER/],
  ["calls-only", [["const g = dollarsOf(cp.cents + pp.cents);", "const g = dollarsOf(cp.cents);"]], /READER/],
  ["inconsistent-kept", [[" || Math.abs(ncp.cents) > cp.cents || Math.abs(npp.cents) > pp.cents) { refused++; continue; }", ") { refused++; continue; }"]], /READER/],
  ["late-kept", [["if (realDay(sessionDate) && r.date > sessionDate) continue;", ""]], /READER/],
  ["half-toward-zero", [["const dollarsOf = (cents) => (cents < 0 ? -Math.round(-cents / 100) : Math.round(cents / 100));", "const dollarsOf = (cents) => Math.round(cents / 100);"]], /READER/],
  ["failed-as-missing", [["absent[f.t] = ROTATION_FLOW_WHY[read[f.t]] && read[f.t] !== \"ok\" ? read[f.t] : \"no_flow\";", "absent[f.t] = \"no_flow\";"]], /ABSENT/],
  ["two-fund-plane", [["if (ok.length < ROTATION_MIN_FUNDS) return { tickers: [], dates: [], g: {}, n: {}, absent };", "if (ok.length < 2) return { tickers: [], dates: [], g: {}, n: {}, absent };"], ["if (lively.length < ROTATION_MIN_FUNDS)", "if (lively.length < 2)"]], /TOO FEW/],
  ["lone-null-passes", [["if (!Array.isArray(ns) || gs.some((v, i) => (v === null) !== (ns[i] === null) || (v !== null && Math.abs(ns[i]) > v))) out.push(\"n.\" + t);", "if (!Array.isArray(ns) || gs.some((v, i) => v !== null && ns[i] !== null && Math.abs(ns[i]) > v)) out.push(\"n.\" + t);"]], /PROBLEMS/],
];
for (const [name, transforms, expect] of MUTANTS) {
  const m = await loadMutated("shared/flows-rotation-flow.js", transforms);
  let why;
  try { why = detect(m); } catch (e) { why = "threw " + e.message; }
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null && expect.test(why), `THE PLANTED WRONG BUILD "${name}" FAILS ITS NAMED CHECK`);
}

console.log(`flows-rotation-flow: ${checks} checks passed`);
