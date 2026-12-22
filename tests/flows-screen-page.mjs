import assert from "node:assert/strict";
import { WALKS, closeAll, failedSoFar, patience } from "./lib/screen-walks.mjs";
import { PAGE_PLANTS } from "./lib/screen-plants.mjs";

const PART = (() => { const m = /^--part=(\d+)\/(\d+)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : [0, 1]; })();
const ONLY = process.env.PLANT_ONLY ? new RegExp(process.env.PLANT_ONLY) : null;
const names = Object.keys(WALKS), wrong = [], missed = [];
let checks = 0, ran = 0;

for (let i = 0; i < names.length; i++) {
  if (i % PART[1] !== PART[0] || ONLY) continue;
  let bad, broke = "";
  try { const got = await WALKS[names[i]]({}); bad = got.bad; checks += got.count.n; } catch (e) { bad = failedSoFar().slice(); broke = String(e.stack || e).split("\n").slice(0, 3).join(" ").slice(0, 300); }
  closeAll();
  for (const m of bad) wrong.push(`${names[i]}: ${m}`);
  if (broke) wrong.push(`${names[i]} broke: ${broke}`);
}
assert.deepEqual(wrong, [], "the page does what each walk asks of it");

patience.ms = 1500;
for (let i = 0; i < PAGE_PLANTS.length; i++) {
  const { name, walks, files } = PAGE_PLANTS[i];
  if (i % PART[1] !== PART[0] || (ONLY && !ONLY.test(name))) continue;
  const began = Date.now();
  let first = "";
  for (const w of walks) {
    let bad;
    try { ({ bad } = await WALKS[w]({ files: files() })); } catch { bad = failedSoFar().slice(); }
    closeAll();
    if (bad.length) { first = `${w}: ${bad[0]}`; break; }
  }
  ran++;
  if (!first) missed.push(name);
  if (process.env.SHOW_PLANTS || !first) console.log(`${first ? "caught" : "MISSED"} ${name} (${((Date.now() - began) / 1000).toFixed(1)} s): ${first.slice(0, 160)}`);
}
assert.deepEqual(missed, [], "each planted wrong build fails a check of its walk, not only by a crash");
console.log(`\u2713 flows-screen-page, part ${PART[0] + 1} of ${PART[1]}: ${checks} checks on the page in Node, ${ran} of ${PAGE_PLANTS.length} planted wrong builds failed`);
process.exit(0);
