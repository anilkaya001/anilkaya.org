import assert from "node:assert/strict";
import * as LEG from "../scripts/flows-legs/field-map.mjs";
import { STAGES, declares } from "../scripts/flows-nightly/stages.mjs";
import { validate } from "../shared/flows-contracts.js";
import { FIELD_VERSION, buildField, fieldBytes, readField } from "../shared/flows-field-layout.js";
import { PRODUCTS } from "../shared/flows-products.js";
import { COVERAGE_KEYS } from "../server/ops.js";
import { INGEST_VIEW_KEY_RE } from "../server/store.js";
import { fieldWorld } from "./lib/field-world.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const WORLD = fieldWorld({ n: 260, seed: 9 }), DAYS = ["2026-12-18", "2026-12-21", "2026-12-22"];
const on = (p, day) => ({ ...structuredClone(p), sessionDate: day, generatedAt: day + "T22:30:00.000Z" });
const nudged = (day, k) => { const r = on(WORLD.relations, day); r.p = r.p.map((flat, i) => ((i + k) % 7 ? flat : flat.slice(2))); return r; };

async function battery(module) {
  const faults = [];
  let count = 0;
  const say = (c, m) => { count++; if (!c) faults.push(m); };
  const night = async (day, stored, over = {}) => {
    const wrote = [], out = await module.runFieldMap({ sessionDate: day, relations: nudged(day, DAYS.indexOf(day)), universe: on(WORLD.universe, day), readPrior: async () => stored, publish: async (key, payload) => { wrote.push([key, JSON.parse(JSON.stringify(payload))]); }, ...over });
    return { ...out, wrote };
  };
  const first = await night(DAYS[0], { payload: null, absent: true });
  say(first.state === "published" && first.wrote.length === 1 && first.wrote[0][0] === "field-map" && JSON.stringify(first.wrote[0][1]) === JSON.stringify(buildField({ relations: nudged(DAYS[0], 0), universe: on(WORLD.universe, DAYS[0]) })) && first.payload.night === null, "the first night draws the map afresh and writes one key: " + first.line);
  const map = first.wrote.length ? first.wrote[0][1] : null, second = await night(DAYS[1], { payload: map });
  const a = map && readField(map), b = second.payload && readField(second.payload), far = a && b ? Math.max(...["wide", "tall"].flatMap((s) => a.t.map((t, i) => { const j = b.t.indexOf(t); return j < 0 ? 0 : Math.hypot(a[s].x[i] - b[s].x[j], a[s].y[i] - b[s].y[j]) / (2 * map.shapes[s][0]); }))) : NaN;
  say(second.state === "published" && far > 0 && far <= 0.02 && second.payload.night && second.payload.night.from === DAYS[0] && second.payload.sessionDate === DAYS[1], "the next starts from last night's places and moves no name past a fiftieth of the width: " + far);
  const drift = second.payload && second.payload.night;
  say(drift && drift.wide.far > 0 && drift.tall.kept > 0.6 && second.payload.truth.wide.near > 0.6 && /last|since 2026-12-18/.test(second.line), "and stores the night's drift, what it kept and how true it is: " + second.line);
  for (const [name, stored, over, why] of [
    ["the stored map cannot be read", { payload: null, failed: true, status: 503 }, {}, /could not be read/],
    ["no answer at all", null, {}, /could not be read/],
    ["tonight's relations did not land", { payload: map }, { relations: null }, /no relations tonight/],
    ["they are thin", { payload: map }, { relations: { status: "thin" } }, /no relations tonight/],
    ["the universe did not land", { payload: map }, { universe: null }, /no universe tonight/],
    ["this night's map is already stored", { payload: { ...map, sessionDate: DAYS[1] } }, {}, /already stored/],
  ]) { const held = await night(DAYS[1], stored, over); say(held.state === "held" && held.wrote.length === 0 && why.test(held.line) && /stored map stands/.test(held.line), "when " + name + " nothing is written: " + held.line); }
  const bare = await night(DAYS[0], { payload: null, absent: true }, { relations: null });
  say(bare.state === "published" && bare.payload.truth.pairs === 0 && /by sector alone/.test(bare.payload.reason), "with no relations and no map the names stand by sector, and the row says so");
  const old = await night(DAYS[1], { payload: { ...map, v: FIELD_VERSION - 1, sessionDate: DAYS[1] } });
  say(old.state === "published" && old.payload.night === null, "a map of another version is drawn over, whatever its night");
  return { faults, count, map };
}

const right = await battery(LEG);
assert.deepEqual(right.faults, [], "THE STAGE'S LEG passes every check of this file");
checks += right.count;

{
  const at = STAGES.findIndex((s) => s.id === "field-map"), rel = STAGES.findIndex((s) => s.id === "relations"), spec = STAGES[at], product = PRODUCTS.find((p) => p.id === "field-map");
  ok(at === rel + 1 && spec.isolation === "isolated" && spec.needs.join() === "relations" && declares(spec, "field-map"), "THE STAGE runs after the relations, alone, and declares its key");
  ok(product && product.capBytes === 96 * 1024 && INGEST_VIEW_KEY_RE.test("field-map") && COVERAGE_KEYS.includes("field-map"), "the key is a product, may be read back by the pipeline and is on the owner's coverage list");
  const synthetic = { allowSynthetic: true }, good = validate("field-map", right.map, synthetic);
  ok(good.ok, "the contract takes the payload: " + JSON.stringify(good.structural));
  for (const [name, bad] of [["another version", { ...right.map, v: 1 }], ["a short column", { ...right.map, wide: right.map.wide.slice(4) }], ["names out of order", { ...right.map, t: right.map.t.slice().reverse() }], ["no names", { ...right.map, t: [] }], ["a radius missing", { ...right.map, r: right.map.r.slice(1) }]]) ok(!validate("field-map", bad, synthetic).ok, "and refuses " + name);
  const full = fieldWorld(), size = fieldBytes(buildField({ relations: full.relations, universe: full.universe }));
  ok(size < 60 * 1024, "850 names fit well inside the key's cap: " + size + " bytes");
}

const FILE = "scripts/flows-legs/field-map.mjs";
for (const [name, change, expect] of [
  ["an unreadable map taken for none", [["if (!read || (read.failed && !read.absent))", "if (!read)"]], /cannot be read/],
  ["every night drawn afresh", [["universe, prior });", "universe });"]], /starts from last night/],
  ["a thin night that moves the map", [["if (prior && !whole(relations)) return hold(\"no relations tonight\");", ""]], /did not land|are thin/],
  ["a second run the same night that moves it again", [["prior.sessionDate >= sessionDate", "false"]], /already stored/],
  ["an old version's places kept", [["&& read.payload.v === FIELD_VERSION ", ""]], /another version|passes/],
  ["a map written to the wrong key", [["await publish(FIELD_MAP_KEY, payload);", "await publish(\"field\", payload);"]], /writes one key/],
]) {
  const { faults } = await battery(await loadMutated(FILE, change));
  ok(faults.length > 0 && faults.some((f) => expect.test(f)), "PLANTED: " + name + " is caught: " + (faults[0] || "nothing"));
}
console.log("  6 planted wrong builds of the stage's leg, each caught");
console.log("\u2713 flows-field-map: " + checks + " assertions passed");
