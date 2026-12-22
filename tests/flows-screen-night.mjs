import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { emitKeys } from "./lib/emit-keys.mjs";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { loadMutated } from "./truth/mutants.mjs";
import * as LEAF from "../shared/flows-screen-night.js";
import * as LEG from "../scripts/flows-legs/screen.mjs";
import { KINDS, MEASURES } from "../shared/flows-screen-measures.js";
import { INGEST_VIEW_KEY_RE } from "../server/store.js";
import { productById } from "../shared/flows-products.js";
import { splitNow } from "../shared/flows-attrib.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const clone = (v) => JSON.parse(JSON.stringify(v));

const DAY = "2026-08-24", BEFORE = "2026-08-21";
const volumes = (list, s = 2, asOf = DAY) => ({ asOf, vol: { s, x: list } });
const nights = (t, lr, day = DAY) => {
  const by = (v) => t.map(() => v);
  return {
    status: "ok", basis: { to: day, from: BEFORE, market: "SPY", window: 126 }, t, g: by(-1), sec: by(-1), sectors: [], groups: [], n: by(120), bm: by(100), r2: by(30),
    split: { m: 100, inds: [], ind: by(-1), by: by(0), gl: by(0), ls: by(0), gs: by(0), os: by(1000), o2: by(9), o3: by(1), bs: by(10), lr, yr: null, gi: [], cg: [], ci: [], cs: [], cf: [], rx: [[], [], []], more: { t: [], in: [], sets: [], holds: [], bm: [], r2: [] } },
  };
};
const NAME = Object.freeze({
  relations: nights(["SYA101", "SYA103"], [237, 41]),
  card: { ticker: "SYA101", sessionDate: DAY, panels: { volContext: { ivRank: { rows: [{ date: DAY, rank1y: 43.6 }, { date: BEFORE, rank1y: 91 }] } } }, engine: { liquidity: { medianRelSpread: 0.0874 } } },
  cardX: { ticker: "SYA101", sessionDate: DAY, skew: { status: "ok", asOf: DAY, dte: 28, rr25: -0.0214 }, ivDyn: { status: "ok", asOf: DAY, volOfVolRel: 0.9861 }, volume: { status: "ok", asOf: DAY, volume: 6300, oi: 402944 } },
  hist: { ticker: "SYA101", sessionDate: DAY, volume: volumes([900, ...Array.from({ length: 10 }, () => 20), ...Array.from({ length: 10 }, () => 40), 63]) },
});
const WANT = { own: 137, ivr: 44, skew: -21, vov: 99, spr: 87, ovr: 210, oi: 402944 };

const CASES = [
  ["every figure of a name read tonight", () => {}, {}],
  ["a card carried from an earlier session gives nothing of its own", (n) => { n.card.sessionDate = BEFORE; }, { ivr: null, spr: null }],
  ["a detail record of an earlier session gives nothing", (n) => { n.cardX.sessionDate = BEFORE; }, { skew: null, vov: null, ovr: null, oi: null }],
  ["a rank dated the night before is not tonight's", (n) => { n.card.panels.volContext.ivRank.rows.shift(); }, { ivr: null }],
  ["a rank outside nought to a hundred is refused", (n) => { n.card.panels.volContext.ivRank.rows[0].rank1y = 143; }, { ivr: null }],
  ["a rank of nought is a value", (n) => { n.card.panels.volContext.ivRank.rows[0].rank1y = 0; }, { ivr: 0 }],
  ["a skew of nought is a value", (n) => { n.cardX.skew.rr25 = 0; }, { skew: 0 }],
  ["a skew far from thirty days is not the thirty-day skew", (n) => { n.cardX.skew.dte = 60; }, { skew: null }],
  ["a skew of another day is refused", (n) => { n.cardX.skew.asOf = BEFORE; }, { skew: null }],
  ["a part that did not read gives nothing", (n) => { n.cardX.ivDyn.status = "unavailable"; }, { vov: null }],
  ["no spread is not a tight spread", (n) => { n.card.engine.liquidity.medianRelSpread = 0; }, { spr: null }],
  ["a card with no engine has no spread", (n) => { n.card.engine = null; }, { spr: null }],
  ["nineteen days are not twenty", (n) => { n.hist.volume.vol.x = n.hist.volume.vol.x.slice(2); }, { ovr: null }],
  ["a day with no volume read is not counted as nought", (n) => { n.hist.volume.vol.x[5] = null; }, { ovr: null }],
  ["a name whose options never traded has no ratio", (n) => { n.hist.volume.vol.x.fill(0); }, { ovr: null }],
  ["a history of an earlier session gives no ratio", (n) => { n.hist.sessionDate = BEFORE; }, { ovr: null }],
  ["no history, no ratio, and open interest stands", (n) => { n.hist = null; }, { ovr: null }],
  ["no detail record", (n) => { n.cardX = null; }, { skew: null, vov: null, ovr: null, oi: null }],
  ["no card", (n) => { n.card = null; }, { ivr: null, spr: null }],
  ["the split of an earlier session gives no own move", (n) => { n.relations.basis.to = BEFORE; }, { own: null }],
  ["a night without relations gives none", (n) => { n.relations = null; }, { own: null }],
  ["a name the split has no price for has none", (n) => { n.relations.split.lr[0] = null; }, { own: null }],
  ["an own move of nought is a value", (n) => { n.relations.split.lr[0] = 100; }, { own: 0 }],
  ["an own move down keeps its sign", (n) => { n.relations.split.lr[0] = -52; }, { own: -152 }],
];

function leaf(M) {
  const bad = [], must = (c, m) => { if (!c) bad.push(m); }, named = (list) => Object.fromEntries([["relations", list[0].relations], ...list.flatMap((n, i) => [["card:SYA" + (101 + i), n.card], ["card-x:SYA" + (101 + i), n.cardX], ["hist:SYA" + (101 + i), n.hist]])]);
  for (const [what, turn, over] of CASES) {
    const n = clone(NAME);
    turn(n);
    const store = named([n]), out = M.buildExtras({ sessionDate: DAY, generatedAt: DAY + "T21:45:00.000Z", names: ["SYA101"], stored: (k) => store[k] || null }), want = { ...WANT, ...over };
    const got = Object.fromEntries(M.EXTRA_COLUMNS.map(({ k }) => [k, out.cols[k][0] === undefined ? null : out.cols[k][0]]));
    must(JSON.stringify(got) === JSON.stringify(want), what + ": " + JSON.stringify(got));
  }
  const empty = { card: null, cardX: null, hist: null }, store = named([NAME, empty, NAME]), two = M.buildExtras({ sessionDate: DAY, generatedAt: "x", names: ["SYA101", "SYA102", "SYA103", "SYA101"], stored: (k) => store[k] || null });
  must(JSON.stringify([two.t, two.n, two.of, two.counts.oi, two.cols.ivr.length, two.status]) === JSON.stringify([["SYA101", "SYA103"], 2, 3, 2, 2, "thin"]), "a name with no card is left out and counted, and a name is written once");
  must(M.EXTRA_COLUMNS.every(({ k, unit, scale }) => JSON.stringify(two.units[k]) === JSON.stringify([unit, scale])), "every column states its unit");
  const u = (sessionDate, over = {}) => ({ status: "ok", sessionDate, t: ["SYA101"], cols: {}, ...over });
  must(M.previousOf(u(BEFORE), DAY).keep !== null && M.previousOf(u(BEFORE), DAY).keep.sessionDate === BEFORE, "the night before is kept");
  must(M.previousOf(u(DAY), DAY).keep === null, "a second run of one night does not replace the night before with itself");
  must(M.previousOf(u("2026-08-25"), DAY).keep === null, "a universe of a later session is not the night before");
  must([null, { status: "pending" }, u(null), u(BEFORE, { t: null })].every((x) => M.previousOf(x, DAY).keep === null) && M.previousOf(u(BEFORE), null).keep === null, "what is not a universe with a session is not kept");
  return bad;
}

eq(leaf(LEAF), [], "each column is read from its own place, dated, or is null");

const LEAF_PLANTS = [
  ["a carried card's figures are written as tonight's", [["if (card && card.sessionDate === session) {", "if (card) {"]]],
  ["the rank of any day is taken", [["top.date === session && ", ""]]],
  ["the skew loses its sign", [["out.skew = skew.rr25;", "out.skew = Math.abs(skew.rr25);"]]],
  ["a skew of any expiry is taken", [[" && skew.dte >= SKEW_DTE[0] && skew.dte <= SKEW_DTE[1]", ""]]],
  ["today is in its own average", [["list.slice(-1 - VOLUME_DAYS, -1)", "list.slice(-VOLUME_DAYS)"]]],
  ["the scale of the volumes is forgotten", [[" * 10 ** volume.vol.s", ""]]],
  ["a missing day counts as nought", [["if (!before.every((v) => fin(v) && v >= 0)) return null;", ""]]],
  ["a missing figure is written as nought", [["cols[k].push(v[k] === null ? null : whole(v[k] * scale * TIE));", "cols[k].push(whole((v[k] || 0) * scale * TIE));"]]],
  ["the spread is written in percent under a fraction's unit", [["[\"spr\", \"fraction\", 1000]", "[\"spr\", \"fraction\", 100000]"]]],
  ["tonight replaces the night before", [["held.sessionDate < sessionDate", "held.sessionDate <= sessionDate"]]],
  ["the split of any night is taken as tonight's", [["day === session ? ownColumns(relations) : null", "ownColumns(relations)"]]],
  ["the own move is written a hundred times too large", [["[t, z / 100]", "[t, z]"]]],
  ["any other session is the night before", [["held.sessionDate < sessionDate", "held.sessionDate !== sessionDate"]]],
];
for (const [name, plants] of LEAF_PLANTS) {
  const bad = leaf(await loadMutated("shared/flows-screen-night.js", plants));
  if (process.env.SHOW_PLANTS) console.log(name.padEnd(58), bad.length, "|", (bad[0] || "SURVIVED").slice(0, 130));
  ok(bad.length > 0, "a planted wrong build survived: " + name);
}

async function keeping(L) {
  const bad = [], must = (c, m) => { if (!c) bad.push(m); };
  const run = async (read, fail = null) => { const wrote = [], lines = []; const state = await L.keepUniverse({ read: async (k) => { must(k === "universe", "it reads the universe"); return read; }, publish: async (k, v) => { if (fail) throw fail; wrote.push([k, v]); }, sessionDate: DAY, log: (x) => lines.push(x), warn: (x) => lines.push(x) }); return { state, wrote, lines }; };
  const held = { status: "ok", sessionDate: BEFORE, t: ["SYA101", "SYA102"], cols: { ivp: [1, 2] } };
  const a = await run({ payload: held });
  must(a.wrote.length === 1 && a.wrote[0][0] === "universe-prev" && a.wrote[0][1] === held && a.state === "kept", "one row is written, the stored universe itself");
  must((await run({ payload: { ...held, sessionDate: DAY } })).wrote.length === 0, "a rerun of one night writes nothing");
  must((await run({ payload: null, absent: true })).wrote.length === 0, "a first night writes nothing");
  must((await run({ payload: null, failed: true, status: 503 })).state === "unread", "a store that cannot be read is said");
  must((await run({ payload: held }, new Error("HTTP 500")).catch(() => ({ state: "threw" }))).state === "failed", "a write that fails does not stop tonight's universe");
  const leak = Object.assign(new Error("fixture"), { fixtureLeak: true });
  must(await run({ payload: held }, leak).then(() => false, (e) => e === leak), "a fixture on its way to production is never swallowed");
  return bad;
}
eq(await keeping(LEG), [], "the universe of the night before is kept");
for (const [name, plants] of [
  ["a failed write stops the night's universe", [["    if (error && error.fixtureLeak) throw error;\n", "    throw error;\n"]]],
  ["a fixture leak is swallowed", [["    if (error && error.fixtureLeak) throw error;\n", ""]]],
  ["a store that cannot be read is an empty store", [["if (!got || got.failed) {", "if (false) {"]]],
]) ok((await keeping(await loadMutated("scripts/flows-legs/screen.mjs", plants))).length > 0, "a planted wrong build survived: " + name);

{
  const market = readFileSync(path.join(ROOT, "scripts/flows-nightly/sections/market.mjs"), "utf8"), a = market.indexOf('await stages.run("market-previous", () => keepUniverse({ read: readStored, publish, sessionDate }), (error) => {'), b = market.indexOf('await publish("universe", marketLegs.universe);');
  ok(a > 0 && b > a && !/uw\(|vendor/.test(market.slice(a, b)), "the stored universe is kept before tonight's is written, with no read of the feed");
  const entry = readFileSync(path.join(ROOT, "scripts/flows-pipeline.mjs"), "utf8"), section = readFileSync(path.join(ROOT, "scripts/flows-nightly/sections/screen.mjs"), "utf8"), at = (s) => entry.indexOf(s);
  ok(at("await runFocus(ctx);") > 0 && at("await runScreenStage(ctx);") > at("await runFocus(ctx);"), "the second table is built once the detail records are written");
  ok(!/vendor|uw\b|readStored/.test(section + readFileSync(path.join(ROOT, "scripts/flows-legs/screen.mjs"), "utf8")), "it asks the feed for nothing and reads no store: tonight's own cards are its only source");
}

eq(LEAF.EXTRA_COLUMNS.map((c) => c.k), MEASURES.filter((m) => m.late).map((m) => m.k), "the page offers each column the table holds, and no other");
for (const { k, unit, scale } of LEAF.EXTRA_COLUMNS) { const m = MEASURES.find((x) => x.k === k); ok(KINDS[m.kind].stored === unit && scale > 0, k + " is read in the unit it is written in"); }
for (const key of [LEAF.EXTRAS_KEY, LEAF.PREVIOUS_KEY]) ok(INGEST_VIEW_KEY_RE.test(key) && productById(key) !== null, key + " is a registered key the door takes");
eq(productById(LEAF.EXTRAS_KEY).capBytes, LEAF.EXTRAS_BYTES, "its cap is its budget");
{
  const names = Array.from({ length: 1000 }, (_, i) => "SYA" + (100 + i)), big = clone(NAME);
  big.cardX.volume.oi = 98765432;
  big.cardX.volume.volume = 9e6;
  const out = LEAF.buildExtras({ sessionDate: DAY, generatedAt: DAY + "T21:45:00.000Z", names, stored: (k) => (k === "relations" ? nights(names, names.map(() => -1234)) : k.startsWith("card:") ? big.card : k.startsWith("card-x:") ? big.cardX : big.hist) }), bytes = Buffer.byteLength(JSON.stringify(out));
  ok(out.n === 1000 && bytes < LEAF.EXTRAS_BYTES, `a thousand names with the longest figures weigh ${bytes} bytes, under ${LEAF.EXTRAS_BYTES}`);
}

let emitted = null;
if (!process.argv.includes("--quick")) {
  const { keys } = emitKeys(nightlyEmit()), x = keys.get("universe-x"), universe = keys.get("universe");
  ok(Boolean(x) && x.sessionDate === universe.sessionDate && x.of === universe.t.length, "the dry run writes the table for its own session and its whole universe");
  const get = (o, p) => p.split(".").reduce((a, k) => (a === null || a === undefined ? undefined : a[k]), o), fin = (v) => typeof v === "number" && Number.isFinite(v);
  const FROM = {
    own: (c, d, h, t) => { const q = splitNow(keys.get("relations"), t); return q && q.status === "ok" && q.day === x.sessionDate ? q.times : null; },
    ivr: (c) => (get(c, "panels.volContext.ivRank.rows.0.date") === x.sessionDate ? get(c, "panels.volContext.ivRank.rows.0.rank1y") : null),
    spr: (c) => get(c, "engine.liquidity.medianRelSpread"),
    skew: (c, d) => (get(d, "skew.status") === "ok" && get(d, "skew.asOf") === x.sessionDate && Math.abs(get(d, "skew.dte") - 30) <= 15 ? get(d, "skew.rr25") : null),
    vov: (c, d) => (get(d, "ivDyn.status") === "ok" && get(d, "ivDyn.asOf") === x.sessionDate ? get(d, "ivDyn.volOfVolRel") : null),
    oi: (c, d) => (get(d, "volume.status") === "ok" && get(d, "volume.asOf") === x.sessionDate ? get(d, "volume.oi") : null),
    ovr: (c, d, h) => { const v = get(h, "volume.vol.x"), s = get(h, "volume.vol.s"); if (!fin(get(d, "volume.volume")) || get(d, "volume.asOf") !== x.sessionDate || !v || v.length < 21) return null; let sum = 0; for (let i = v.length - 21; i < v.length - 1; i++) { if (!fin(v[i])) return null; sum += v[i]; } return sum > 0 ? get(d, "volume.volume") / ((sum / 20) * 10 ** s) : null; },
  };
  let held = 0, none = 0;
  for (const t of universe.t) {
    const c = keys.get("card:" + t), d = keys.get("card-x:" + t), h = keys.get("hist:" + t), at = x.t.indexOf(t), fresh = (p) => (p && p.sessionDate === x.sessionDate ? p : null);
    for (const [k, fn] of Object.entries(FROM)) {
      const v = fn(fresh(c), fresh(d), fresh(h), t), cell = at < 0 ? null : x.cols[k][at], want = fin(v) && !((k === "spr" || k === "vov") && !(v > 0)) ? v * x.units[k][1] : null;
      if (want === null) { none++; ok(cell === null, `${t} ${k} has no figure on its card and none in the table`); } else { held++; ok(cell !== null && Math.abs(cell - want) <= 0.5000001, `${t} ${k}: ${cell} in the table, ${want} on its card`); }
    }
  }
  ok(held > 100, "the check reads real rows of the emit: " + held);
  eq(x.counts, Object.fromEntries(Object.keys(x.cols).map((k) => [k, x.cols[k].filter((v) => v !== null).length])), "the counts are the names with a value");
  emitted = { held, none, bytes: Buffer.byteLength(JSON.stringify(x)) };
}

console.log(`✓ flows-screen-night: ${checks} assertions, ${LEAF_PLANTS.length + 3} planted wrong builds each failed` + (emitted ? `; the dry run's table holds ${emitted.held} figures, each its own card's, and ${emitted.none} absences, in ${emitted.bytes} bytes` : ""));
