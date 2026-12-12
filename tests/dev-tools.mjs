import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { FULL_SHA, summarize, checkRuns } from "../scripts/dev/gh.mjs";
import { waitForChecks, exitCode } from "../scripts/dev/pr-wait.mjs";
import { windowRefusal, gapRefusal, deployRefusals, mergeRefusals, releaseOf, verifyLive, merge, deploy, markerPath, DEPLOY_GAP_MS } from "../scripts/dev/ship.mjs";
import { parseList, classify, safeToRemove } from "../scripts/dev/worktrees.mjs";
import { plan, parseArgs, emitDirFor, launchesBrowser, ALWAYS, CHEAP_SECONDS } from "../scripts/prepush.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const SHA = "a".repeat(40);
const run = (name, status, conclusion) => ({ name, status, conclusion });
const t = (iso) => Date.parse(iso);

ok(FULL_SHA.test(SHA) && !FULL_SHA.test("a".repeat(39)) && !FULL_SHA.test("g".repeat(40)) && !FULL_SHA.test(SHA + "\n"), "only a full lower-case sha is a sha");
eq(summarize([run("a", "completed", "success"), run("b", "completed", "skipped")]).green, true, "success and skipped are green");
eq(summarize([run("a", "completed", "success"), run("b", "in_progress", null)]).pending, ["b"], "a running check is pending");
eq(summarize([run("a", "completed", "failure")]).bad, ["a"], "a failure is bad");
eq(summarize([run("a", "completed", "cancelled")]).green, false, "a cancelled check is not green");
eq(summarize([]).green, false, "no checks is not green");
eq(summarize(null).total, 0, "an unreadable body is empty");
assert.throws(() => checkRuns("abc"), /40-character/);
checks++;
eq(checkRuns(SHA, () => JSON.stringify({ check_runs: [run("x", "completed", "success")] })).green, true, "checkRuns reads through the injected runner");

const feed = (states) => { let i = 0; return () => states[Math.min(i++, states.length - 1)]; };
const clock = () => { let n = 0; return { now: () => n, sleep: async (ms) => { n += ms; } }; };
{
  const c = clock();
  const r = await waitForChecks(SHA, { read: feed([summarize([run("a", "in_progress", null)]), summarize([run("a", "completed", "success")])]), ...c, pollMs: 10 });
  eq(r.state, "green", "a wait ends green when every check completes green");
}
{
  const c = clock();
  const r = await waitForChecks(SHA, { read: feed([summarize([run("a", "completed", "failure")])]), ...c });
  eq([r.state, r.bad], ["red", ["a"]], "a wait ends red on a failure");
}
{
  const c = clock();
  const r = await waitForChecks(SHA, { read: feed([summarize([run("a", "in_progress", null)])]), deadlineMs: 100, pollMs: 40, ...c });
  ok(r.state === "timeout" && c.now() === 100, "a wait that never completes times out at its deadline, never later");
}
eq([exitCode("green"), exitCode("red"), exitCode("timeout")], [0, 1, 3], "exit codes say green, red and timeout apart");

ok(windowRefusal(t("2026-12-12T15:00:00Z")) === null, "a Saturday afternoon is open");
ok(windowRefusal(t("2026-12-13T13:00:00Z")) === null, "a Sunday is open");
ok(windowRefusal(t("2026-12-15T11:59:00Z")) === null, "a Tuesday before 12:00 is open");
ok(windowRefusal(t("2026-12-15T12:00:00Z")) !== null, "a Tuesday at 12:00 is closed");
ok(windowRefusal(t("2026-12-15T21:34:00Z")) !== null, "a Tuesday at 21:34 is closed");
ok(windowRefusal(t("2026-12-15T21:35:00Z")) === null, "a Tuesday at 21:35 is open");
ok(windowRefusal(t("2026-12-14T16:00:00Z")) !== null && windowRefusal(t("2026-12-18T16:00:00Z")) !== null, "Monday and Friday afternoons are closed");
ok(gapRefusal(t("2026-12-12T10:00:00Z"), null) === null && gapRefusal(t("2026-12-12T10:00:00Z"), NaN) === null, "no earlier deploy, no gap");
ok(gapRefusal(t("2026-12-12T10:14:00Z"), t("2026-12-12T10:00:00Z")) !== null, "fourteen minutes after a deploy is too soon");
ok(gapRefusal(t("2026-12-12T10:15:00Z"), t("2026-12-12T10:00:00Z")) === null, "fifteen minutes after is enough");
eq(deployRefusals({ now: t("2026-12-12T10:00:00Z"), lastDeployAt: null, mainGreen: true }), [], "a clear day with green checks has no refusal");
eq(deployRefusals({ now: t("2026-12-15T13:00:00Z"), lastDeployAt: t("2026-12-15T12:55:00Z"), mainGreen: false }).length, 3, "every refusal is reported");

const pr = (extra = {}) => ({ number: 7, title: "Release 9.9.9: x", state: "open", draft: true, merged: false, head: { sha: SHA }, ...extra });
eq(mergeRefusals({ sha: SHA, pr: pr(), green: true }), [], "a green open head merges");
ok(mergeRefusals({ sha: SHA.slice(0, 8), pr: pr(), green: true }).length === 1, "a short sha is refused");
ok(mergeRefusals({ sha: "b".repeat(40), pr: pr(), green: true }).length === 1, "another sha is refused");
ok(mergeRefusals({ sha: SHA, pr: pr({ merged: true, state: "closed" }), green: true }).length === 2, "a merged pull request is refused twice over");
ok(mergeRefusals({ sha: SHA, pr: pr(), green: false }).length === 1, "red checks are refused");
{
  const calls = [];
  const done = await merge(7, SHA, { read: () => pr(), runs: () => ({ green: true }), put: (a) => { calls.push(a); return { merged: true, sha: "c".repeat(40) }; }, log: () => {} });
  ok(done.ok && calls.length === 2 && calls[0][0].endsWith("/ccr/ready_for_review") && calls[1].includes("sha=" + SHA) && calls[1].includes("merge_method=squash"), "a draft is marked ready and then squash-merged on its exact sha");
  const refused = await merge(7, SHA, { read: () => pr(), runs: () => ({ green: false }), put: () => { throw new Error("must not write"); }, log: () => {} });
  ok(!refused.ok && refused.refusals.length === 1, "a refusal writes nothing");
  const ready = [];
  await merge(7, SHA, { read: () => pr({ draft: false }), runs: () => ({ green: true }), put: (a) => { ready.push(a[0]); return { merged: true, sha: SHA }; }, log: () => {} });
  ok(ready.length === 1 && ready[0].endsWith("/merge"), "a pull request already ready is merged without the ready call");
}
eq(releaseOf("<p>Release 2.61.0.</p>"), "2.61.0", "the release is read from the About page");
ok(releaseOf("none") === null, "no release is null");
eq(verifyLive({ html: "Release 2.61.0.", version: "524\n", health: '{"ok":true}' }, { release: "2.61.0", assets: "524" }), [], "a matching site verifies");
eq(verifyLive({ html: "Release 2.60.0.", version: "523", health: '{"ok":false}' }, { release: "2.61.0", assets: "524" }).length, 3, "a stale site fails all three checks");
ok(verifyLive({ html: "Release 2.61.0.", version: "524", health: "not json" }, { release: "2.61.0", assets: "524" }).length === 1, "an unreadable health body fails");

{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dev-tools-"));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dev-root-"));
  fs.mkdirSync(path.join(root, "shared"));
  fs.mkdirSync(path.join(root, "assets"));
  fs.writeFileSync(path.join(root, "shared/flows-release.js"), 'export const RELEASE = "9.9.9";\n');
  fs.writeFileSync(path.join(root, "assets/version.txt"), "900\n");
  let ran = 0;
  const base = { tmp, root, now: t("2026-12-12T10:00:00Z"), head: () => SHA, wait: async () => ({ state: "green" }), runDeploy: () => { ran++; }, fetchLive: () => ({ html: "Release 9.9.9.", version: "900", health: '{"ok":true}' }), log: () => {} };
  const first = await deploy(base);
  ok(first.ok && ran === 1 && JSON.parse(fs.readFileSync(markerPath(tmp), "utf8")).sha === SHA, "a deploy runs once, verifies the live site and records itself");
  const marker = JSON.parse(fs.readFileSync(markerPath(tmp), "utf8"));
  fs.writeFileSync(markerPath(tmp), JSON.stringify({ at: Date.now(), sha: SHA }));
  const soon = await deploy({ ...base, now: Date.now() + 60000 });
  ok(!soon.ok && ran === 1 && soon.refusals.length === 1, "a second deploy a minute later is refused without running");
  fs.rmSync(markerPath(tmp));
  const red = await deploy({ ...base, wait: async () => ({ state: "red" }) });
  ok(!red.ok && ran === 1, "red checks on main refuse the deploy without running it");
  const closed = await deploy({ ...base, now: t("2026-12-15T14:00:00Z") });
  ok(!closed.ok && ran === 1, "the weekday window refuses the deploy without running it");
  const stale = await deploy({ ...base, fetchLive: () => ({ html: "Release 9.9.8.", version: "900", health: '{"ok":true}' }) });
  ok(!stale.ok && stale.problems.length === 1 && ran === 2, "a deploy that leaves the old release live is reported failed");
  ok(Number.isFinite(marker.at) && DEPLOY_GAP_MS === 900000, "the gap is fifteen minutes");
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(root, { recursive: true, force: true });
}

eq(parseList("worktree /a/b/c\nHEAD abc\nbranch refs/heads/x\n\nworktree /d/e/f/g\nHEAD def\ndetached\n").map((e) => [e.path, e.branch]), [["/a/b/c", "x"], ["/d/e/f/g", null]], "worktrees are parsed with their branches");
ok(classify({ dirty: true, ahead: 0, mergedIntoMain: true, hasRemote: true }).keep, "uncommitted work is kept");
ok(classify({ dirty: false, ahead: 2, mergedIntoMain: false, hasRemote: true }).keep, "commits not on main are kept");
ok(classify({ dirty: false, ahead: 0, mergedIntoMain: false, hasRemote: false }).keep, "a branch with no remote copy is kept");
ok(!classify({ dirty: false, ahead: 0, mergedIntoMain: true, hasRemote: false }).keep, "a clean merged worktree can go");
ok(!safeToRemove("/a/b", "/x/y/z/w") && safeToRemove("/tmp/scratch/deep/wt", "/var/tmp/r/repo") && !safeToRemove("/var/tmp/r/repo", "/var/tmp/r/repo"), "a shallow path and the root itself are never removed");

const suites = [
  { name: "tiny", class: "N", medianS: 1 }, { name: "mid", class: "N", medianS: CHEAP_SECONDS - 1 }, { name: "slow", class: "N", medianS: 200 },
  { name: "page", class: "C", medianS: 5 }, { name: "srv", class: "W", medianS: 5 }, { name: "contracts", class: "N", medianS: 2 },
];
{
  const p = plan({ suites, changed: [], selected: [], withBrowser: false });
  ok(p.run.includes("tiny") && p.run.includes("mid") && p.run.includes("contracts"), "every cheap Node suite and the always set run");
  ok(!p.run.includes("slow") && !p.run.includes("page"), "a slow suite and a browser suite do not run by default");
  eq(p.unknown.sort(), ALWAYS.filter((n) => !suites.some((s) => s.name === n)).sort(), "names the registry lacks are reported");
  const q = plan({ suites, changed: [], selected: ["slow", "page", "srv"], withBrowser: false });
  eq([q.run.includes("slow"), q.run.includes("page"), q.left.sort()], [true, false, ["page", "srv"]], "an affected slow Node suite runs and an affected browser suite is left to CI");
  const w = plan({ suites, changed: [], selected: ["page"], withBrowser: true });
  ok(w.run.includes("page") && w.left.length === 0, "--with-browser runs the browser suites");
  const lb = plan({ suites: [...suites, { name: "shot", class: "N", medianS: 3, files: ["x"] }], changed: [], selected: [], withBrowser: false, usesBrowser: (s) => s.name === "shot" });
  ok(!lb.run.includes("shot") && lb.left.includes("shot") && lb.run.includes("tiny"), "a Node-class suite that launches a browser through the optional launcher is not run without one");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lb-")); fs.mkdirSync(path.join(dir, "tests"));
  fs.writeFileSync(path.join(dir, "tests", "a.mjs"), 'import { launch } from "./lib/browser.mjs";'); fs.writeFileSync(path.join(dir, "tests", "b.mjs"), "export const x = 1;");
  ok(launchesBrowser({ files: ["a.mjs"] }, dir) && !launchesBrowser({ files: ["b.mjs"] }, dir) && !launchesBrowser({ files: ["gone.mjs"] }, dir), "the launcher import is read from the suite's own files");
  const r = plan({ suites: [...suites, { name: "flows-now-render", class: "C", medianS: 9 }], changed: ["shared/flows-pages.js"], selected: [], withBrowser: false });
  ok(r.left.includes("flows-now-render"), "a path rule names a render suite, which stays with CI by default");
}
ok(emitDirFor("/a") === emitDirFor("/a") && emitDirFor("/a") !== emitDirFor("/b") && emitDirFor("/a", "/t").startsWith("/t/flows-emit-"), "each checkout has its own stable emit directory");
eq(parseArgs(["--list", "--with-browser", "--all", "--base=x", "--jobs=3"]), { list: true, all: true, withBrowser: true, base: "x", jobs: 3 }, "the flags are read");
assert.throws(() => parseArgs(["--nope"]), /unknown argument/);
checks++;

const bad = async (rel, from, to, probe, why) => {
  const m = await loadMutated(rel, [[from, to]]);
  let caught = false;
  try { await probe(m); } catch { caught = true; }
  ok(caught, `planted wrong build caught: ${why}`);
};
await bad("scripts/dev/ship.mjs", "lastDeployAt + DEPLOY_GAP_MS - now", "lastDeployAt - now", (m) => ok(m.gapRefusal(t("2026-12-12T10:05:00Z"), t("2026-12-12T10:00:00Z")) !== null), "the gap never fires");
await bad("scripts/dev/ship.mjs", "const weekday = d.getUTCDay() >= 1 && d.getUTCDay() <= 5;", "const weekday = true;", (m) => ok(m.windowRefusal(t("2026-12-12T15:00:00Z")) === null), "the weekend is closed too");
await bad("scripts/dev/ship.mjs", "minute < BLOCKED_UNTIL_MINUTE", "minute <= BLOCKED_UNTIL_MINUTE", (m) => ok(m.windowRefusal(t("2026-12-15T21:35:00Z")) === null), "the window runs a minute long");
await bad("scripts/dev/ship.mjs", "if (!FULL_SHA.test(String(sha)))", "if (false)", (m) => ok(m.mergeRefusals({ sha: "abc", pr: pr({ head: { sha: "abc" } }), green: true }).length === 1), "a short sha is accepted");
await bad("scripts/dev/ship.mjs", "if (pr.draft) put(", "if (false) put(", async (m) => {
  const calls = [];
  await m.merge(7, SHA, { read: () => pr(), runs: () => ({ green: true }), put: (a) => { calls.push(a[0]); return { merged: true, sha: SHA }; }, log: () => {} });
  ok(calls.length === 2);
}, "a draft is merged without being marked ready");
await bad("scripts/dev/gh.mjs", 'r.conclusion !== "skipped" && ', "", (m) => ok(m.summarize([run("a", "completed", "skipped")]).green), "a skipped check counts as bad");
await bad("scripts/dev/pr-wait.mjs", 'last.green ? "green" : "red"', '"green"', async (m) => { const r = await m.waitForChecks(SHA, { read: () => summarize([run("a", "completed", "failure")]), ...clock() }); ok(r.state === "red"); }, "a red wait reports green");
await bad("scripts/dev/worktrees.mjs", "if (dirty) return", "if (false) return", (m) => ok(m.classify({ dirty: true, ahead: 0, mergedIntoMain: true, hasRemote: true }).keep), "dirty work is not kept");
await bad("scripts/prepush.mjs", "(s.medianS || 0) < CHEAP_SECONDS", "(s.medianS || 0) < 0", (m) => ok(m.plan({ suites, changed: [], selected: [], withBrowser: false }).run.includes("tiny")), "the cheap set is empty");
await bad("scripts/prepush.mjs", 'const run = known.filter((n) => withBrowser || (byName.get(n).class === "N" && !usesBrowser(byName.get(n))));', "const run = known;", (m) => ok(!m.plan({ suites, changed: [], selected: ["page"], withBrowser: false }).run.includes("page")), "browser suites run by default");

console.log(`dev-tools: ${checks} checks`);
