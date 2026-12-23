import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const LAB = /^(?:courses\/|lab\/|articles\/|scripts\/lab\/|scripts\/generate-course|scripts\/build-(?:lab|site)|shared\/(?:course|skill)|assets\/js\/(?:lab|course|skill|review|mastery)|index\.html$|sitemap)/;

export const STEPS = Object.freeze([
  { name: "glass", script: "scripts/build-flows-glass.mjs" },
  { name: "lux", script: "scripts/build-flows-lux.mjs" },
  { name: "ledger", script: "scripts/build-flows-ledger-bundle.mjs" },
  { name: "oracle", script: "scripts/build-flows-oracle-bundle.mjs" },
  { name: "quant", script: "scripts/build-flows-quant-bundle.mjs" },
  { name: "research", script: "scripts/build-flows-research-bundle.mjs" },
  { name: "lab", script: "scripts/generate-course-payloads.mjs", when: LAB },
  { name: "sheets", script: "scripts/build-flows-sheets.mjs" },
  { name: "suites", script: "tests/lib/suite-registry.mjs", args: ["--write"] },
  { name: "docs", script: "scripts/gen-docs.mjs" },
]);

export const stepsFor = (changed, all = false) => STEPS.filter((s) => all || !s.when || changed.some((f) => s.when.test(f)));

export function moved(before, after) {
  return [...new Set([...before.keys(), ...after.keys()])].filter((f) => before.get(f) !== after.get(f)).sort();
}

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 27 });
const listed = (text) => text.split("\n").filter(Boolean);

function state() {
  const files = new Set([...listed(git("diff", "--name-only", "HEAD")), ...listed(git("ls-files", "--others", "--exclude-standard"))]);
  return new Map([...files].map((f) => [f, existsSync(path.join(ROOT, f)) ? createHash("sha1").update(readFileSync(path.join(ROOT, f))).digest("hex") : "gone"]));
}

function main() {
  const all = process.argv.includes("--all");
  git("add", "-A");
  const changed = [...new Set([...listed(git("diff", "--name-only", "origin/main...HEAD")), ...state().keys()])];
  for (const step of stepsFor(changed, all)) {
    git("add", "-A");
    const before = state(), at = Date.now();
    const r = spawnSync("node", ["--disable-warning=ExperimentalWarning", step.script, ...(step.args || [])], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 27 });
    if (r.status !== 0) {
      console.error(`${step.name} FAILED\n${`${r.stdout}\n${r.stderr}`.trim().split("\n").slice(-14).join("\n").slice(0, 2400)}`);
      process.exitCode = 1;
      return;
    }
    const files = moved(before, state());
    console.log(`${step.name}: ${files.length ? `${files.length} file(s): ${files.slice(0, 4).join(", ")}${files.length > 4 ? ", ..." : ""}` : "nothing moved"} (${((Date.now() - at) / 1000).toFixed(1)} s)`);
  }
  git("add", "-A");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
