import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as R from "../shared/flows-release.js";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const detect = (m) => {
  if (m.nextRelease("2.0.0", "feature") !== "2.1.0") return "FEATURE: a feature update does not raise the middle number by one";
  if (m.nextRelease("2.3.4", "feature") !== "2.4.0") return "RESET: a feature update does not return the last number to zero";
  if (m.nextRelease("2.3.4", "performance") !== "2.3.5") return "PERFORMANCE: a performance update does not raise the last number by one";
  if (m.nextRelease("2.9.9", "feature") !== "2.10.0" || m.nextRelease("2.9.9", "performance") !== "2.9.10") return "CARRY: a number past nine is treated as a digit";
  for (const bad of ["2.0", "2.0.0.1", "v2.0.0", "2.00.0", "2.0.x", "", "02.0.0"]) if (m.parseRelease(bad) !== null) return "PARSE: " + JSON.stringify(bad) + " is read as a release number";
  let threw = 0;
  for (const kind of ["fix", "major", "", undefined]) { try { m.nextRelease("2.0.0", kind); } catch { threw++; } }
  if (threw !== 4) return "KIND: an unknown kind of update still produced a number";
  const good = m.parseLog("## 2.1.1 · 2026-12-06 · performance · b\n## 2.1.0 · 2026-12-05 · feature · a\n## 2.0.0 · 2026-12-04 · start · s\n");
  if (good.length !== 3 || m.logProblems(good, "2.1.1").length) return "LOG: a log in order is refused";
  if (!m.logProblems(good, "2.1.0").length) return "LOG: a site number behind its log is accepted";
  const skipped = m.parseLog("## 2.2.0 · 2026-12-05 · feature · a\n## 2.0.0 · 2026-12-04 · start · s\n");
  if (!m.logProblems(skipped, "2.2.0").length) return "LOG: a skipped number is accepted";
  const wrongKind = m.parseLog("## 2.0.1 · 2026-12-05 · feature · a\n## 2.0.0 · 2026-12-04 · start · s\n");
  if (!m.logProblems(wrongKind, "2.0.1").length) return "LOG: a feature update filed under the last number is accepted";
  const backwards = m.parseLog("## 2.1.0 · 2026-12-01 · feature · a\n## 2.0.0 · 2026-12-04 · start · s\n");
  if (!m.logProblems(backwards, "2.1.0").length) return "LOG: an entry dated before the one it follows is accepted";
  if (!m.logProblems([], "2.0.0").length) return "LOG: an empty log is accepted";
  return null;
};
eq(detect(R), null, "THE CORRECT BUILD PASSES EVERY CHECK OF THE DETECTOR");

{
  const log = fs.readFileSync(path.join(ROOT, "docs/releases.md"), "utf8");
  const entries = R.parseLog(log);
  eq(R.logProblems(entries), [], "THE COMMITTED LOG is in order and its newest entry is the site's number");
  ok(R.parseRelease(R.RELEASE) && R.parseRelease(R.RELEASE).major === 2, "the site's number is a release number of the 2 line");
  eq(entries[entries.length - 1].release, "2.0.0", "the numbering starts at 2.0.0");
  ok(entries.every((e) => e.title.length >= 8 && !/\b(vendor|tape)\b/i.test(e.title)), "every entry says what a reader gets, in the site's words");
  eq(Object.keys(R.RELEASE_KINDS), ["feature", "performance"], "two kinds of update, each with its rule in words");
}

{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "release-"));
  try {
    for (const f of ["shared/flows-release.js", "docs/releases.md", "scripts/release.mjs"]) { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(tmp, f)); }
    const run = (...args) => execFileSync(process.execPath, [path.join(tmp, "scripts/release.mjs"), ...args], { env: { ...process.env, RELEASE_DAY: "2099-01-02" }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const before = R.RELEASE;
    ok(run("feature", "A new page").includes(before + " -> " + R.nextRelease(before, "feature")), "THE SCRIPT raises the number by the rule");
    ok(run("performance", "Faster reads").includes(R.nextRelease(R.nextRelease(before, "feature"), "performance")), "and again for a performance update");
    const log = fs.readFileSync(path.join(tmp, "docs/releases.md"), "utf8");
    const entries = R.parseLog(log);
    eq(entries.slice(0, 2).map((e) => [e.kind, e.title, e.day]), [["performance", "Faster reads", "2099-01-02"], ["feature", "A new page", "2099-01-02"]], "writing each entry above the last, dated and titled");
    ok(run("--check").includes("log in order"), "and its own check passes on what it wrote");
    let refused = 0;
    for (const args of [["fix", "x"], ["feature"], []]) { try { run(...args); } catch (e) { if (e.status === 2) refused++; } }
    eq(refused, 3, "a kind it does not know, or no title, is refused and nothing is written");
    eq(R.parseLog(fs.readFileSync(path.join(tmp, "docs/releases.md"), "utf8")).length, entries.length, "the log is unchanged by a refused call");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

{
  const { gate } = await import("../scripts/deploy.mjs");
  const green = [{ name: "fast", status: "completed", conclusion: "success" }, { name: "reuse", status: "completed", conclusion: "skipped" }, { name: "test", status: "completed", conclusion: "success" }];
  eq(gate({ dirty: false, head: "a", main: "a", checks: green }), null, "DEPLOY: a clean checkout of main with every check passed may go live");
  ok(/not committed/.test(gate({ dirty: true, head: "a", main: "a", checks: green })), "uncommitted changes are refused");
  ok(/not origin\/main/.test(gate({ dirty: false, head: "b", main: "a", checks: green })), "a commit that is not main is refused");
  ok(/no check/.test(gate({ dirty: false, head: "a", main: "a", checks: [] })), "a commit no check ran on is refused");
  ok(/still running/.test(gate({ dirty: false, head: "a", main: "a", checks: [...green, { name: "shard (2)", status: "in_progress", conclusion: null }] })), "a commit whose checks are still running is refused");
  ok(/did not pass/.test(gate({ dirty: false, head: "a", main: "a", checks: [...green, { name: "shard (9)", status: "completed", conclusion: "failure" }] })), "a failed check is refused");
  ok(/did not pass/.test(gate({ dirty: false, head: "a", main: "a", checks: [...green, { name: "shard (9)", status: "completed", conclusion: "cancelled" }] })), "a cancelled check is refused");
  const scheduled = [{ name: "build", status: "completed", conclusion: "failure" }, { name: "probe", status: "completed", conclusion: "failure" }, { name: "build", status: "in_progress", conclusion: null }];
  eq(gate({ dirty: false, head: "a", main: "a", checks: [...green, ...scheduled] }), null, "DEPLOY: a scheduled workflow's failed or running job on the commit does not stop a deploy the regression workflow has passed");
  ok(/no check of the regression/.test(gate({ dirty: false, head: "a", main: "a", checks: scheduled })), "a commit only scheduled jobs ran on is refused");
  ok(/did not pass/.test(gate({ dirty: false, head: "a", main: "a", checks: [...green, ...scheduled, { name: "shard (9)", status: "completed", conclusion: "failure" }] })), "a failed shard is still refused beside scheduled jobs");
  ok(/test check/.test(gate({ dirty: false, head: "a", main: "a", checks: green.slice(0, 2) })), "passing checks without the final test check are refused");
}

const MUTANTS = [
  ["feature-keeps-last-number", [["return `${v.major}.${v.minor + 1}.0`;", "return `${v.major}.${v.minor + 1}.${v.patch}`;"]], /RESET/],
  ["performance-raises-middle", [["return `${v.major}.${v.minor}.${v.patch + 1}`;", "return `${v.major}.${v.minor + 1}.${v.patch}`;"]], /PERFORMANCE/],
  ["unknown-kind-is-feature", [["  if (kind === \"feature\") return", "  if (kind !== \"performance\") return"]], /KIND/],
  ["loose-parse", [["const RELEASE_RE = /^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$/;", "const RELEASE_RE = /(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)/;"]], /PARSE/],
  ["leading-zero-read", [["const RELEASE_RE = /^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$/;", "const RELEASE_RE = /^(\\d+)\\.(\\d+)\\.(\\d+)$/;"]], /PARSE/],
  ["log-order-unchecked", [["if (nextRelease(before.release, e.kind) !== e.release) problems.push", "if (false) problems.push"]], /LOG/],
  ["site-number-unchecked", [["if (entries[0].release !== current) problems.push", "if (false) problems.push"]], /LOG/],
  ["dates-unchecked", [["if (e.day < before.day) problems.push", "if (false) problems.push"]], /LOG/],
];
for (const [name, transforms, expect] of MUTANTS) {
  const m = await loadMutated("shared/flows-release.js", transforms);
  let why;
  try { why = detect(m); } catch (e) { why = "THREW " + e.message; }
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null && expect.test(why), `THE PLANTED WRONG BUILD "${name}" FAILS ITS NAMED CHECK`);
}

console.log(`flows-release: ${checks} checks passed`);
