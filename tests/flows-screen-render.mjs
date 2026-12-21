import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { launch } from "./lib/browser.mjs";
import { ROOT } from "./lib/screen-page.mjs";
import { SCENARIOS } from "./lib/screen-scenarios.mjs";

const only = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const axe = fs.readFileSync(path.join(ROOT, "tests/node_modules/axe-core/axe.min.js"), "utf8");
let checks = 0;
const browser = await launch();
const failed = [];
for (const [name, run] of Object.entries(SCENARIOS)) {
  if (only.length && !only.includes(name)) continue;
  const began = Date.now(), { bad, count } = await run(browser, {}, { axe });
  checks += count.n;
  console.log(`${bad.length ? "✗" : "✓"} ${name}: ${count.n} checks in ${((Date.now() - began) / 1000).toFixed(1)} s`);
  for (const b of bad) { failed.push(`${name}: ${b}`); console.log("    " + b); }
}
await browser.close();
assert.deepEqual(failed, [], "the Screener does what it says in a browser");
console.log(`✓ flows-screen-render: ${checks} checks`);
