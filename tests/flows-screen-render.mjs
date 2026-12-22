import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as playwright from "playwright";
import { launch } from "./lib/browser.mjs";
import { ROOT } from "./lib/screen-page.mjs";
import { SCENARIOS, failedSoFar } from "./lib/screen-scenarios.mjs";

const PARTS = [["rest", "brush", "thumbs", "words", "doors", "sorting", "address", "table"], ["peek", "scatter", "menus", "phone", "states", "hostile", "nearby"], ["since", "extras", "live", "access", "fit", "small"]];
assert.deepEqual(PARTS.flat().sort(), Object.keys(SCENARIOS).sort(), "every scenario is in one part");
const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").slice(name.length + 3);
const part = /^(\d+)\/(\d+)$/.exec(arg("part")), only = arg("only").split(",").filter(Boolean);
if (part) assert.equal(Number(part[2]), PARTS.length, `the scenarios come in ${PARTS.length} parts`);
const chosen = only.length ? only : part ? PARTS[Number(part[1]) - 1] : PARTS.flat();
const axe = fs.readFileSync(path.join(ROOT, "tests/node_modules/axe-core/axe.min.js"), "utf8");

let checks = 0;
const engine = process.env.SCREEN_ENGINE || "chromium";
assert.ok(["chromium", "webkit", "firefox"].includes(engine), "SCREEN_ENGINE is chromium, webkit or firefox");
const browser = engine === "chromium" ? await launch() : await playwright[engine].launch(), failed = [];
for (const name of chosen) {
  const began = Date.now(), broke = (e) => ({ bad: [...failedSoFar(), "broke: " + String(e.stack || e).split("\n").filter((l) => /\S/.test(l)).slice(0, 4).join(" ").slice(0, 400)], count: { n: 0 } });
  const { bad, count } = await SCENARIOS[name](browser, {}, { axe }).catch(broke);
  checks += count.n;
  console.log(`${bad.length ? "✗" : "✓"} ${name}: ${count.n} checks in ${((Date.now() - began) / 1000).toFixed(1)} s`);
  for (const b of bad) { failed.push(`${name}: ${b}`); console.log("    " + b); }
}
await browser.close();
assert.deepEqual(failed, [], "the Screener does what it says in a browser");
console.log(`✓ flows-screen-render${part ? `, part ${arg("part")}` : ""}: ${checks} checks${engine === "chromium" ? "" : ` in ${engine}`}`);
