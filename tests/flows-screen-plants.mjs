import assert from "node:assert/strict";
import { chromium } from "playwright";
import { SCENARIOS, failedSoFar, patience } from "./lib/screen-scenarios.mjs";
import { SIGHT_PLANTS } from "./lib/screen-plants.mjs";

const PART = (() => { const m = /^--part=(\d+)\/(\d+)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : [0, 1]; })();
const ONLY = process.env.PLANT_ONLY ? new RegExp(process.env.PLANT_ONLY) : null;

patience.ms = 5000;
const browser = await chromium.launch(), missed = [];
let ran = 0;
for (let i = 0; i < SIGHT_PLANTS.length; i++) {
  const { name, scenario, opts, files } = SIGHT_PLANTS[i];
  if (i % PART[1] !== PART[0] || (ONLY && !ONLY.test(name))) continue;
  const began = Date.now();
  let bad, broke = "";
  try { ({ bad } = await SCENARIOS[scenario](browser, { files: files() }, opts)); } catch (e) { bad = failedSoFar().slice(); broke = String(e.message).split("\n")[0].slice(0, 100); }
  for (const c of browser.contexts()) await c.close();
  ran++;
  if (!bad.length) missed.push(name);
  if (process.env.SHOW_PLANTS || !bad.length) console.log(`${bad.length ? "caught" : "MISSED"} ${name} (${((Date.now() - began) / 1000).toFixed(1)} s): ${(bad[0] || "").slice(0, 150)}${broke ? `, then it broke: ${broke}` : ""}`);
}
await browser.close();
assert.deepEqual(missed, [], "each planted wrong build fails a check of its scenario, not only by a crash");
console.log(`\u2713 flows-screen-plants, part ${PART[0] + 1} of ${PART[1]}: ${ran} of ${SIGHT_PLANTS.length} planted wrong builds failed`);
