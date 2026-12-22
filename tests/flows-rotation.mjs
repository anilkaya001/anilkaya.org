import assert from "node:assert/strict";
import * as R from "../shared/flows-rotation.js";
import { loadMutated } from "./truth/mutants.mjs";
import { rotationSeries, rotationCard, rotationFlow } from "./lib/rotation-fixture.mjs";
import zlib from "node:zlib";
import { ROTATION_BODY, flowsRotationRows, kept, rotationBody } from "../server/routes/flows-rotation.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const same = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const near = (a, b, m) => { assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${m}: ${a} against ${b}`); checks++; };

function reference(series, tickers, norm) {
  const n = series[tickers[0]].d.length, mean = Array.from({ length: n }, (_, j) => tickers.reduce((a, u) => a + Math.log(series[u].c[j]), 0) / tickers.length);
  const lam = 1 - 2 ** (-1 / norm), weight = Array.from({ length: n }, (_, i) => lam * (1 - lam) ** i);
  const gap = (t, j) => {
    let num = 0, den = 0;
    for (let i = 0; i < j; i++) {
      const w = weight[j - 1 - i];
      num += w * (Math.log(series[t].c[i]) - mean[i]);
      den += w;
    }
    return 100 * (Math.log(series[t].c[j]) - mean[j] - num / den);
  };
  return { gap, at: (t, k, vel) => ({ x: gap(t, k), y: (gap(t, k) - gap(t, k - vel)) * (5 / vel) }) };
}

const detect = (m) => {
  const S = rotationSeries();
  const tickers = m.ROTATION_FUNDS.map((f) => f.t);
  const P = m.plane(S);
  if (P.status !== "ok" || P.funds.length !== 12) return "PLANE: twelve funds with full history did not all reach the plane";
  const last = S.SPY.d.length - 1;
  if (P.asOf !== S.SPY.d[last]) return "AS OF: the plane is not dated by its last close";
  const refs = { 126: reference(S, tickers, 126), 63: reference(S, tickers, 63) };
  for (const c of m.conventions()) {
    for (const f of P.funds) {
      const got = f.tails[c.norm + "|" + c.vel][P.weeks.length - 1];
      const want = refs[c.norm].at(f.t, last, c.vel);
      if (Math.abs(got.x - want.x) > 1e-9) return `GAP: ${f.t} at norm ${c.norm} is ${got.x}, the direct weighted sum gives ${want.x}`;
      if (Math.abs(got.y - want.y) > 1e-9) return `VELOCITY: ${f.t} at ${c.norm}|${c.vel} is ${got.y}, the direct difference gives ${want.y}`;
    }
  }
  if (P.days[P.days.length - 1] !== P.asOf || P.days[P.warm] !== S.SPY.d[126] || P.warm !== 21) return "DAYS: the days of the series are not the last sessions, 21 of them before the first point";
  for (const norm of [126, 63]) for (const f of P.funds) {
    const g = f.gap[norm];
    if (!g || g.length !== P.days.length) return `SERIES: ${f.t} has no gap for each day at norm ${norm}`;
    for (let i = 0; i < g.length; i++) {
      const want = refs[norm].gap(f.t, S.SPY.d.indexOf(P.days[i]));
      if (Math.abs(g[i] - want) > 1e-9) return `SERIES: ${f.t}'s gap on ${P.days[i]} at norm ${norm} is ${g[i]}, the direct weighted sum gives ${want}`;
    }
  }
  let sum = 0;
  const z = m.clr(m.align(S));
  for (const t of tickers) sum += z[t][last];
  if (Math.abs(sum) > 1e-9) return "CENTRED: the log-ratio coordinates of a session do not sum to zero";
  if (m.quadOf({ x: 1, y: 1 }) !== 0 || m.quadOf({ x: 1, y: -1 }) !== 1 || m.quadOf({ x: -1, y: -1 }) !== 2 || m.quadOf({ x: -1, y: 1 }) !== 3) return "QUADRANT: a sign pair is named wrongly";
  for (const f of P.funds) {
    const all = f.quads.every((q) => q === f.quads[0]);
    if (f.robust !== all) return "ROBUST: a fund is named although a window convention disagrees, or not named although all agree";
    if (f.held !== f.quads.filter((q) => q === f.quads[0]).length) return "ROBUST: the count of agreeing conventions is wrong";
  }
  const short = { ...S, SIL: { d: S.SIL.d.slice(-150), c: S.SIL.c.slice(-150) } };
  const PS = m.plane(short);
  if (PS.absent.SIL !== "short" || PS.funds.some((f) => f.t === "SIL")) return "ABSENT: a fund with too few closes is drawn";
  if (PS.funds.length !== 11) return "ABSENT: one short fund removed others";
  const holed = { ...S, GDX: { d: S.GDX.d.filter((_, i) => i !== 100), c: S.GDX.c.filter((_, i) => i !== 100) } };
  const PH = m.plane(holed);
  if (PH.absent.GDX !== "gaps") return "ALIGN: a fund missing a session the others have is not set aside";
  if (PH.sessions !== 251) return "ALIGN: one fund's missing session removed the session for every fund";
  const none = m.plane({ SPY: S.SPY, QQQ: S.QQQ });
  if (none.status !== "unavailable" || none.funds.length) return "TOO FEW: a plane of two funds was drawn";
  const w = m.weekEnds(251);
  if (w.length !== 8 || w[7] !== 250 || w[6] !== 245 || w[0] !== 215) return "WEEKS: the tail is not eight week-ends five sessions apart ending at the last close";
  if (m.weekEnds(130).some((k) => k < 126)) return "WARM-UP: a point is drawn before 126 sessions of norm";
  const c = m.closesOf({ panels: { context: { candleKeys: ["date", "open", "high", "low", "close", "volume"], candles: [["2026-01-02", 1, 2, 0, 5, 9], ["2026-01-05", 1, 2, 0, 0, 9], ["2026-01-06", 1, 2, 0, null, 9], ["2026-01-07", 1, 2, 0, 7, 9]] } } });
  if (!c || c.c.length !== 2 || c.c[1] !== 7) return "CLOSES: a zero or missing close was kept as a price";
  return null;
};

eq(detect(R), null, "THE CORRECT BUILD PASSES EVERY CHECK OF THE DETECTOR");

{
  same(R.conventions(), [{ norm: 126, vel: 10 }, { norm: 126, vel: 5 }, { norm: 126, vel: 21 }, { norm: 63, vel: 10 }, { norm: 63, vel: 5 }, { norm: 63, vel: 21 }], "CONVENTIONS: six registered windows, the first the default");
  eq(R.ROTATION_QUADRANTS.length, 4, "four quadrant names");
  ok(R.ROTATION_QUADRANTS.every((q) => !/buy|sell|forecast|will/i.test(q)), "no quadrant name gives advice or a forecast");
  near(R.lambdaOf(126), 1 - 2 ** (-1 / 126), "the smoothing weight is the half-life's");
  const S = rotationSeries();
  same(R.closesOf(rotationCard(S.GLD)), S.GLD, "a card's candles read back as its dated closes");
  eq(R.closesOf({ panels: {} }), null, "a card with no candles has no closes");
  eq(R.closesOf(null), null, "no card, no closes");
  const drift = R.plane(rotationSeries({ drift: { GLD: 0.004 } }));
  const gld = drift.funds.find((f) => f.t === "GLD");
  ok(gld.quads[0] === 0 && gld.robust, "a fund that outruns the others every session is above its norm and gaining under every window");
  const body = JSON.stringify(rotationBody(new Map(Object.entries(S).map(([t, s]) => [t, rotationCard(s)])), rotationFlow()));
  ok(body.length < 56 * 1024 && zlib.gzipSync(body).length < 20 * 1024, `the answer of twelve funds and their flow stays under 56 KiB, 20 compressed: ${body.length}, ${zlib.gzipSync(body).length}`);
  const twice = (send) => { let bad = 0; for (let i = 0; i < 20000; i++) { const v = ((i * 7919) % 40009 - 20000) / 733.7; if (Math.round(Math.abs(send(v, 3)) * 10 + 1e-9) !== Math.round(Math.abs(v) * 10)) bad++; } return bad; };
  eq(twice(kept), 0, "a gap rounded to be sent prints the figure the gap itself would print");
  ok(twice((v, places) => Number(v.toFixed(places))) > 0, "PLANTED WRONG BUILD caught: a gap rounded twice");
  ok(kept(0.0002, 3) > 0 && kept(-0.0002, 3) < 0 && kept(0, 3) === 0, "and a small gap keeps its sign");
  ok(Object.keys(R.ROTATION_WHY).every((k) => R.ROTATION_WHY[k].endsWith(".")), "every absence reason is a sentence");
}

async function deployDetect(rows) {
  const S = rotationSeries(), kept = new Map(), had = globalThis.caches;
  const stored = new Map(Object.entries(S).map(([t, s]) => ["card:" + t, { payload: JSON.stringify(rotationCard(s)) }]));
  globalThis.caches = { default: { match: async (r) => { const at = kept.get(r.url); return at ? new Response(at, { headers: { "Content-Type": "application/json" } }) : undefined; }, put: async (r, res) => { kept.set(r.url, await res.text()); } } };
  kept.set("https://flows-rotation.internal/plane", JSON.stringify({ v: ROTATION_BODY - 1, status: "ok", funds: [] }));
  try {
    const [row] = rows({ store: { readMany: async () => stored }, isOwner: () => true }), waits = [];
    const ask = async () => { const r = await row.handler({ env: { FLOWS_ROTATION: "on" }, ctx: { waitUntil: (p) => waits.push(p) }, session: { username: "m" } }); await Promise.all(waits); return { how: r.headers.get("X-Rotation-Cache"), body: await r.json() }; };
    const first = await ask(), second = await ask();
    if (first.body.v !== ROTATION_BODY || first.how !== "miss") return "DEPLOY: the copy of the previous release's shape was served";
    if (second.how !== "hit" || second.body.v !== ROTATION_BODY) return "KEPT: the second reader was not served the kept copy";
    return null;
  } finally {
    globalThis.caches = had;
  }
}

eq(await deployDetect(flowsRotationRows), null, "a copy kept by the previous release is not served after a deploy, and the new one is kept");
{
  const old = await loadMutated("server/routes/flows-rotation.js", [['internalKey("rotation", "plane/" + ROTATION_BODY)', 'internalKey("rotation", "plane")']]);
  ok(/DEPLOY/.test(await deployDetect(old.flowsRotationRows)), "THE PLANTED KEY WITHOUT ITS VERSION FAILS");
}

const MUTANTS = [
  ["not-centred", [["    m /= tickers.length;\n", "    m = 0;\n"]], /GAP|CENTRED/],
  ["norm-sees-today", [["    num = (1 - lam) * num + lam * s[k - 1];\n", "    num = (1 - lam) * num + lam * s[k];\n"]], /GAP/],
  ["no-bias-correction", [["    out[k] = 100 * (s[k] - num / den);\n", "    out[k] = 100 * (s[k] - num);\n"]], /GAP/],
  ["velocity-not-per-week", [["(gap[k] - gap[k - vel]) * (ROTATION_WEEK / vel)", "(gap[k] - gap[k - vel])"]], /VELOCITY/],
  ["series-a-day-late", [["[norm, gap.slice(ROTATION_FIRST)]", "[norm, gap.slice(ROTATION_FIRST - 1, -1)]"]], /SERIES/],
  ["one-norm-for-both", [["[norm, gapSeries(s[t], norm)]", "[norm, gapSeries(s[t], 126)]"]], /GAP|SERIES/],
  ["days-from-the-first-point", [["days: dates.slice(ROTATION_FIRST)", "days: dates.slice(ROTATION_WARMUP)"]], /DAYS/],
  ["quadrants-swapped", [["(p.y >= 0 ? 3 : 2)", "(p.y >= 0 ? 2 : 3)"]], /QUADRANT/],
  ["named-on-default-only", [["lastQuads[0] !== null && held === convs.length", "lastQuads[0] !== null"]], /ROBUST/],
  ["short-fund-drawn", [["if (s.d.length < ROTATION_MIN_CLOSES) { absent[f.t] = \"short\"; continue; }", ""]], /ABSENT|ALIGN|PLANE|GAP/],
  ["gap-drops-session", [["count.get(day) * 2 > ok.length", "count.get(day) === ok.length"]], /ALIGN/],
  ["zero-close-kept", [[" || px <= 0) continue;", ") continue;"]], /CLOSES/],
  ["warmup-ignored", [["for (let k = n - 1; k >= ROTATION_WARMUP && out.length", "for (let k = n - 1; k >= 0 && out.length"]], /WARM-UP/],
  ["two-fund-plane", [["export const ROTATION_MIN_FUNDS = 3;", "export const ROTATION_MIN_FUNDS = 2;"]], /TOO FEW/],
];
for (const [name, transforms, expect] of MUTANTS) {
  const m = await loadMutated("shared/flows-rotation.js", transforms);
  let why;
  try { why = detect(m); } catch (e) { why = "PLANE: threw " + e.message; }
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null && expect.test(why), `THE PLANTED WRONG BUILD "${name}" FAILS ITS NAMED CHECK`);
}

console.log(`flows-rotation: ${checks} checks passed`);
