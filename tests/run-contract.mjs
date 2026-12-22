import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_DIR, TIMEOUT_FLOOR_S, SLOW_FACTOR, SLOW_MARGIN_S, overMedian, KILL_GRACE_MS, TAIL_LINES, TAIL_LINE_CHARS, REPEAT_WINDOW_MS, MAX_TIMER_MS,
  loadManifest, timeoutFor, timerDelayMs, exitCodeFor, interrupt, countAssertions, parseArgs, selectSuites, UsageError, tailCollector,
  packShards, seatBrowsers, chooseSuites, needsBrowser, groupOf, CHROMIUM_SETUP_S, MAX_SHARDS,
  CI_SHARDS, CI_JOBS, SHARD_BALANCE, SUITES_DIR, shardBalance, shardWall, formatSuite,
} from "./run.mjs";
import { checkQuarantine, readQuarantine, recordedFor, dayMs, MAX_QUARANTINE_DAYS } from "./lib/quarantine.mjs";
import { retryAllowed, runsAlone, textTable, remedian } from "./run.mjs";
import { parseRunLog, medianOf, foldMedians, planMedians } from "./lib/ci-medians.mjs";
import { checkRegistry, partProblems, syncRegistry, readRegistry, globMatches, scanSuite, trackedFiles, scriptFiles, ROOT as REPO } from "./lib/suite-registry.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUN = path.join(HERE, "run.mjs");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const deep = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const throwsLike = (fn, re, msg) => { assert.throws(fn, re, msg); checks++; };
const writeSuites = (dir, list) => {
  const root = path.join(dir, SUITES_DIR);
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  for (const s of list) writeFileSync(path.join(root, `${s.name}.json`), formatSuite(s));
};
const scratch = realpathSync(mkdtempSync(path.join(tmpdir(), "run-contract-")));
process.on("exit", () => {
  const dir = path.join(scratch, "marks");
  for (const name of existsSync(dir) ? readdirSync(dir).filter((n) => /\.pids?$/.test(n)) : []) {
    const text = readFileSync(path.join(dir, name), "utf8");
    for (const pid of /^\d+$/.test(text) ? [Number(text)] : Object.values(JSON.parse(text))) {
      try { process.kill(pid, "SIGKILL"); } catch {}
    }
  }
  rmSync(scratch, { recursive: true, force: true });
});

{
  eq(DEFAULT_DIR, HERE, "the runner's default directory is tests/, wherever it is invoked from");
  const pkg = JSON.parse(readFileSync(path.join(HERE, "package.json"), "utf8"));
  eq(pkg.scripts.test, "node run.mjs", "npm test is the fail-late runner, not an && chain that stops at the first failure");
  const suites = loadManifest();
  const scriptNames = Object.keys(pkg.scripts).filter((k) => k.startsWith("test:")).sort();
  const scripted = suites.filter((s) => pkg.scripts[s.script] !== undefined);
  deep(scripted.map((s) => s.script).sort(), scriptNames, "tests/suites/ registers every test:* script of package.json exactly once, and no other");
  ok(suites.every((s) => pkg.scripts[s.script] !== undefined || (typeof s.command === "string" && s.command.trim() !== "")), "a suite without a package.json script carries its own command, so a new suite touches no line of package.json");
  eq(new Set(suites.map((s) => s.name)).size, suites.length, "no suite is listed twice");
  ok(suites.length >= 80, `the suites of the old chain are all registered (${suites.length})`);
  eq(suites[0].name, "contracts", "the asset and curriculum contracts still run first, the fast suites ahead of the rest and each group in name order");
  deep(suites.map((s) => s.name), [...suites].sort((a, b) => (a.group === "fast" ? 0 : 1) - (b.group === "fast" ? 0 : 1) || (a.name < b.name ? -1 : 1)).map((s) => s.name), "the manifest order is a function of the files' names alone, never of the order they were added in");
  const filesOnDisk = readdirSync(path.join(HERE, SUITES_DIR)).sort();
  deep(filesOnDisk, suites.map((s) => `${s.name}.json`).sort(), "one file per suite, named for it, and nothing else in the directory");
  ok(filesOnDisk.every((f) => /^[a-z0-9][a-z0-9-]*\.json$/.test(f)), "every file name is a suite name");
  ok(filesOnDisk.every((f) => { const t = readFileSync(path.join(HERE, SUITES_DIR, f), "utf8"); return t.endsWith("}\n") && t.split("\n").length === 2; }), "every suite file is one line, so a suite is added, changed or removed on a line no other suite shares");
  ok(suites.some((s) => s.name === "run" && s.command === "node run-contract.mjs"), "this contract is itself a registered suite");
  for (const s of suites) {
    ok(typeof s.command === "string" && s.command.trim().length > 0, `${s.name}: has a command`);
    ok(["N", "C", "W"].includes(s.class), `${s.name}: is classed N, C or W`);
    const t = timeoutFor(s);
    ok(t >= TIMEOUT_FLOOR_S && t >= 3 * (s.medianS || 0), `${s.name}: its timeout (${t} s) is at least the floor and three medians`);
  }
}

{
  const manifest = readRegistry(REPO);
  const pkg = JSON.parse(readFileSync(path.join(HERE, "package.json"), "utf8"));
  const tracked = trackedFiles(REPO);
  deep(checkRegistry({ root: REPO, manifest, pkg, tracked }), [], "the committed tests/suites/ agrees with the tree: every suite's files, class, group, timing flag and covers, and every helper reached by a suite");
  deep(syncRegistry({ root: REPO, manifest, pkg, tracked }).suites.map(formatSuite), readdirSync(path.join(HERE, SUITES_DIR)).sort().map((f) => readFileSync(path.join(HERE, SUITES_DIR, f), "utf8")), "syncing the committed registry changes nothing, so adding a suite is one file with a name and a sync");
  eq(manifest.version, 2, "the registry is version 2");
  deep(manifest.suites.filter((s) => s.timing).map((s) => s.name).sort(), ["flows-ws-probe", "flows-premium-rank", "flows-rt", "flows-live", "flows-reads", "flows-verdict", "flows-dossier-reads", "flows-ask", "flows-reading-worker", "flows-quant", "route-matrix", "flows-freshness", "flows-odds", "flows-screen", "flows-field-layout", "flows-quant-view"].sort(), "the sixteen suites with in-process CPU or wall-clock gates carry the timing flag");
  ok(manifest.suites.every((s) => ["fast", "shard"].includes(s.group)), "every suite names its group");
  deep(manifest.suites.filter((s) => s.group === "fast").map((s) => s.name), ["contracts", "run"], "only contracts and run are fast");
  const classes = manifest.suites.reduce((n, s) => ({ ...n, [s.class]: (n[s.class] || 0) + 1 }), {});
  ok(classes.N > 40 && classes.C > 10 && classes.W > 10, `the scan finds all three classes (${JSON.stringify(classes)})`);
  const flowsRt = manifest.suites.find((s) => s.name === "flows-rt");
  deep(scriptFiles(pkg.scripts["test:flows-rt"]), flowsRt.files, "the files of a suite are the files its script runs, flags skipped");
  deep(scriptFiles("node ../scripts/flows-pipeline.mjs --dry-run && node flows-pipeline-contract.mjs"), ["../scripts/flows-pipeline.mjs", "flows-pipeline-contract.mjs"], "and a chain of commands lists each");
  ok(globMatches("a/*.js", "a/b.js") && !globMatches("a/*.js", "a/c/b.js") && globMatches("a/**/*.js", "a/c/d/b.js") && globMatches("a/**/*.js", "a/b.js") && !globMatches("a/*.js", "a/b.mjs"), "covers globs: * stays in a directory, ** crosses them");
}

{
  const root = path.join(scratch, "reg");
  const put = (rel, body) => { mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); writeFileSync(path.join(root, rel), body); };
  put("tests/package.json", "{}");
  put("tests/alpha.mjs", `import { x } from "./helper.mjs";\nimport { readFileSync } from "node:fs";\nreadFileSync("../data/base.json");\nconsole.log(x);\n`);
  put("tests/helper.mjs", `export const x = 1;\nconst later = async (n) => import(n);\n`);
  put("tests/beta.mjs", `import { startWorker } from "./worker-server.mjs";\nawait startWorker();\n`);
  put("tests/worker-server.mjs", `import http from "node:http";\nexport const startWorker = () => http;\n`);
  put("tests/gamma.mjs", `import { chromium } from "playwright";\nimport { readFileSync } from "node:fs";\nreadFileSync("../assets/page.html");\nvoid chromium;\n`);
  put("tests/delta.mjs", `import { launch } from "./lib/browser.mjs";\nvoid launch;\n`);
  put("tests/lib/browser.mjs", `import { chromium } from "playwright";\nexport const launch = () => chromium;\n`);
  put("data/base.json", "{}");
  put("assets/page.html", "<p></p>");
  const pkg = { scripts: { "test:alpha": "node alpha.mjs", "test:beta": "node --disable-warning=ExperimentalWarning beta.mjs", "test:gamma": "node gamma.mjs", "test:delta": "node delta.mjs" } };
  const tracked = ["data/base.json", "assets/page.html", "tests/alpha.mjs", "tests/helper.mjs", "tests/beta.mjs", "tests/worker-server.mjs", "tests/gamma.mjs", "tests/delta.mjs", "tests/lib/browser.mjs"];
  const seed = { version: 1, suites: ["alpha", "beta", "gamma", "delta"].map((name) => ({ name, medianS: 1 })) };
  const good = syncRegistry({ root, manifest: seed, pkg, tracked });
  deep(good.suites.map((x) => [x.name, x.class]), [["alpha", "N"], ["beta", "W"], ["gamma", "C"], ["delta", "N"]], "scan: a worker-server import is W, a playwright import is C, neither is N, and the shared launcher is not counted as a playwright import");
  deep(good.suites.find((x) => x.name === "alpha").covers, ["data/base.json"], "scan: a literal path read outside the import closure becomes a covers entry");
  deep(good.suites.find((x) => x.name === "gamma").covers, ["assets/page.html"], "scan: and so does an HTML page read relative to tests/");
  ok(good.support === undefined, "scan: a file no suite runs is not listed anywhere; it is a helper because a suite's import closure reaches it");
  deep(checkRegistry({ root, manifest: good, pkg, tracked }), [], "a registry made by sync passes the check");
  const mutate = (fn, extra = {}) => {
    const m = JSON.parse(JSON.stringify(good));
    fn(m);
    return checkRegistry({ root, manifest: m, pkg: extra.pkg || pkg, tracked: extra.tracked || tracked });
  };
  const has = (problems, re, msg) => ok(problems.some((p) => re.test(p)), `${msg}: ${JSON.stringify(problems.slice(0, 3))}`);

  put("tests/zz-dummy.mjs", `console.log("a suite nobody registered");\n`);
  has(checkRegistry({ root, manifest: good, pkg, tracked }), /tests\/zz-dummy\.mjs is in no suite's files and no suite's import closure reaches it/, "mutation: an unregistered test file fails the check");
  rmSync(path.join(root, "tests/zz-dummy.mjs"));
  put("tests/lib/zz-helper.mjs", `export const z = 1;\n`);
  has(checkRegistry({ root, manifest: good, pkg, tracked }), /tests\/lib\/zz-helper\.mjs is in no suite's files and no suite's import closure reaches it/, "mutation: an unregistered helper under lib fails too");
  rmSync(path.join(root, "tests/lib/zz-helper.mjs"));
  deep(checkRegistry({ root, manifest: good, pkg, tracked }), [], "and removing them restores a clean check");

  has(mutate((m) => { m.suites[0].class = "W"; }), /alpha is class W, but its import closure makes it N/, "mutation: a pure-Node suite classed W fails");
  has(mutate((m) => { m.suites[1].class = "N"; }), /beta is class N, but its import closure makes it W \(it imports tests\/worker-server\.mjs\)/, "mutation: a server suite classed N fails");
  has(mutate((m) => { m.suites[2].class = "N"; }), /gamma is class N, but its import closure makes it C/, "mutation: a browser suite classed N fails");
  has(mutate((m) => { m.suites[3].class = "C"; }), /delta is class C, but its import closure makes it N/, "mutation: the optional launcher does not make a suite C");
  has(mutate((m) => { m.suites[0].class = "X"; }), /class "X", not N, C or W/, "mutation: an unknown class fails");
  has(mutate((m) => { m.suites[0].files = ["other.mjs"]; }), /alpha lists files \["other\.mjs"\], but its script runs \["alpha\.mjs"\]/, "mutation: a files list that differs from the script fails");
  has(mutate((m) => { delete m.suites[0].files; }), /alpha lists files/, "mutation: a missing files list fails");
  has(mutate(() => {}, { pkg: { scripts: { ...pkg.scripts, "test:alpha": "node alpha.mjs && node helper.mjs" } } }), /alpha lists files/, "mutation: a script that grew a command fails until the registry follows");
  has(mutate(() => {}, { pkg: { scripts: { ...pkg.scripts, "test:alpha": "node missing.mjs" } } }), /alpha runs missing\.mjs, which does not exist/, "mutation: a script naming a file that is not there fails");
  has(mutate((m) => { m.suites[0].group = "slow"; }), /alpha has group "slow"/, "mutation: an unknown group fails");
  has(mutate((m) => { delete m.suites[1].group; }), /beta has group undefined/, "mutation: a missing group fails");
  has(mutate((m) => { m.suites[0].timing = "yes"; }), /alpha has no boolean timing flag/, "mutation: a timing flag that is not boolean fails");
  has(mutate((m) => { m.suites[0].covers = []; }), /alpha reads data\/base\.json outside its import closure, and no covers entry names it/, "mutation: a read the covers do not name fails");
  has(mutate((m) => { m.suites[0].covers.push("gone/*.json"); }), /alpha covers gone\/\*\.json, which matches no file/, "mutation: a covers glob that matches nothing fails");
  deep(mutate((m) => { m.suites[0].covers = ["data/*.json"]; }), [], "a covers glob that matches the read is enough");
  const parted = (list) => {
    const m = JSON.parse(JSON.stringify(good));
    const base = m.suites.find((x) => x.name === "alpha");
    m.suites = m.suites.filter((x) => x.name !== "alpha");
    for (const [name, part] of list) m.suites.push({ ...base, name, command: `node alpha.mjs --part=${part}` });
    return checkRegistry({ root, manifest: m, pkg: { scripts: Object.fromEntries(Object.entries(pkg.scripts).filter(([k]) => k !== "test:alpha")) }, tracked });
  };
  deep(parted([["alpha-a", "1/3"], ["alpha-b", "2/3"], ["alpha-c", "3/3"]]), [], "a file run as 1/3, 2/3 and 3/3 by three suites is whole");
  deep(parted([["alpha-a", "1/1"]]), [], "and so is a single part of one");
  has(parted([["alpha-a", "1/3"], ["alpha-c", "3/3"]]), /tests\/alpha\.mjs is run in parts 1\/3 \(alpha-a\), 3\/3 \(alpha-c\), which is not each of 1\/n to n\/n exactly once/, "mutation: A SPLIT SUITE WITH A PART NO SUITE RUNS FAILS");
  has(parted([["alpha-a", "1/2"], ["alpha-b", "1/2"]]), /tests\/alpha\.mjs is run in parts/, "mutation: the same part twice and the other never fails");
  has(parted([["alpha-a", "1/2"], ["alpha-b", "2/3"], ["alpha-c", "3/3"]]), /tests\/alpha\.mjs is run in parts/, "mutation: parts cut to two different counts fail");
  has(parted([["alpha-a", "1/2"], ["alpha-b", "2/2"], ["alpha-c", "3/2"]]), /tests\/alpha\.mjs is run in parts/, "mutation: a part past the count fails");
  has(parted([["alpha-a", "0/2"], ["alpha-b", "1/2"]]), /tests\/alpha\.mjs is run in parts/, "mutation: parts counted from zero fail");
  deep(partProblems(new Map()), [], "a registry with no split suite has no part to miss");
  put("tests/lonely.mjs", `console.log("nothing imports me");\n`);
  has(mutate(() => {}, { tracked: [...tracked, "tests/lonely.mjs"] }), /tests\/lonely\.mjs is in no suite's files and no suite's import closure reaches it/, "mutation: a file nothing reaches is an orphan and fails");
  rmSync(path.join(root, "tests/lonely.mjs"));

  const lm = path.join(scratch, "reg-lm");
  mkdirSync(lm);
  writeFileSync(path.join(lm, "package.json"), JSON.stringify({ scripts: { "test:alpha": "node a.mjs" } }));
  const load = (suite) => { writeSuites(lm, [suite]); return () => loadManifest(lm); };
  deep(load({ name: "alpha", class: "N", group: "shard", timing: true, files: ["a.mjs"], covers: ["x/*.js"] })().map((x) => x.timing), [true], "the runner reads the new fields without changing what it runs");
  throwsLike(load({ name: "alpha", timing: "yes" }), /timing flag/, "the runner refuses a timing flag that is not boolean");
  throwsLike(load({ name: "alpha", files: [] }), /bad files list/, "the runner refuses an empty files list");
  throwsLike(load({ name: "alpha", covers: [3] }), /bad covers list/, "the runner refuses a covers list of non-strings");
  deep(load({ name: "alpha", class: "N" })().map((x) => x.name), ["alpha"], "and a bare entry, as the fixtures use, still loads");
  void scanSuite;
}

{
  eq(timeoutFor({ medianS: 374.9 }), 1125, "the default timeout is three medians, rounded up");
  eq(timeoutFor({ medianS: 0.1 }), TIMEOUT_FLOOR_S, "a sub-second suite still gets the floor");
  eq(timeoutFor({ medianS: null }), TIMEOUT_FLOOR_S, "an unmeasured suite gets the floor");
  eq(timeoutFor({ medianS: 374.9, timeoutS: 30 }), 30, "an explicit timeoutS wins over the median");
  eq(timeoutFor({ medianS: 100 }, 2), 600, "--timeout-scale multiplies the timeout");
  eq(timerDelayMs(1125), 1125000, "a timeout is armed in milliseconds");
  eq(timerDelayMs(1125 * 100000), MAX_TIMER_MS, "a timeout past setTimeout's 2^31-1 ms is capped there, never wrapped to 1 ms by Node");
  eq(timerDelayMs(TIMEOUT_FLOOR_S * 17900), MAX_TIMER_MS, "the cap holds for a floor suite at a scale of 17,900 too");
  eq(TIMEOUT_FLOOR_S, 300, "THE FLOOR IS 300 S: a suite whose median has grown past its registry line is not killed at 120 s as red (runs 38118172148 and 38119794299)");
  eq(timeoutFor({ medianS: 28.9 }), 300, "a 29 s median gets the floor, so the worker suite at 211 s is not killed");
  eq(timeoutFor({ medianS: 101 }), 303, "and three medians take over just above 100 s");
  deep([overMedian({ medianS: 28.9 }, 211), overMedian({ medianS: 28.9 }, 57), overMedian({ medianS: 28.9 }, 59), overMedian({ medianS: 100 }, 201), overMedian({ medianS: 100 }, 200), overMedian({ medianS: 0.1 }, 5), overMedian({ medianS: null }, 500), overMedian({ medianS: 28.9 }, null)],
    [true, false, true, true, false, false, false, false],
    `a pass over ${SLOW_FACTOR} medians and more than ${SLOW_MARGIN_S} s past the median is flagged SLOW; a sub-second fixture, an unmeasured suite and an unknown duration never are`);
  deep(["SIGINT", "SIGTERM", "SIGHUP"].map(exitCodeFor), [130, 143, 129], "an interrupted run exits 128 plus the signal's number");
  deep([interrupt("SIGINT", 1000), interrupt("SIGINT", 1005), interrupt("SIGTERM", 1000 + REPEAT_WINDOW_MS - 1), interrupt("SIGINT", 1000 + REPEAT_WINDOW_MS + 100)], ["forward", "repeat", "repeat", "kill"],
    "the first signal is forwarded, a repeat inside the window (one Ctrl-C delivered by the terminal and by npm) is not an escalation, a later one is");
  eq(countAssertions("✓ flows-x: 1,204 assertions — a\nnoise\n✓ flows-y: 3 assertions\n"), 1207, "assertion counts of every ✓ line are summed, thousands separators read");
  eq(countAssertions("flows-reads-contract: 40 checks passed\nflows-reading: 2 checks\n"), 42, "the suites that print \"N checks\" are counted too");
  eq(countAssertions("a sentence that mentions 3 assertions: 4 checks\n"), null, "a count only counts at the head of a line");
  eq(countAssertions("✓ contracts: 7 curricula\n"), null, "a suite that prints no count has none, not zero");
  deep(parseArgs(["--bail", "--only", "a,b", "--timeout-scale=3"]).only, ["a", "b"], "--only takes a comma list");
  eq(parseArgs(["--bail"]).bail, true, "--bail is parsed");
  eq(parseArgs([]).bail, false, "fail-late is the default");
  throwsLike(() => parseArgs(["--shardz"]), UsageError, "an unknown flag is a usage error");
  throwsLike(() => parseArgs(["--timeout-scale", "0"]), UsageError, "a zero timeout scale is refused");
  throwsLike(() => selectSuites([{ name: "a" }], ["b"]), /unknown suites: b/, "--only of an unknown suite is refused");
  throwsLike(() => selectSuites([{ name: "a" }], []), UsageError, "an --only that names no suite is refused, not run as an empty green run");
  eq(TAIL_LINES, 40, "a failure carries 40 lines of tail, as W09-P2 and the row require");
  eq(TAIL_LINE_CHARS, 400, "each tail line is capped at 400 characters");
  const c = tailCollector();
  for (let i = 0; i < 48; i++) c.take("stdout", "y".repeat(65536));
  ok(c.pending() <= TAIL_LINE_CHARS + 1, `3 MiB written with no newline holds at most one capped line in memory (${c.pending()} characters)`);
  c.take("stderr", "\u001b[31m✓ late-line: 7 assertions\u001b[0m");
  c.take("stdout", "z\n✓ head: 2 checks\n");
  c.end();
  deep(c.tail, ["y".repeat(TAIL_LINE_CHARS) + "…", "✓ head: 2 checks", "✓ late-line: 7 assertions"], "every line, the unterminated last ones too, is capped and stripped of colour");
  eq(c.assertions, 9, "and counted");
  eq(c.pending(), 0, "nothing is left pending after the end");
}

const fx = path.join(scratch, "fx");
mkdirSync(fx);
const marks = path.join(scratch, "marks");
mkdirSync(marks);
const file = (name, body) => writeFileSync(path.join(fx, name), body);
file("pass.mjs", `console.log("✓ pass: 3 assertions — fine"); console.log("✓ pass-two: 1,204 assertions");\n`);
file("fail.mjs", `for (let i = 1; i <= 50; i++) console.log("fail line " + i); console.error("boom: the deliberate failure"); process.exitCode = 1;\n`);
file("hang.mjs", `import { spawn } from "node:child_process"; import { writeFileSync } from "node:fs";
const g = spawn(process.execPath, ["-e", "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)"], { stdio: "ignore" });
writeFileSync(${JSON.stringify(path.join(marks, "hang.pids"))}, JSON.stringify({ self: process.pid, grandchild: g.pid }));
process.on("SIGTERM", () => console.log("hang: ignoring SIGTERM"));
console.log("hang: started"); setInterval(() => {}, 1000);\n`);
file("flaky.mjs", `import { existsSync, writeFileSync } from "node:fs";
const m = ${JSON.stringify(path.join(marks, "flaky.once"))};
if (!existsSync(m)) { writeFileSync(m, "1"); console.error("flaky: failed the first time"); process.exit(1); }
console.log("✓ flaky: 2 assertions");\n`);
file("late.mjs", `import { writeFileSync } from "node:fs";
writeFileSync(${JSON.stringify(path.join(marks, "late.json"))}, JSON.stringify({ cwd: process.cwd(), path: process.env.PATH, diff: process.env.ASSET_DIFF_BASE || null }));
console.log("✓ late: 5 assertions");\n`);
const fixturePkg = {
  name: "fixture", private: true, type: "module",
  scripts: {
    test: "node run.mjs",
    "test:pass": "node pass.mjs",
    "test:fail": "node fail.mjs",
    "test:hang": "node hang.mjs",
    "test:flaky": "node flaky.mjs",
    "test:late": "node late.mjs && node pass.mjs",
  },
};
const fixtureSuites = {
  version: 1,
  suites: [
    { name: "pass", class: "N", medianS: 0.1 },
    { name: "fail", class: "N", medianS: 0.1 },
    { name: "hang", class: "N", medianS: 0.1, timeoutS: 1 },
    { name: "flaky", class: "N", medianS: 0.1 },
    { name: "late", class: "N", medianS: 0.1 },
  ],
};
const writeFixture = (pkg = fixturePkg, suites = fixtureSuites) => {
  file("package.json", JSON.stringify(pkg, null, 2));
  writeSuites(fx, suites.suites);
};
writeFixture();

const run = (args, { summary = null, env = {}, dir = fx } = {}) => {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [RUN, "--dir", dir, ...args], {
    cwd: scratch,
    encoding: "utf8",
    timeout: 60000,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GITHUB_STEP_SUMMARY: summary || "", ...env },
  });
  return { ...r, ms: Date.now() - t0 };
};
const exitedOrZombie = (pid) => {
  if (existsSync("/proc/self/stat")) {
    try { return /^\d+ \(.*\) Z/.test(readFileSync(`/proc/${pid}/stat`, "utf8")); } catch { return true; }
  }
  const ps = spawnSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" });
  if (ps.error) return false;
  return ps.status !== 0 || /^\s*Z/.test(ps.stdout);
};
const alive = (pid) => { try { process.kill(pid, 0); } catch { return false; } return !exitedOrZombie(pid); };
const goneSoon = async (pid, ms = 1500) => {
  const until = Date.now() + ms;
  while (alive(pid)) {
    if (Date.now() > until) return false;
    await new Promise((r) => setTimeout(r, 25));
  }
  return true;
};
const tableRows = (md) => md.split("\n").filter((l) => /^\| \d+ \| `/.test(l));

{
  const summary = path.join(scratch, "summary-full.md");
  writeFileSync(summary, "previous step's summary\n");
  const r = run([], { summary, env: { ASSET_DIFF_BASE: "abc123" } });
  eq(r.status, 1, `a run with failures exits 1 (got ${r.status}; ${r.stderr.slice(-400)})`);
  const order = ["test:fail", "test:flaky", "test:hang", "test:late", "test:pass"].map((s) => r.stdout.indexOf(`> ${s}\n`));
  ok(order.every((i) => i >= 0), "every suite was attempted, the ones after a failure and after a hang included");
  deep([...order].sort((a, b) => a - b), order, "suites run in manifest order, which is name order");
  ok(existsSync(path.join(marks, "late.json")), "the suite after the failures really ran");
  const late = JSON.parse(readFileSync(path.join(marks, "late.json"), "utf8"));
  eq(late.cwd, fx, "every suite is spawned with the manifest's directory (tests/) as its cwd");
  ok(late.path.split(path.delimiter)[0] === path.join(fx, "node_modules", ".bin"), "node_modules/.bin leads PATH, as under npm run");
  eq(late.diff, "abc123", "the environment (ASSET_DIFF_BASE) reaches the suites");

  const pids = JSON.parse(readFileSync(path.join(marks, "hang.pids"), "utf8"));
  ok(await goneSoon(pids.self), "the hung suite was killed although it ignores SIGTERM");
  ok(await goneSoon(pids.grandchild), "the hung suite's own child process was killed with it (the whole process group)");
  ok(r.ms < 1000 + KILL_GRACE_MS + 8000, `the hang cost its timeout and the kill grace, not the caller's limit (${r.ms} ms)`);

  const md = readFileSync(summary, "utf8");
  ok(md.startsWith("previous step's summary\n"), "the step summary is appended to, never overwritten");
  const rows = tableRows(md);
  eq(rows.length, 5, "the summary has one row per suite");
  ok(/`pass` \| ✅ passed \| [\d.]+ \| 1207 \|/.test(rows[4]), `the passing suite's assertions are counted: ${rows[4]}`);
  ok(/`fail` \| ❌ failed \(exit 1\)/.test(rows[0]), `the failure is reported with its exit code: ${rows[0]}`);
  ok(/`hang` \| ⏱️ timed out at 1 s/.test(rows[2]), `the hang is reported as a timeout: ${rows[2]}`);
  ok(/`flaky` \| ❌ failed \(exit 1\)/.test(rows[1]), `a flaky failure is reported, not retried away: ${rows[1]}`);
  ok(/`late` \| ✅ passed \| [\d.]+ \| 1212 \|/.test(rows[3]), `a suite of two commands sums both counts: ${rows[3]}`);
  ok(/### Regression suites: 3 of 5 failed/.test(md), "the heading counts the failures");
  ok(/2 passed, 2 failed, 1 timed out, 0 not run; 2419 assertions/.test(md), "the totals line adds every column");
  const failBlock = md.split("<code>fail</code>")[1].split("</details>")[0];
  const fenced = failBlock.split("```text\n")[1].split("\n```")[0].split("\n");
  eq(fenced.length, 40, "a failure carries its last 40 lines");
  ok(fenced.includes("fail line 50") && fenced.some((l) => l.startsWith("boom")), "the tail holds the end of stdout and the stderr");
  ok(!fenced.includes("fail line 1") && !fenced.includes("fail line 10"), "and not the head of the output");
  ok(md.includes("<code>hang</code>: timed out at 1 s") && md.includes("hang: started"), "the hang's tail is reported too");
  ok(!md.includes("<code>pass</code>"), "a passing suite has no tail");
  ok(/^\s*4\s+late\s+passed\s+[\d.]+\s+1212$/m.test(r.stdout), "the same table is printed to stdout");
  ok(r.stdout.includes("5 suites: 2 passed, 2 failed, 1 timed out, 0 not run"), "with its totals");
}

{
  rmSync(path.join(marks, "late.json"), { force: true });
  rmSync(path.join(marks, "hang.pids"), { force: true });
  const summary = path.join(scratch, "summary-bail.md");
  const r = run(["--bail"], { summary });
  eq(r.status, 1, "--bail still exits 1");
  ok(!r.stdout.includes("> test:hang"), "--bail stops at the first failure");
  ok(!existsSync(path.join(marks, "hang.pids")) && !existsSync(path.join(marks, "late.json")), "no later suite starts under --bail");
  const rows = tableRows(readFileSync(summary, "utf8"));
  eq(rows.length, 5, "the suites --bail never started are still listed");
  ok(rows.slice(1).every((l) => l.includes("⏭️ not run")), "as not run");
}

{
  const summary = path.join(scratch, "summary-green.md");
  const r = run(["--only", "pass,late"], { summary });
  eq(r.status, 0, "a run with no failure exits 0");
  ok(!r.stdout.includes("> test:fail"), "--only runs the named suites alone");
  ok(readFileSync(summary, "utf8").includes("### Regression suites: all 2 passed"), "a green summary says so");
  const again = run(["--only", "flaky"]);
  eq(again.status, 0, "the flaky fixture passes on its second call (its first was reported, never hidden)");
  const quiet = run(["--only", "pass"]);
  eq(quiet.status, 0, "with GITHUB_STEP_SUMMARY empty the run writes no summary and still succeeds");
  const onlyTimeout = run(["--only", "pass,hang"]);
  eq(onlyTimeout.status, 1, "a run whose only problem is a timeout exits 1");
  ok(onlyTimeout.stdout.includes("2 suites: 1 passed, 0 failed, 1 timed out"), "and reports the timeout");
}

{
  writeFixture({ ...fixturePkg, scripts: { ...fixturePkg.scripts, "test:orphan": "node pass.mjs" } });
  const r = run([]);
  eq(r.status, 2, "a test:* script with no file in tests/suites/ stops the runner before any suite (exit 2)");
  ok(r.stderr.includes("test:orphan is not in suites/"), "naming the script");
  ok(!r.stdout.includes("> test:pass"), "and nothing ran");
  writeFixture(fixturePkg, { version: 1, suites: [...fixtureSuites.suites, { name: "ghost", class: "N", medianS: 1 }] });
  const g = run([]);
  eq(g.status, 2, "a suite with neither a script nor a command is refused");
  ok(g.stderr.includes("ghost has neither a command nor a test:ghost script"), "naming the suite");
  writeFixture(fixturePkg, { version: 1, suites: [...fixtureSuites.suites, { name: "viacmd", class: "N", medianS: 1, command: "node pass.mjs" }] });
  const c = run(["--only", "viacmd"]);
  eq(c.status, 0, `a suite that carries its own command runs with no package.json script (${c.stderr.slice(-200)})`);
  ok(c.stdout.includes("> node pass.mjs") && c.stdout.includes("1 suites: 1 passed"), "and is run by that command");
  writeFixture(fixturePkg, { version: 1, suites: [...fixtureSuites.suites.slice(1), { ...fixtureSuites.suites[0], command: "node pass.mjs" }] });
  ok(run([]).stderr.includes("pass has both a command and a test:pass script"), "a suite with a command and a script has two commands and is refused");
  writeFixture(fixturePkg, { version: 1, suites: [...fixtureSuites.suites, { name: "late2", class: "N", medianS: 1, command: " " }] });
  ok(run([]).stderr.includes("late2 has an empty command"), "an empty command is refused");
  writeFixture();
  writeFileSync(path.join(fx, SUITES_DIR, "pass.json"), formatSuite({ name: "fail", class: "N", medianS: 0.1 }));
  const dupe = run([]);
  ok(dupe.status === 2 && dupe.stderr.includes("pass.json: holds suite \"fail\""), "a file that registers another file's suite is refused, so a suite is listed once by construction");
  writeFileSync(path.join(fx, SUITES_DIR, "pass.json"), "{not json\n");
  ok(run([]).stderr.includes("pass.json: not valid JSON"), "a file that is not JSON is refused");
  writeFixture();
  writeSuites(fx, fixtureSuites.suites.map((s, i) => (i === 0 ? { ...s, shard: CI_SHARDS + 1 } : s)));
  ok(run([]).stderr.includes(`pass pins shard ${CI_SHARDS + 1}, not an integer from 1 to ${CI_SHARDS}`), "a pin outside the shard count is refused");
  writeSuites(fx, fixtureSuites.suites.map((s, i) => (i === 0 ? { ...s, shard: 2.5 } : s)));
  ok(run([]).stderr.includes("pass pins shard 2.5"), "and a fractional one");
  writeSuites(fx, fixtureSuites.suites.map((s, i) => (i === 0 ? { ...s, setupS: 0 } : s)));
  ok(run([]).stderr.includes("has a setupS that is not a positive number of seconds"), "a setupS of zero is refused: a suite with no setup of its own states none");
  writeFixture();
  const u = run(["--only", "nope"]);
  eq(u.status, 2, "--only of an unknown suite exits 2");
  eq(run(["--frobnicate"]).status, 2, "an unknown flag exits 2");
  for (const empty of [["--only="], ["--only", ","], ["--only", " , "]]) {
    const e = run(empty);
    eq(e.status, 2, `${empty.join(" ")} selects no suite and exits 2, never a green run of nothing`);
    ok(e.stderr.includes("names no suite") && !e.stdout.includes("> test:"), "naming the problem, with nothing run");
  }
}

const fx2 = path.join(scratch, "fx2");
mkdirSync(fx2);
const file2 = (name, body) => writeFileSync(path.join(fx2, name), body);
const mark = (name) => path.join(marks, name);
file2("pass.mjs", `console.log("✓ pass: 3 assertions");\n`);
file2("after.mjs", `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(mark("after.ran"))}, "1"); console.log("✓ after: 1 assertions");\n`);
file2("sweeper.mjs", `import { spawn } from "node:child_process"; import { writeFileSync } from "node:fs";
const g = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { detached: true, stdio: "ignore" });
g.unref();
let got = 0;
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => {
  console.log("sweeper: " + sig + " received, sweeping");
  if (got++) return;
  setTimeout(() => {
    try { process.kill(-g.pid, "SIGKILL"); } catch {}
    writeFileSync(${JSON.stringify(mark("sweeper.swept"))}, sig);
    process.exit(sig === "SIGINT" ? 130 : 143);
  }, 400);
});
writeFileSync(${JSON.stringify(mark("sweeper.pids"))}, JSON.stringify({ self: process.pid, escapee: g.pid }));
console.log("sweeper: started"); setInterval(() => {}, 1000);\n`);
file2("stubborn.mjs", `import { writeFileSync } from "node:fs";
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => console.log("stubborn: ignoring " + sig));
writeFileSync(${JSON.stringify(mark("stubborn.pid"))}, String(process.pid));
console.log("stubborn: started"); setInterval(() => {}, 1000);\n`);
file2("escapee.mjs", `import { spawn } from "node:child_process"; import { writeFileSync } from "node:fs";
const g = spawn(process.execPath, ["-e", "setTimeout(() => {}, 15000)"], { detached: true, stdio: "inherit" });
g.unref();
writeFileSync(${JSON.stringify(mark("escapee.pid"))}, String(g.pid));
console.log("✓ escapee: 1 assertions");\n`);
file2("split.mjs", `const bytes = Buffer.from("a".repeat(65534) + "\\n✓ split: 5 assertions\\n✓ split-two: 7 assertions\\n", "utf8");
process.stdout.write(bytes.subarray(0, 65536));
setTimeout(() => { process.stdout.write(bytes.subarray(65536)); process.exitCode = 1; }, 300);\n`);
file2("lingerer.mjs", `import { spawn } from "node:child_process"; import { writeFileSync } from "node:fs";
const g = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { stdio: "inherit" });
writeFileSync(${JSON.stringify(mark("lingerer.pid"))}, String(g.pid));
console.log("✓ lingerer: 1 assertions");
process.exit(0);\n`);
file2("quitter.mjs", `import { spawn } from "node:child_process"; import { writeFileSync } from "node:fs";
const g = spawn(process.execPath, ["-e", "process.on('SIGTERM', () => {}); process.stdout.write('ready'); setTimeout(() => {}, 30000)"], { stdio: ["ignore", "pipe", "ignore"] });
g.stdout.once("data", () => {
  g.stdout.destroy();
  writeFileSync(${JSON.stringify(mark("quitter.pid"))}, String(g.pid));
  console.log("quitter: started");
});
process.on("SIGTERM", () => process.exit(143));
setInterval(() => {}, 1000);\n`);
file2("loud.mjs", `process.stdout.write("x".repeat(3 * 1024 * 1024)); process.exitCode = 1;\n`);
file2("wide.sh", `line=$(printf '%01000d' 0); i=0; while [ $i -lt 40 ]; do echo "$i $line"; i=$((i+1)); done; exit 1\n`);
const WIDE = 80;
const wideNames = Array.from({ length: WIDE }, (_, i) => `wide-${i + 1}`);
writeFileSync(path.join(fx2, "package.json"), JSON.stringify({
  name: "fixture2", private: true, type: "module",
  scripts: {
    test: "node run.mjs",
    "test:pass": "node pass.mjs",
    "test:zafter": "node after.mjs",
    "test:sweeper": "node sweeper.mjs",
    "test:stubborn": "node stubborn.mjs",
    "test:escapee": "node escapee.mjs",
    "test:loud": "node loud.mjs",
    "test:split": "node split.mjs",
    "test:lingerer": "node lingerer.mjs",
    "test:quitter": "node quitter.mjs",
    ...Object.fromEntries(wideNames.map((n) => [`test:${n}`, "sh wide.sh"])),
  },
}, null, 2));
writeSuites(fx2, ((x) => x.suites)({
  version: 1,
  suites: [
    { name: "escapee", class: "N", medianS: 0.1, timeoutS: 2 },
    ...["pass", "sweeper", "stubborn", "zafter", "loud", "split"].map((name) => ({ name, class: "N", medianS: 0.1 })),
    { name: "lingerer", class: "N", medianS: 0.1, timeoutS: 10 },
    { name: "quitter", class: "N", medianS: 0.1, timeoutS: 1 },
    ...wideNames.map((name) => ({ name, class: "N", medianS: 0.1 })),
  ],
}));

const waitFor = async (cond, ms, what) => {
  const until = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
};
const signalled = async (args, { ready, signals, summary }) => {
  const child = spawn(process.execPath, [RUN, "--dir", fx2, ...args], {
    cwd: scratch,
    env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (c) => { stdout += c; });
  child.stderr.on("data", (c) => { stderr += c; });
  const closed = new Promise((resolve) => child.on("close", (code, sig) => resolve({ code, sig })));
  await waitFor(() => existsSync(ready), 20000, ready);
  await new Promise((r) => setTimeout(r, 200));
  const t0 = Date.now();
  for (const [signal, atMs] of signals) {
    const wait = t0 + atMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    child.kill(signal);
  }
  let guard;
  const end = await Promise.race([closed, new Promise((r) => { guard = setTimeout(() => r({ code: "hung" }), 20000); })]);
  clearTimeout(guard);
  if (end.code === "hung") child.kill("SIGKILL");
  return { ...end, stdout, stderr, ms: Date.now() - t0 };
};

{
  const summary = path.join(scratch, "summary-sigterm.md");
  writeFileSync(summary, "previous\n");
  const r = await signalled(["--only", "pass,sweeper,zafter"], { ready: mark("sweeper.pids"), signals: [["SIGTERM", 0]], summary });
  eq(r.code, 143, `SIGTERM to the runner exits 143 (got ${r.code}; ${r.stderr.slice(-300)})`);
  const pids = JSON.parse(readFileSync(mark("sweeper.pids"), "utf8"));
  ok(existsSync(mark("sweeper.swept")), "the running suite got the SIGTERM itself and its own cleanup ran (not an immediate SIGKILL)");
  eq(readFileSync(mark("sweeper.swept"), "utf8"), "SIGTERM", "the runner passed on the signal it received");
  ok(await goneSoon(pids.self), "the interrupted suite is gone");
  ok(await goneSoon(pids.escapee), "and so is the detached process it swept on SIGTERM, which a SIGKILL of the group would have leaked");
  ok(!existsSync(mark("after.ran")), "no suite starts after an interrupt");
  const md = readFileSync(summary, "utf8");
  ok(md.startsWith("previous\n"), "the partial summary is appended");
  const rows = tableRows(md);
  eq(rows.length, 3, "an interrupted run still writes one row per selected suite");
  ok(/`pass` \| ✅ passed/.test(rows[0]), `the suites that finished keep their result: ${rows[0]}`);
  ok(/`sweeper` \| ❌ failed \(interrupted by SIGTERM\)/.test(rows[1]), `the interrupted suite is a failure, interrupted: ${rows[1]}`);
  ok(/`zafter` \| ⏭️ not run/.test(rows[2]), `the suites after it are not run: ${rows[2]}`);
  ok(md.includes("(run interrupted by SIGTERM)") && md.includes("sweeper: SIGTERM received, sweeping"), "the heading says the run was interrupted, and the suite's tail is kept");
  ok(r.stdout.includes("3 suites: 1 passed, 1 failed, 0 timed out, 1 not run"), "the table is printed to stdout too");
}

{
  const summary = path.join(scratch, "summary-sigint.md");
  const r = await signalled(["--only", "stubborn,zafter", "--timeout-scale", "100"], { ready: mark("stubborn.pid"), signals: [["SIGINT", 0]], summary });
  eq(r.code, 130, `SIGINT to the runner exits 130 (got ${r.code})`);
  ok(await goneSoon(Number(readFileSync(mark("stubborn.pid"), "utf8"))), "a suite that ignores the signal is SIGKILLed after the grace");
  ok(r.ms >= KILL_GRACE_MS - 100 && r.ms < KILL_GRACE_MS + 6000, `after the grace, not at once and not at its timeout (${r.ms} ms)`);
  ok(/`stubborn` \| ❌ failed \(interrupted by SIGINT\)/.test(readFileSync(summary, "utf8")), "and is recorded as interrupted");
}

const clearMarks = (...names) => { for (const n of names) rmSync(mark(n), { force: true }); };

{
  clearMarks("sweeper.pids", "sweeper.swept", "after.ran");
  const summary = path.join(scratch, "summary-double.md");
  const r = await signalled(["--only", "sweeper,zafter"], { ready: mark("sweeper.pids"), signals: [["SIGINT", 0], ["SIGINT", 5]], summary });
  eq(r.code, 130, `two SIGINTs 5 ms apart (one Ctrl-C, from the terminal and from npm) exit 130 (got ${r.code}; ${r.stderr.slice(-300)})`);
  const pids = JSON.parse(readFileSync(mark("sweeper.pids"), "utf8"));
  ok(existsSync(mark("sweeper.swept")), "the repeat inside the window did not escalate: the suite's own sweep ran");
  ok(await goneSoon(pids.escapee), "and the detached process it swept is gone");
  ok(await goneSoon(pids.self), "the suite is gone");
  ok(!r.stderr.includes("received again"), "the repeat was not taken as a second, escalating signal");
  ok(/`sweeper` \| ❌ failed \(interrupted by SIGINT\)/.test(readFileSync(summary, "utf8")), "the suite is recorded as interrupted by SIGINT");
}

{
  clearMarks("sweeper.pids", "sweeper.swept", "after.ran");
  const summary = path.join(scratch, "summary-sighup.md");
  const r = await signalled(["--only", "sweeper,zafter"], { ready: mark("sweeper.pids"), signals: [["SIGHUP", 0]], summary });
  eq(r.code, 129, `SIGHUP (the terminal closed) exits 129 (got ${r.code}; ${r.stderr.slice(-300)})`);
  const pids = JSON.parse(readFileSync(mark("sweeper.pids"), "utf8"));
  eq(existsSync(mark("sweeper.swept")) && readFileSync(mark("sweeper.swept"), "utf8"), "SIGHUP", "the SIGHUP was passed to the suite in its own session, and its sweep ran");
  ok(await goneSoon(pids.escapee) && await goneSoon(pids.self), "the suite and its swept escapee are gone");
  ok(!existsSync(mark("after.ran")), "no suite starts after the hang-up");
  ok(/run interrupted by SIGHUP/.test(readFileSync(summary, "utf8")), "the summary is still written");
}

{
  clearMarks("stubborn.pid", "after.ran");
  const summary = path.join(scratch, "summary-escalate.md");
  const r = await signalled(["--only", "stubborn,zafter", "--timeout-scale", "100"], { ready: mark("stubborn.pid"), signals: [["SIGINT", 0], ["SIGINT", REPEAT_WINDOW_MS + 300]], summary });
  eq(r.code, 130, `a second SIGINT after the window still exits 130 (got ${r.code})`);
  ok(await goneSoon(Number(readFileSync(mark("stubborn.pid"), "utf8"))), "the suite that ignores signals is gone");
  ok(r.ms >= REPEAT_WINDOW_MS + 200 && r.ms < KILL_GRACE_MS - 300, `a second signal after the window SIGKILLs at once, before the grace runs out (${r.ms} ms)`);
  ok(r.stderr.includes("received again"), "and says so");
}

{
  const summary = path.join(scratch, "summary-split.md");
  const r = run(["--only", "split"], { dir: fx2, summary });
  eq(r.status, 1, "the split fixture fails, so its tail is reported");
  const md = readFileSync(summary, "utf8");
  ok(/`split` \| ❌ failed \(exit 1\) \| [\d.]+ \| 12 \|/.test(tableRows(md)[0]), `a ✓ split across the 64 KiB pipe chunk is still counted: ${tableRows(md)[0]}`);
  ok(r.stdout.includes("✓ split: 5 assertions") && !r.stdout.includes("\uFFFD"), "the echoed log holds the ✓, not U+FFFD");
  ok(md.includes("✓ split: 5 assertions") && !md.includes("\uFFFD"), "and so does the failure's tail");
}

{
  clearMarks("lingerer.pid");
  const summary = path.join(scratch, "summary-lingerer.md");
  const r = run(["--only", "lingerer,pass"], { dir: fx2, summary });
  const pid = Number(readFileSync(mark("lingerer.pid"), "utf8"));
  const left = !(await goneSoon(pid));
  try { process.kill(pid, "SIGKILL"); } catch {}
  eq(r.status, 0, `a suite that exits 0 with a child of its own group still holding its output passes (got ${r.status}; ${r.stderr.slice(-300)})`);
  ok(!left, "the child left in the suite's group is killed when the suite exits");
  ok(r.ms < 6000, `and the run does not wait for the suite's 10 s timeout (${r.ms} ms)`);
  const rows = tableRows(readFileSync(summary, "utf8"));
  ok(rows.length === 2 && rows.some((l) => /`lingerer` \| ✅ passed/.test(l)) && rows.some((l) => /`pass` \| ✅ passed/.test(l)), `both are reported as passed: ${rows.join(" / ")}`);
}

{
  clearMarks("quitter.pid");
  const summary = path.join(scratch, "summary-quitter.md");
  const r = run(["--only", "quitter,pass"], { dir: fx2, summary });
  const pid = Number(readFileSync(mark("quitter.pid"), "utf8"));
  const left = !(await goneSoon(pid));
  try { process.kill(pid, "SIGKILL"); } catch {}
  ok(!left, "a child in the suite's group that ignores SIGTERM is SIGKILLed when the timed-out suite closes, though the suite itself left on SIGTERM");
  eq(r.status, 1, "the timeout fails the run");
  ok(tableRows(readFileSync(summary, "utf8")).some((l) => /`quitter` \| ⏱️ timed out at 1 s/.test(l)), "and is reported as a timeout");
}

{
  const r = run(["--only", "pass", "--timeout-scale=100000"], { dir: fx2 });
  eq(r.status, 0, `a scale that would overflow setTimeout does not kill every suite at once (got ${r.status}; ${r.stdout.slice(-300)})`);
  ok(r.stdout.includes("1 suites: 1 passed, 0 failed, 0 timed out") && !r.stdout.includes("timed out at"), "the suite is reported as passed, not timed out");
}

{
  const summary = path.join(scratch, "summary-escapee.md");
  const r = run(["--only", "escapee,pass"], { dir: fx2, summary });
  const escapee = Number(readFileSync(mark("escapee.pid"), "utf8"));
  const stillThere = alive(escapee);
  try { process.kill(escapee, "SIGKILL"); } catch {}
  ok(stillThere, "the fixture really left a detached process holding the suite's output");
  eq(r.status, 1, "a suite whose output is held open past its timeout fails the run");
  ok(r.ms < 2000 + 8000, `it ends at its 2 s timeout, not when the 15 s escapee lets go (${r.ms} ms)`);
  const md = readFileSync(summary, "utf8");
  const rows = tableRows(md);
  ok(/`escapee` \| ⏱️ timed out at 2 s/.test(rows[0]), `it is reported as a timeout: ${rows[0]}`);
  ok(/`pass` \| ✅ passed/.test(rows[1]), "and the next suite still runs");
  ok(md.includes("still held its output open"), "the tail says why");
}

{
  const summary = path.join(scratch, "summary-loud.md");
  const r = run(["--only", "loud"], { dir: fx2, summary });
  eq(r.status, 1, "the loud fixture fails");
  const md = readFileSync(summary, "utf8");
  ok(Buffer.byteLength(md) < 4096, `3 MiB on one unterminated line leaves a small summary (${Buffer.byteLength(md)} bytes)`);
  const fenced = md.split("```text\n")[1].split("\n```")[0];
  eq(fenced, "x".repeat(TAIL_LINE_CHARS) + "…", "the unterminated last line is capped like any other line");
}

{
  const summary = path.join(scratch, "summary-wide.md");
  const r = run(["--only", wideNames.join(",")], { dir: fx2, summary });
  eq(r.status, 1, "every wide fixture fails");
  const md = readFileSync(summary, "utf8");
  const bytes = Buffer.byteLength(md);
  ok(bytes < 768 * 1024, `${WIDE} failures with 40 full-width lines each stay well under GitHub's 1 MiB step-summary limit (${bytes} bytes)`);
  eq(tableRows(md).length, WIDE, "every row is still there");
  eq((md.match(/<details>/g) || []).length, WIDE, "and every failure keeps a tail");
  ok(md.includes("earlier lines left out to keep the summary small") && md.includes("39 0000000000"), "shortened from the head, so each keeps its last line, and says so");
}

{
  const suites = loadManifest();
  const names = (list) => list.map((s) => s.name);
  const sorted = (list) => [...list].sort();
  const fast = suites.filter((s) => groupOf(s) === "fast");
  deep(names(fast), ["contracts", "run"], "the fast job runs the asset and curriculum contracts (the one suite that needs fetch-depth 0 and ASSET_DIFF_BASE) and this contract, neither of which needs Chromium or workerd");
  const sharded = suites.filter((s) => groupOf(s) === "shard");
  const unpinned = sharded.filter((s) => s.shard === undefined);
  deep(names(unpinned), [], `EVERY SUITE OF THE SHARD GROUP PINS ITS SHARD: add "shard": <1 to ${CI_SHARDS}> to the suite's own file in tests/suites/, or run node run.mjs --repin to rebalance them all`);
  ok(fast.every((s) => s.shard === undefined), "a fast suite pins no shard, since it runs in no shard");
  const shards = packShards(suites, CI_SHARDS);
  deep(shards.map((sh) => sorted(names(sh))), Array.from({ length: CI_SHARDS }, (_, i) => sorted(names(sharded.filter((s) => s.shard === i + 1)))),
    `the ${CI_SHARDS} CI shards are exactly the suites' own pins, whatever medians say`);
  const bal = shardBalance(shards);
  ok(bal.within, `A SHARD FAR OUTSIDE THE TOLERANCE FAILS: the heaviest shard (${bal.heaviest.toFixed(1)} s) is within ${SHARD_BALANCE}x of the lightest (${bal.lightest.toFixed(1)} s, ratio ${bal.ratio.toFixed(3)}); loads ${JSON.stringify(bal.loads.map((l) => Math.round(l)))}; rebalance with node run.mjs --repin and commit the changed pins`);
  eq(SHARD_BALANCE, 1.3, "the stated tolerance is a heaviest shard within 1.3 times the lightest, a shard's load being the wall time the runner's own schedule gives it: its lanes, the suites that run alone and the Chromium install");
  for (let n = 1; n <= 8; n++) {
    const a = packShards(suites, n);
    deep(packShards(suites, n), a, `${n} shards: the packing is deterministic`);
    ok(a.every((sh) => sh.length > 0), `${n} shards: no shard is empty`);
    const all = [...names(fast), ...a.flatMap(names)];
    deep(sorted(all), sorted(names(suites)), `${n} shards: the fast job and the shards together run every registered suite exactly once (${all.length} of ${suites.length})`);
    for (const sh of a) deep(names(sh), names(suites.filter((s) => sh.includes(s))), `${n} shards: a shard runs its suites in manifest order`);
    deep(a.map((sh, i) => names(chooseSuites(suites, { shard: { index: i + 1, count: n } }))), a.map(names), `${n} shards: --shard i/${n} selects exactly the packed shard`);
  }
  deep(names(chooseSuites(suites, { group: "shard" })).length + fast.length, suites.length, "--group shard is everything but the fast job");
  const unfasted = suites.map((s) => (s.name === "contracts" ? { ...s, group: undefined } : s));
  deep(packShards(unfasted, CI_SHARDS).map(names).map((sh) => sh.filter((n) => n !== "contracts")), shards.map(names),
    "pins are read per suite, so moving contracts into or out of the fast job changes no other suite's shard");
  ok(shards.every(needsBrowser), `every one of the ${CI_SHARDS} shards holds a browser or workerd suite, so each installs Chromium`);
  ok(!fast.some((s) => s.class !== "N"), "the fast job holds no browser or workerd suite and installs no Chromium");
  ok(needsBrowser([{ class: "N", files: [["approval", "frames.mjs"].join("-")] }]), "a Node-class suite that launches Chromium through the launcher still makes its shard install it");
  ok(!needsBrowser([{ class: "N", files: [["flows", "time.mjs"].join("-")] }]), "a Node suite that never reaches the launcher does not");
  {
    const n = (name, medianS) => ({ name, medianS, class: "N", files: [["flows", "time.mjs"].join("-")] }), c = (name, medianS) => ({ name, medianS, class: "C", files: [] }), seat = (bins) => seatBrowsers(bins).map((b) => b.map((s) => s.name).join());
    deep(seat([[n("a", 9)], [c("b", 5), c("d", 2), n("e", 1)], [c("f", 1)]]), ["a,d", "b,e", "f"], "a shard with no browser suite is given the shortest one of a shard that has two");
    deep(seat([[n("a", 9)], [c("b", 5)]]), ["a", "b"], "and none is taken from a shard that has one alone");
  }
  ok(fast.every((s) => s.class === "N"), "every fast suite is a Node suite");

  const wf = readFileSync(path.join(HERE, "..", ".github", "workflows", "regression.yml"), "utf8");
  const shardJob = (/\n {2}shard:\n((?: {4}.*\n|\s*\n)+)/.exec(wf) || [])[1] || "";
  const cap = Number((/^ {4}timeout-minutes: (\d+)$/m.exec(shardJob) || [])[1]);
  const hangS = (sh) => {
    const sum = sh.reduce((t, s) => t + (s.medianS || 0), 0);
    return Math.max(...sh.map((s) => sum - (s.medianS || 0) + timeoutFor(s)));
  };
  shards.forEach((sh, i) => {
    const worst = hangS(sh);
    ok(cap * 60 >= worst + 300, `shard ${i + 1}/${CI_SHARDS}: the job's cap (${cap} min) holds the worst hang (${Math.round(worst)} s: one suite run to its own timeout and every other suite in the shard at its median) and five minutes of setup, so a hung suite is killed by run.mjs and reported in the summary before the job is cancelled`);
  });
  ok(hangS([{ medianS: 390, timeoutS: 780 }, { medianS: 110 }]) === 890 && hangS([{ medianS: 110, timeoutS: 900 }, { medianS: 390 }]) === 1290,
    "worked by hand: the worst hang is the shard's medians with one suite's median replaced by its timeout, maximised over the suites (a 500 s shard holding a 110 s suite whose timeout is 900 s hangs for 1,290 s, which the slowest timeout plus setup alone would have read as 900)");
  deep([...shardJob.matchAll(/node run\.mjs --shard \$\{\{ matrix\.shard \}\}\/(\d+)/g)].map((m) => Number(m[1])), [CI_SHARDS, CI_SHARDS],
    `the workflow's needs-browser step and its run step both split the chain into the ${CI_SHARDS} shards this table holds`);
  const engineSuite = (/readFileSync\("suites\/([a-z0-9-]+)\.json", "utf8"\)\)\.shard/.exec(shardJob) || [])[1];
  const engineEntry = suites.find((s) => s.name === engineSuite);
  ok(engineEntry && engineEntry.setupS >= 30, `the suite whose shard installs WebKit and Firefox (${engineSuite}) states that setup in its own file (setupS ${engineEntry && engineEntry.setupS}), so the packing does not fill that shard as if it were free`);
  ok(suites.filter((s) => s.setupS !== undefined).length === 1, "and no other suite claims a setup of its own");
  deep([...shardJob.matchAll(/node run\.mjs --shard [^\n]* --jobs (\d+)/g)].map((m) => Number(m[1])), [CI_JOBS],
    `the workflow runs a shard in the ${CI_JOBS} lanes the packing and the balance line are worked for`);
}

{
  eq(CHROMIUM_SETUP_S, 24, "a shard that holds its first browser or workerd suite is charged the measured 24 s of Chromium install");
  const w = (name, cls, medianS, group) => ({ name, class: cls, medianS, ...(group ? { group } : {}) });
  const tiny = [w("f", "N", 0.1, "fast"), w("c", "N", 30), w("b", "C", 10), w("d", "W", 2), w("a", "N", 5), w("u", "N", null)];
  deep(packShards(tiny, 2).map((sh) => sh.map((s) => s.name)), [["c", "a", "u"], ["b", "d"]],
    "worked by hand at two lanes: longest first into the shard it leaves shortest (b to the empty shard at 34 rather than beside c at 54, a into c's idle lane at 30 rather than beside b at 34, d, which runs alone, after b at 36 rather than after c at 56, u into the idle lane beside c at 30), the fast suite in no shard and weighed in none, the unmeasured suite at weight 0");
  deep(packShards(tiny, 1).map((sh) => sh.map((s) => s.name)), [["c", "b", "d", "a", "u"]], "one shard is the whole shard group in manifest order");
  const parsed = parseArgs(["--shard", "2/6", "--needs-browser"]);
  deep([parsed.shard, parsed.needsBrowser], [{ index: 2, count: 6 }, true], "--shard i/n and --needs-browser are parsed");
  eq(parseArgs(["--group=fast"]).group, "fast", "--group is parsed");
  for (const bad of ["0/6", "7/6", "1/0", "x/6", "1/6/2", "-1/6", "1.5/6", `1/${MAX_SHARDS + 1}`, "01/6"]) {
    throwsLike(() => parseArgs(["--shard", bad]), UsageError, `--shard ${bad} is refused`);
  }
  throwsLike(() => parseArgs(["--group", "slow"]), UsageError, "an unknown group is refused");
  throwsLike(() => parseArgs(["--only", "a", "--shard", "1/2"]), UsageError, "--only with --shard is refused");
  throwsLike(() => parseArgs(["--group", "fast", "--shard", "1/2"]), UsageError, "--shard with --group fast is refused");
  throwsLike(() => chooseSuites(tiny, { shard: { index: 8, count: 8 } }), /holds no suite/, "an empty shard is refused, never a green run of nothing");
  throwsLike(() => chooseSuites([w("a", "N", 1)], { group: "fast" }), /group fast holds no suite/, "and so is an empty group");
}

{
  const w = (name, cls, medianS, extra = {}) => ({ name, class: cls, medianS, ...extra });
  const bal = (loads) => shardBalance(loads.map((l) => [{ name: "x", class: "N", medianS: l }]));
  ok(bal([100, 100, 100, 100, 100, 100]).within && bal([100, 130, 100, 100, 100, 100]).within, "equal shards and a heaviest exactly 1.3 times the lightest are inside the tolerance");
  ok(!bal([100, 131, 100, 100, 100, 100]).within && !bal([415, 415, 415, 415, 415, 900]).within, "a heaviest past 1.3 times the lightest is outside it");
  ok(!bal([0, 100]).within, "an empty shard beside a loaded one is outside it");
  eq(shardWall([w("a", "N", 5), w("b", "C", 10)]), 34, "a shard's load is the longer of its two lanes plus the Chromium install when it holds a browser suite (10 beside 5, and 24)");
  eq(shardWall([w("a", "N", 5), w("b", "N", 10)]), 10, "and the longer lane alone when it holds none");
  eq(shardWall([w("a", "N", 30), w("b", "N", 20), w("c", "N", 15)]), 35, "suites go, in manifest order, to the lane that frees first: 30 in one lane, 20 then 15 in the other");
  eq(shardWall([w("a", "N", 30), w("b", "N", 20), w("c", "N", 15)], 1), 65, "one lane is the sum");
  eq(shardWall([w("a", "N", 30), w("b", "N", 20), w("c", "N", 15)], 3), 30, "three lanes are the longest suite");
  eq(shardWall([w("a", "N", 30), w("b", "W", 12), w("c", "N", 8, { timing: true }), w("d", "N", 9)]), 74, "a workerd suite and a timing suite run alone after the lanes and add their whole length: 30 beside 9, then 12, then 8, and 24 for the install");
  eq(shardWall([w("a", "N", 100), w("b", "N", 1), w("c", "N", 1), w("d", "N", 100)]), 102, "the schedule is the runner's, not the best one: 100 | 1 + 1 + 100, where a planner would have reached 101");
  eq(shardWall([]), 0, "an empty shard waits for nothing");
  eq(shardWall([w("a", "C", 30, { setupS: 43 }), w("b", "N", 20)]), 97, "a suite's own setup is paid by its shard before anything runs: 30 beside 20, 24 for Chromium and 43 for what the suite alone needs installed");
  eq(shardWall([w("a", "N", 30, { setupS: -5 }), w("b", "N", 20, { setupS: "9" })]), 30, "and a setup that is not a positive number counts for nothing");
  eq(CI_JOBS, 2, "the lanes a CI shard runs");

  const six = [w("a", "N", 50, { shard: 6 }), w("b", "N", 40, { shard: 1 }), w("c", "N", 30), w("d", "N", 20, { shard: 99 }), w("e", "N", 10, { group: "fast", shard: 3 })];
  const at6 = packShards(six, CI_SHARDS).map((sh) => sh.map((s) => s.name));
  eq(at6[5][0], "a", "a pin puts a suite in that shard");
  eq(at6[0][0], "b", "and another suite's pin puts it in its own");
  ok(at6.flat().includes("c") && at6.flat().includes("d"), "a suite with no pin or an out-of-range pin is still placed, in the lightest shard, never dropped");
  ok(!at6.flat().includes("e"), "a fast suite is in no shard whatever it pins");
  const at4 = packShards(six, 4).map((sh) => sh.map((s) => s.name));
  deep(at4.flat().sort(), ["a", "b", "c", "d"], "a shard count other than the CI count packs by weight and reads no pin");
  ok(at4.every((sh) => sh.length === 1), "four suites in four shards");

  const fx4 = path.join(scratch, "fx4");
  mkdirSync(fx4);
  const fx4Names = ["p", "q", "r", "s", "t", "u", "v"];
  writeFileSync(path.join(fx4, "package.json"), JSON.stringify({ name: "fixture4", private: true, type: "module", scripts: { test: "node run.mjs" } }));
  const lopsided = fx4Names.map((n, i) => ({ name: n, class: "N", medianS: [300, 200, 200, 100, 100, 100, 100][i], command: "true", shard: 1 }));
  writeSuites(fx4, lopsided);
  const fx4Pkgless = () => loadManifest(fx4);
  ok(!shardBalance(packShards(fx4Pkgless(), CI_SHARDS)).within, "a table that pins every suite to one shard is far outside the tolerance");
  const before = readdirSync(path.join(fx4, SUITES_DIR)).map((f) => readFileSync(path.join(fx4, SUITES_DIR, f), "utf8"));
  const rp = run(["--repin", "--only", "p"], { dir: fx4 });
  ok(rp.status === 2 && /--repin rewrites the pins and takes no other selection/.test(rp.stderr), "--repin takes no selection");
  const rp2 = run(["--repin"], { dir: fx4 });
  eq(rp2.status, 0, `--repin succeeds (${rp2.stderr.slice(-200)})`);
  ok(rp2.stdout.startsWith("repinned 6 suites"), "and names what it changed");
  const after = loadManifest(fx4);
  const rebalanced = shardBalance(packShards(after, CI_SHARDS));
  ok(rebalanced.heaviest <= 300 && after.every((s) => Number.isInteger(s.shard) && s.shard >= 1 && s.shard <= CI_SHARDS), `the pins are rewritten to the packing (heaviest ${rebalanced.heaviest} s)`);
  ok(readdirSync(path.join(fx4, SUITES_DIR)).every((f, i) => readFileSync(path.join(fx4, SUITES_DIR, f), "utf8").endsWith("}\n")) && readFileSync(path.join(fx4, SUITES_DIR, "q.json"), "utf8") !== before[1], "each file is still one line, rewritten in place");
  const rp3 = run(["--repin"], { dir: fx4 });
  ok(rp3.status === 0 && rp3.stdout.includes("already equals"), "repinning twice changes nothing the second time");
  writeSuites(fx4, [...lopsided.slice(0, 2), { ...lopsided[2], group: "fast" }]);
  run(["--repin"], { dir: fx4 });
  ok(readFileSync(path.join(fx4, SUITES_DIR, "r.json"), "utf8").indexOf("shard") === -1, "repinning strips the pin from a suite that moved to the fast job");
}

{
  const git = (cwd, ...args) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], {
    cwd, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
  });
  const commit = (cwd, msg) => { git(cwd, "add", "-A"); return git(cwd, "commit", "-q", "-m", msg); };
  const repo = path.join(scratch, "merge-repo");
  mkdirSync(path.join(repo, SUITES_DIR), { recursive: true });
  eq(git(repo, "init", "-q", "-b", "main").status, 0, "a scratch repository for the merge experiments");
  for (const f of readdirSync(path.join(HERE, SUITES_DIR))) writeFileSync(path.join(repo, SUITES_DIR, f), readFileSync(path.join(HERE, SUITES_DIR, f)));
  writeFileSync(path.join(repo, "package.json"), readFileSync(path.join(HERE, "package.json")));
  commit(repo, "base");
  const branchWith = (name, files) => {
    git(repo, "checkout", "-q", "-b", name, "main");
    for (const s of files) writeFileSync(path.join(repo, SUITES_DIR, `${s.name}.json`), formatSuite(s));
    commit(repo, name);
  };
  const newSuite = (name, shard) => ({ name, class: "N", medianS: 2, shard, command: "node pass.mjs" });
  branchWith("lane-a", [newSuite("zz-lane-a", 1)]);
  branchWith("lane-b", [newSuite("zz-lane-b", 2)]);
  branchWith("lane-c", [newSuite("aa-lane-c", 3)]);
  git(repo, "checkout", "-q", "lane-a");
  const m1 = git(repo, "merge", "-q", "--no-edit", "lane-b");
  eq(m1.status, 0, `TWO BRANCHES THAT EACH ADD A SUITE MERGE WITHOUT A TEXTUAL CONFLICT (${m1.stdout.slice(-200)}${m1.stderr.slice(-200)})`);
  const m2 = git(repo, "merge", "-q", "--no-edit", "lane-c");
  eq(m2.status, 0, "and so do three");
  const merged = loadManifest(repo);
  deep(["zz-lane-a", "zz-lane-b", "aa-lane-c"].filter((n) => merged.some((s) => s.name === n)), ["zz-lane-a", "zz-lane-b", "aa-lane-c"], "the merged tree registers every lane's suite");
  const mShards = packShards(merged, CI_SHARDS);
  ok(merged.filter((s) => groupOf(s) === "shard").every((s) => s.shard !== undefined), "and every suite of it is pinned");
  ok(shardBalance(mShards).within, `and stays inside the balance tolerance (ratio ${shardBalance(mShards).ratio.toFixed(3)})`);
  deep(mShards.map((sh) => sh.filter((s) => s.name.endsWith("lane-a") || s.name.endsWith("lane-b") || s.name.endsWith("lane-c")).map((s) => s.name)),
    [["zz-lane-a"], ["zz-lane-b"], ["aa-lane-c"], ...Array.from({ length: CI_SHARDS - 3 }, () => [])], "each lane's suite runs in the shard its own file pinned");
  const mfile = readdirSync(path.join(repo, SUITES_DIR));
  ok(["zz-lane-a.json", "zz-lane-b.json", "aa-lane-c.json"].every((f) => mfile.includes(f)), "as three files");

  const legacy = path.join(scratch, "legacy-repo");
  mkdirSync(legacy);
  git(legacy, "init", "-q", "-b", "main");
  const arr = (extra) => `{\n  "version": 1,\n  "suites": [\n    {"name": "a", "class": "N", "medianS": 1}${extra.map((e) => `,\n    ${e}`).join("")}\n  ]\n}\n`;
  writeFileSync(path.join(legacy, "suites.json"), arr([]));
  commit(legacy, "base");
  for (const [b, n] of [["x", "lane-x"], ["y", "lane-y"]]) {
    git(legacy, "checkout", "-q", "-b", b, "main");
    writeFileSync(path.join(legacy, "suites.json"), arr([`{"name": "${n}", "class": "N", "medianS": 1}`]));
    commit(legacy, b);
  }
  git(legacy, "checkout", "-q", "x");
  ok(git(legacy, "merge", "-q", "--no-edit", "y").status !== 0, "the experiment can fail: the same two additions to one suites.json array conflict, as they did before the registry was a directory");
}

const fx3 = path.join(scratch, "fx3");
mkdirSync(fx3);
writeFileSync(path.join(fx3, "s.mjs"), `import { writeFileSync } from "node:fs";
const n = process.argv[2];
writeFileSync(${JSON.stringify(marks)} + "/ran-" + n, "1");
console.log("✓ " + n + ": 1 assertions");
if (n === "d") process.exitCode = 1;\n`);
const fx3Names = ["f", "c", "b", "d", "a", "u"];
writeFileSync(path.join(fx3, "package.json"), JSON.stringify({
  name: "fixture3", private: true, type: "module",
  scripts: { test: "node run.mjs", ...Object.fromEntries(fx3Names.map((n) => [`test:${n}`, `node s.mjs ${n}`])) },
}, null, 2));
const fx3Suites = [
  { name: "f", class: "N", group: "fast", medianS: 0.1 },
  { name: "c", class: "N", medianS: 30 },
  { name: "b", class: "C", medianS: 10 },
  { name: "d", class: "W", medianS: 2 },
  { name: "a", class: "N", medianS: 5 },
  { name: "u", class: "N", medianS: null },
];
writeSuites(fx3, fx3Suites);
const ran = () => fx3Names.filter((n) => existsSync(mark(`ran-${n}`)));
const clearRan = () => { for (const n of fx3Names) rmSync(mark(`ran-${n}`), { force: true }); };

{
  clearRan();
  const nb = [run(["--shard", "1/2", "--needs-browser"], { dir: fx3 }), run(["--shard", "2/2", "--needs-browser"], { dir: fx3 }), run(["--group", "fast", "--needs-browser"], { dir: fx3 })];
  deep(nb.map((r) => [r.status, r.stdout]), [[0, "false\n"], [0, "true\n"], [0, "false\n"]], "--needs-browser prints true or false for the selection alone, exits 0, for the workflow to write to $GITHUB_OUTPUT");
  deep(ran(), [], "and runs nothing");
  const summary = path.join(scratch, "summary-shard.md");
  const one = run(["--shard", "1/2"], { dir: fx3, summary });
  eq(one.status, 0, `shard 1/2 passes (${one.stderr.slice(-300)})`);
  deep(ran(), ["c", "a", "u"], "shard 1/2 ran its three suites and no other");
  ok(readFileSync(summary, "utf8").startsWith("### Regression suites, shard 1/2: all 3 passed"), "its step summary names the shard");
  clearRan();
  const two = run(["--shard", "2/2"], { dir: fx3, summary });
  eq(two.status, 1, "shard 2/2 holds the failing suite and exits 1");
  deep(ran(), ["b", "d"], "shard 2/2 ran its two suites");
  ok(readFileSync(summary, "utf8").includes("### Regression suites, shard 2/2: 1 of 2 failed"), "and its summary is appended after shard 1's, named");
  clearRan();
  const fast = run(["--group", "fast"], { dir: fx3, summary });
  eq(fast.status, 0, "the fast group passes");
  deep(ran(), ["f"], "the fast group ran the fast suite alone");
  ok(readFileSync(summary, "utf8").includes("### Regression suites, fast: all 1 passed"), "under its own heading");
  clearRan();
  const whole = run([], { dir: fx3 });
  eq(whole.status, 1, "a run with no shard or group is the whole chain, as npm test runs it locally");
  deep(ran(), fx3Names.slice().sort((x, y) => fx3Names.indexOf(x) - fx3Names.indexOf(y)), "every suite, the fast one included");
  for (const [args, re] of [[["--shard", "8/8"], /holds no suite/], [["--shard", "0/2"], /--shard needs i\/n/], [["--group", "slow"], /fast or shard/], [["--only", "c", "--shard", "1/2"], /takes no --shard/]]) {
    clearRan();
    const r = run(args, { dir: fx3 });
    eq(r.status, 2, `${args.join(" ")} exits 2`);
    ok(re.test(r.stderr) && !ran().length, `${args.join(" ")} names the problem and runs nothing`);
  }
  writeSuites(fx3, [...fx3Suites.slice(0, -1), { ...fx3Suites.at(-1), group: "slow" }]);
  const g = run(["--shard", "1/2"], { dir: fx3 });
  ok(g.status === 2 && g.stderr.includes("u has group \"slow\", not fast or shard"), "a suite in an unknown group is refused before anything runs");
}

{
  const suites = loadManifest();
  const live = readQuarantine(HERE);
  deep(live.problems, [], "tests/quarantine.json is a version 1 file with an entries list");
  deep(checkQuarantine(live.entries, { suites }), [], `the committed quarantine has no malformed, unregistered or expired entry (${live.entries.length} entries, checked against today's UTC date)`);
  const timing = suites.filter((s) => s.timing === true);
  ok(timing.length === 16 && timing.every((s) => s.class === "N"), "the sixteen timing suites are all Node suites");
  ok(timing.every((s) => retryAllowed(s, { CI: "true" })) && !timing.some((s) => retryAllowed(s, {})) && !timing.some((s) => retryAllowed(s, { CI: "false" })), "a timing suite is retryable in CI and only there");
  ok(!suites.filter((s) => s.timing !== true).some((s) => retryAllowed(s, { CI: "true" })), "and no other suite is retryable anywhere");
  ok(!retryAllowed({ name: "x", timing: true, class: "C" }, { CI: "true" }) && !retryAllowed({ name: "x", timing: true, class: "W" }, { CI: "true" }), "a Chromium or workerd suite is never retried, even if it were tagged");

  const base = { suite: "flows-rt", assertion: "rt cpu per poll under 6 ms", firstSeen: "2025-03-10", expires: "2025-03-17", issue: "https://github.com/anilkaya/anilkaya.org/issues/1" };
  const check = (entries, today = "2025-03-12") => checkQuarantine(entries, { suites, today });
  deep(check([base]), [], "quarantine: an entry inside its seven days passes");
  deep(check([{ ...base, expires: "2025-03-12" }]), [], "quarantine: on its last day it still passes");
  const has = (problems, re, msg) => ok(problems.some((p) => re.test(p)), `${msg}: ${JSON.stringify(problems.slice(0, 2))}`);
  has(check([base], "2025-03-18"), /expired on 2025-03-17: fix the flake in flows-rt/, "MUTATION: an entry whose expires is yesterday fails");
  has(check([{ ...base, expires: "2025-03-18" }]), /more than 7 days after 2025-03-10/, "MUTATION: an expiry eight days out fails");
  has(check([{ ...base, expires: "2025-03-09" }]), /before it was first seen/, "MUTATION: an expiry before the first sighting fails");
  has(check([{ ...base, suite: "flows-nope" }]), /not registered/, "MUTATION: an unregistered suite fails");
  has(check([{ ...base, suite: "flows-weight" }]), /not tagged timing/, "MUTATION: a suite that is not tagged timing fails, since it is never retried");
  has(check([{ ...base, issue: "" }]), /names no issue/, "MUTATION: an entry with no issue fails");
  has(check([{ ...base, assertion: " " }]), /names no assertion/, "MUTATION: an entry with no assertion fails");
  has(check([{ ...base, firstSeen: "2025-02-30" }]), /firstSeen "2025-02-30", not a UTC date/, "MUTATION: an impossible date fails");
  has(check([{ ...base, expires: 20261017 }]), /expires 20261017, not a UTC date/, "MUTATION: a non-string date fails");
  has(check([{ suite: "flows-rt" }]), /has keys/, "MUTATION: a missing field fails");
  has(check([{ ...base, extra: 1 }]), /has keys/, "MUTATION: an extra field fails");
  has(check([base, base]), /repeats flows-rt/, "MUTATION: a duplicate entry fails");
  has(check(["x"]), /is not an object/, "MUTATION: a non-object entry fails");
  eq(MAX_QUARANTINE_DAYS, 7, "the window is seven days");
  eq(dayMs("2025-03-17") - dayMs("2025-03-10"), 7 * 86400000, "and the date arithmetic is whole UTC days");
  eq(recordedFor([base], "flows-rt", "2025-03-12").expires, "2025-03-17", "a live entry answers a FLAKY outcome of its suite");
  eq(recordedFor([base], "flows-rt", "2025-03-18"), null, "an expired one does not");
  eq(recordedFor([base], "flows-live", "2025-03-12"), null, "and an entry for another suite does not");

  const q = path.join(scratch, "fxq");
  mkdirSync(q);
  const put = (name, body) => writeFileSync(path.join(q, name), body);
  put("count.mjs", `import { appendFileSync } from "node:fs";
const [name, fails] = process.argv.slice(2);
const f = ${JSON.stringify(path.join(marks, "count-"))} + name;
appendFileSync(f, "x");
const n = (await import("node:fs")).readFileSync(f, "utf8").length;
if (n <= Number(fails)) { console.error("count " + name + ": failed attempt " + n); process.exit(1); }
console.log("✓ count-" + name + ": 4 assertions");\n`);
  put("slow.mjs", `import { appendFileSync } from "node:fs";
appendFileSync(${JSON.stringify(path.join(marks, "count-"))} + "slow", "x");
setInterval(() => {}, 1000);\n`);
  const names = { once: 1, twice: 99, plain: 1, flaky2: 1 };
  put("package.json", JSON.stringify({
    name: "fixture", private: true, type: "module",
    scripts: {
      "test:once": "node count.mjs once 1", "test:twice": "node count.mjs twice 99", "test:plain": "node count.mjs plain 1",
      "test:slow": "node slow.mjs", "test:steady": "node count.mjs steady 0",
    },
  }));
  const suitesOf = (over = {}) => ({
    version: 2,
    suites: [
      { name: "once", class: "N", timing: true, medianS: 0.1 },
      { name: "twice", class: "N", timing: true, medianS: 0.1 },
      { name: "plain", class: "N", timing: false, medianS: 0.1 },
      { name: "slow", class: "N", timing: true, medianS: 0.1, timeoutS: 1 },
      { name: "steady", class: "N", timing: true, medianS: 0.1 },
    ].map((x) => ({ ...x, ...(over[x.name] || {}) })),
  });
  writeSuites(q, suitesOf().suites);
  const countOf = (name) => (existsSync(path.join(marks, "count-" + name)) ? readFileSync(path.join(marks, "count-" + name), "utf8").length : 0);
  const reset = () => { for (const n of [...Object.keys(names), "slow", "steady"]) rmSync(path.join(marks, "count-" + n), { force: true }); };

  reset();
  const summary = path.join(scratch, "summary-flaky.md");
  writeFileSync(summary, "");
  const ci = run(["--only", "once,steady"], { dir: q, summary, env: { CI: "true", GITHUB_ACTIONS: "true" } });
  eq(ci.status, 0, `a timing suite that fails once and passes on retry is green in CI (${ci.stderr.slice(-300)})`);
  deep([countOf("once"), countOf("steady")], [2, 1], "it ran twice, and a suite that passed ran once");
  ok(/once\s+passed on retry \(FLAKY\)/.test(ci.stdout), "the table says FLAKY in the suite's row");
  ok(/2 suites: 2 passed \(1 FLAKY\), 0 failed/.test(ci.stdout), "and the tally counts it");
  ok(ci.stderr.includes("FLAKY test:once: failed once, passed on retry; NOT RECORDED in tests/quarantine.json"), "an unrecorded flake says so on stderr");
  ok(ci.stdout.includes("::warning title=FLAKY once::"), "and raises an annotation under GitHub Actions");
  const md = readFileSync(summary, "utf8");
  ok(md.startsWith("### Regression suites: all 2 passed, 1 of them FLAKY"), "the step summary heading counts it");
  ok(/\| 1 \| `once` \| ⚠️ passed on retry \(FLAKY\) \|/.test(md), "its row carries the warning mark");
  ok(md.includes("count once: failed attempt 1") && md.includes("NOT RECORDED: add a tests/quarantine.json entry"), "and the first attempt's tail and the missing record are in a details block");

  reset();
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  put("quarantine.json", JSON.stringify({ version: 1, entries: [{ suite: "once", assertion: "the timing gate", firstSeen: today, expires: soon, issue: "#1" }] }));
  const rec = run(["--only", "once"], { dir: q, summary: path.join(scratch, "summary-rec.md"), env: { CI: "true" } });
  eq(rec.status, 0, "a recorded flake is green too");
  ok(rec.stderr.includes(`recorded in tests/quarantine.json until ${soon}`), "and names its entry's expiry");
  rmSync(path.join(q, "quarantine.json"));

  reset();
  const never = run(["--only", "once"], { dir: q, env: { CI: "" } });
  eq(never.status, 1, "outside CI a timing suite is not retried: the first failure is the result");
  eq(countOf("once"), 1, "it ran once");
  reset();
  const falseCi = run(["--only", "once"], { dir: q, env: { CI: "false" } });
  eq(falseCi.status, 1, "CI=false is not CI");

  reset();
  const plain = run(["--only", "plain"], { dir: q, env: { CI: "true" } });
  eq(plain.status, 1, "a suite not tagged timing is red in CI on its first failure");
  eq(countOf("plain"), 1, "and ran once");

  reset();
  const twice = run(["--only", "twice"], { dir: q, summary: path.join(scratch, "summary-twice.md"), env: { CI: "true" } });
  eq(twice.status, 1, "a timing suite that fails the retry too is red");
  eq(countOf("twice"), 2, "after exactly one retry, never more");
  ok(/failed \(exit 1, twice\)/.test(twice.stdout), "and its row says it failed twice");

  reset();
  const hang = run(["--only", "slow"], { dir: q, env: { CI: "true" } });
  eq(hang.status, 1, "a timing suite that times out is red");
  eq(countOf("slow"), 1, "and a timeout is not retried: a hang is not a flake");

  reset();
  const quiet = run(["--only", "once,steady"], { dir: q, env: { CI: "true", GITHUB_ACTIONS: "" } });
  eq(quiet.status, 0, "the annotation is for GitHub Actions only");
  ok(!quiet.stdout.includes("::warning"), "no annotation without it");

  writeSuites(q, suitesOf({ plain: { timing: true, class: "C" } }).suites);
  const refused = run(["--only", "once"], { dir: q, env: { CI: "true" } });
  eq(refused.status, 2, "a manifest that tags a Chromium suite timing is refused before anything runs");
  ok(/plain is tagged timing but is class "C"/.test(refused.stderr), "naming the suite and the rule");
  writeSuites(q, suitesOf().suites);
  put("quarantine.json", "{ not json");
  const broken = run(["--only", "steady"], { dir: q, env: { CI: "true" } });
  ok(broken.status === 2 && /quarantine\.json is not valid JSON/.test(broken.stderr), "a quarantine file that does not parse stops the run instead of being ignored");
  rmSync(path.join(q, "quarantine.json"));
}

{
  const fx5 = path.join(scratch, "fx5");
  mkdirSync(fx5);
  const put5 = (name, body) => writeFileSync(path.join(fx5, name), body);
  const span = (name, ms, extra = "") => put5(`${name}.mjs`, `import { appendFileSync } from "node:fs";
const log = ${JSON.stringify(mark("spans.log"))};
appendFileSync(log, "${name} start " + Date.now() + "\\n");
${extra}
await new Promise((r) => setTimeout(r, ${ms}));
appendFileSync(log, "${name} end " + Date.now() + "\\n");
console.log("✓ ${name}: 1 assertions");
`);
  span("p1", 1400);
  span("p2", 1400);
  span("p3", 1400);
  span("solo", 500);
  span("wk", 500);
  span("chat", 900, `for (let i = 1; i <= 120; i++) { console.log("chat line " + i); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 150)); }`);
  span("slow", 2500);
  put5("bad.mjs", `import { appendFileSync } from "node:fs"; appendFileSync(${JSON.stringify(mark("spans.log"))}, "bad start " + Date.now() + "\\nbad end " + Date.now() + "\\n"); console.error("bad: the deliberate failure"); process.exit(1);\n`);
  put5("package.json", JSON.stringify({ name: "fixture5", private: true, type: "module", scripts: { test: "node run.mjs" } }, null, 2));
  const suite5 = (name, extra = {}) => ({ name, class: "N", medianS: 1, command: `node ${name}.mjs`, ...extra });
  const all5 = [suite5("p1"), suite5("solo", { timing: true }), suite5("p2"), suite5("wk", { class: "W" }), suite5("chat"), suite5("p3", { class: "C" })];
  writeSuites(fx5, all5);
  const spans = () => {
    const out = {};
    for (const line of readFileSync(mark("spans.log"), "utf8").split("\n").filter(Boolean)) {
      const [name, edge, at] = line.split(" ");
      (out[name] ||= {})[edge] = Number(at);
    }
    return out;
  };
  const overlap = (a, b) => a.start < b.end && b.start < a.end;
  const reset = () => rmSync(mark("spans.log"), { force: true });

  reset();
  const serial = run([], { dir: fx5 });
  eq(serial.status, 0, `the fixture passes one suite at a time (${serial.stderr.slice(-200)})`);
  const s1 = spans();
  ok(!overlap(s1.p1, s1.p2) && !overlap(s1.p2, s1.p3) && !overlap(s1.p1, s1.chat), "WITHOUT --jobs no two suites overlap");

  reset();
  const summary = path.join(scratch, "summary-jobs.md");
  const side = run(["--jobs", "4"], { dir: fx5, summary });
  eq(side.status, 0, `--jobs 4 passes (${side.stderr.slice(-300)})`);
  const s3 = spans();
  ok(overlap(s3.p1, s3.p2) && overlap(s3.p2, s3.p3) && overlap(s3.p1, s3.p3) && overlap(s3.p1, s3.chat), "WITH --jobs 4 the four ordinary suites run side by side");
  for (const lone of ["solo", "wk"]) for (const other of ["p1", "p2", "p3", "chat", lone === "solo" ? "wk" : "solo"]) ok(!overlap(s3[lone], s3[other]), `${lone} (${lone === "solo" ? "tagged timing" : "a workerd suite"}) overlaps no other suite: ${other}`);
  ok(Math.max(s3.p1.end, s3.p2.end, s3.p3.end, s3.chat.end) <= Math.min(s3.solo.start, s3.wk.start), "the suites that run alone start after every side-by-side suite has finished");
  deep(tableRows(readFileSync(summary, "utf8")).map((l) => /`([\w-]+)`/.exec(l)[1]), all5.map((x) => x.name).sort(), "the table keeps the manifest's name order whatever finished first");
  const lines = side.stdout.split("\n");
  const first = lines.findIndex((l) => l === "chat line 1"), last = lines.findIndex((l) => l === "chat line 120");
  ok(first > 0 && last === first + 119 && lines.slice(first, last + 1).every((l, i) => l === `chat line ${i + 1}`), "a suite's output is printed whole when it finishes, never interleaved with another's");
  ok(side.ms < serial.ms - 1200, `and the run is shorter: ${side.ms} ms against ${serial.ms} ms one at a time`);

  writeSuites(fx5, [suite5("bad"), ...all5]);
  reset();
  const failing = run(["--jobs", "2"], { dir: fx5 });
  eq(failing.status, 1, "a failure under --jobs exits 1");
  deep(Object.keys(spans()).sort(), ["bad", "chat", "p1", "p2", "p3", "solo", "wk"], "and every other suite was still attempted");
  reset();
  const bailed = run(["--jobs", "2", "--bail"], { dir: fx5 });
  eq(bailed.status, 1, "--bail under --jobs exits 1");
  const ranNames = Object.keys(spans());
  ok(ranNames.includes("bad") && !ranNames.includes("solo") && !ranNames.includes("wk") && ranNames.length <= 3, `--bail starts no new suite after the failure (${ranNames.join(", ")} ran)`);

  writeSuites(fx5, [suite5("slow", { timeoutS: 2 }), suite5("p1")]);
  reset();
  const tight = run([], { dir: fx5 });
  ok(tight.status === 1 && /timed out/.test(tight.stdout + tight.stderr), "one at a time, a 2.5 s suite with a 2 s limit times out");
  reset();
  const eased = run(["--jobs", "2"], { dir: fx5 });
  eq(eased.status, 0, `side by side the limit is one and a half times as long, so the same suite passes (${eased.stderr.slice(-200)})`);

  for (const n of ["h1", "h2"]) put5(`${n}.mjs`, `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(mark("NAME.pid"))}.replace("NAME", "${n}"), String(process.pid)); setInterval(() => {}, 1000);\n`);
  writeSuites(fx5, [suite5("h1"), suite5("h2")]);
  rmSync(mark("h1.pid"), { force: true });
  rmSync(mark("h2.pid"), { force: true });
  {
    const child = spawn(process.execPath, [RUN, "--dir", fx5, "--jobs", "2"], { cwd: scratch, env: { ...process.env, GITHUB_STEP_SUMMARY: "" }, stdio: ["ignore", "pipe", "pipe"] });
    let outText = "";
    child.stdout.on("data", (c) => { outText += c; });
    child.stderr.on("data", (c) => { outText += c; });
    const closed = new Promise((resolve) => child.on("close", (code, signal) => resolve({ code, signal })));
    await waitFor(() => existsSync(mark("h1.pid")) && existsSync(mark("h2.pid")), 15000, "both side-by-side suites to start");
    const pids = ["h1", "h2"].map((n) => Number(readFileSync(mark(`${n}.pid`), "utf8")));
    ok(pids.every(alive), "PRECONDITION: two suites are running at once");
    child.kill("SIGTERM");
    const end = await closed;
    eq(end.code, 143, "A SIGNAL UNDER --jobs: the runner exits 128 plus the signal's number");
    ok((await goneSoon(pids[0])) && (await goneSoon(pids[1])), "and every suite that was running is gone");
    ok(/interrupted by SIGTERM/.test(outText), "and it says so");
  }

  for (const bad of [["--jobs", "0"], ["--jobs", "two"], ["--jobs", "9"], ["--jobs=1.5"], ["--jobs"]]) {
    const r = run(bad, { dir: fx5 });
    eq(r.status, 2, `${bad.join(" ")} is a usage error`);
  }
  deep(parseArgs(["--jobs", "4"]).jobs, 4, "--jobs takes a whole number");
  deep(parseArgs([]).jobs, 1, "and is 1 when absent");
  deep([runsAlone({ class: "W" }), runsAlone({ class: "N", timing: true }), runsAlone({ class: "N" }), runsAlone({ class: "C", timing: false })], [true, true, false, false], "a workerd suite and a timing suite run alone; the rest share the lanes");
}

{
  const { takeLock, LOCK_STALE_MS } = await import("./lib/nightly-emit.mjs");
  const lock = path.join(scratch, "emit.lock");
  ok(takeLock(lock) === true, "THE EMIT LOCK: the first caller takes it");
  ok(takeLock(lock) === false && existsSync(lock), "a second caller does not, and leaves it in place");
  ok(takeLock(lock, { now: Date.now() + LOCK_STALE_MS + 1000 }) === false && !existsSync(lock), "a lock older than ten minutes is cleared, since its holder is gone");
  ok(takeLock(lock) === true, "and can then be taken");
  rmSync(lock, { recursive: true, force: true });
}

{
  const res = (name, status, seconds, extra = {}) => ({ name, status, seconds, assertions: null, ...extra });
  const shardA = textTable([res("alpha", "pass", 12.34, { assertions: 40 }), res("beta", "fail", 3.2, { code: 1 }), res("gamma", "timeout", 300, { limitS: 300 }), res("delta", "pass", 7, { flaky: true }), res("eps", "skipped", null), res("zeta", "pass", 0.04)], 400);
  const shardB = textTable([res("alpha", "pass", 20.06), res("eta", "pass", 1500.5, { assertions: 123456 })], 1600);
  const stamped = (text) => text.split("\n").map((l, i) => `2026-12-06T09:${String(10 + i).padStart(2, "0")}:01.1234567Z ${l}`).join("\n");
  const rowsA = parseRunLog("> test:alpha\n> node alpha.mjs\n\n" + shardA + "\nPost job cleanup.\n");
  deep(rowsA, [
    { name: "alpha", result: "passed", seconds: 12.3 }, { name: "beta", result: "failed (exit 1)", seconds: 3.2 }, { name: "gamma", result: "timed out at 300 s", seconds: 300 },
    { name: "delta", result: "passed on retry (FLAKY)", seconds: 7 }, { name: "eps", result: "not run", seconds: null }, { name: "zeta", result: "passed", seconds: 0 },
  ], "MEDIANS: the parser reads the runner's own table back, cell by cell from the ruled columns: every row, its result in the runner's words, its seconds, and null where the runner printed none");
  deep(parseRunLog(stamped(shardA)), rowsA, "a log line that begins with the Actions timestamp reads the same");
  deep(parseRunLog(shardA + "\n\nsome output\n" + shardB).map((r) => r.name), ["alpha", "beta", "gamma", "delta", "eps", "zeta", "alpha", "eta"], "two tables in one log are both read (a shard prints one for its contracts step and one for its suites)");
  deep(parseRunLog("no table here\n # suite result\n"), [], "text with no ruled table has no row");
  deep(parseRunLog(" #  suite  result  seconds\n--  -----  ------  -------\n 1  a      passed      1.0\nnot a row\n 2  b      passed      2.0\n").map((r) => r.name), ["a"], "a table ends at the first line that is not a numbered row");
  deep([medianOf([3, 1, 2]), medianOf([4, 1, 3, 2]), medianOf([5]), medianOf([])], [2, 2.5, 5, null], "the median of an odd count, of an even count, of one sample and of none");
  const folded = foldMedians([shardA, stamped(shardB), shardB.replace("20.1", "30.1")]);
  deep([...folded].sort((a, b) => (a[0] < b[0] ? -1 : 1)), [["alpha", { medianS: 20.1, samples: 3 }], ["eta", { medianS: 1500.5, samples: 2 }], ["zeta", { medianS: 0, samples: 1 }]],
    "only a row that reads exactly passed is a sample: a failure, a timeout, a pass on retry and a suite that did not run say nothing about how long the suite takes, and three samples give their median");
  const plan = planMedians([{ name: "alpha", medianS: 12 }, { name: "eta", medianS: 1500.5 }, { name: "theta", medianS: 9 }, { name: "zeta" }], folded);
  deep(plan, { changes: [{ name: "alpha", from: 12, to: 20.1, samples: 3 }, { name: "zeta", from: null, to: 0, samples: 1 }], timeouts: [], unmeasured: ["theta"], unknown: [] }, "the plan changes a median that differs, leaves an equal one, names a suite the logs did not measure and keeps its median");
  deep(planMedians([{ name: "eta", medianS: 100, timeoutS: 900 }, { name: "alpha", medianS: 20.1, timeoutS: 200 }, { name: "theta", medianS: 250, timeoutS: 600 }, { name: "zeta", medianS: 0 }], folded).timeouts,
    [{ name: "eta", from: 900, to: 4530 }, { name: "alpha", from: 200, to: 300 }, { name: "theta", from: 600, to: 750 }],
    "a stated timeout shorter than the floor or than three times the median the suite ends with is raised to the next half minute at or above it (1,500.5 s needs 4,502 s, so 4,530), whether the median moved, stood or was not measured; a suite that states no timeout takes the rule's own and is left alone");
  deep(planMedians([{ name: "alpha", medianS: 20.1, timeoutS: 300 }, { name: "eta", medianS: 1500.5, timeoutS: 4502 }], folded).timeouts, [], "and one already long enough is not touched");
  deep(planMedians([{ name: "alpha", medianS: 20.1 }], folded).unknown, ["eta", "zeta"], "and names a measured suite the registry does not hold");

  const fx6 = path.join(scratch, "fx6");
  mkdirSync(fx6);
  writeFileSync(path.join(fx6, "package.json"), JSON.stringify({ name: "fixture6", private: true, type: "module", scripts: { test: "node run.mjs" } }));
  writeSuites(fx6, [{ name: "alpha", class: "N", medianS: 12, shard: 1, command: "true" }, { name: "eta", class: "N", medianS: 1500.5, shard: 2, command: "true" }, { name: "theta", class: "N", medianS: 9, timeoutS: 120, shard: 3, command: "true" }]);
  const logs = path.join(scratch, "fx6-logs");
  mkdirSync(logs);
  writeFileSync(path.join(logs, "shard-1.log"), stamped(shardA));
  writeFileSync(path.join(logs, "shard-2.log"), stamped(shardB));
  writeFileSync(path.join(logs, "notes.md"), shardB.replace("20.1", "99.9"));
  const before = readFileSync(path.join(fx6, SUITES_DIR, "eta.json"), "utf8");
  const m1 = run(["--medians", logs], { dir: fx6 });
  eq(m1.status, 0, `--medians succeeds (${m1.stderr.slice(-200)})`);
  ok(/^medians: 3 suites measured in 2 log files, 1 changed; largest: alpha 12 to 16\.2\n/.test(m1.stdout), `and says what it read and what moved (${m1.stdout.slice(0, 160)})`);
  ok(m1.stdout.includes("medians: 1 registered suite kept as it was, with no passed row in the logs: theta"), "names the suite it could not measure");
  ok(m1.stdout.includes("medians: 1 stated timeout raised to at least 3 medians: theta 120 to 300"), "and the stated timeout it raised to the floor");
  eq(JSON.parse(readFileSync(path.join(fx6, SUITES_DIR, "theta.json"), "utf8")).timeoutS, 300, "which is written");
  ok(m1.stdout.includes("for suites that are not registered here: zeta") && m1.stdout.trim().endsWith("now run node run.mjs --repin and commit both"), "names a measured suite that is not registered, and says what to do next");
  deep(JSON.parse(readFileSync(path.join(fx6, SUITES_DIR, "alpha.json"), "utf8")), { name: "alpha", class: "N", medianS: 16.2, shard: 1, command: "true" }, "the median of 12.3 and 20.1 is written, the pin and every other field kept, and a file that is not a .log or .txt is not read");
  ok(readFileSync(path.join(fx6, SUITES_DIR, "alpha.json"), "utf8").endsWith("}\n") && readFileSync(path.join(fx6, SUITES_DIR, "alpha.json"), "utf8").split("\n").length === 2, "still one line");
  eq(readFileSync(path.join(fx6, SUITES_DIR, "eta.json"), "utf8"), before, "a suite whose median did not move is not rewritten");
  const m2 = run(["--medians", logs], { dir: fx6 });
  ok(m2.status === 0 && /, 0 changed\n/.test(m2.stdout), "a second run changes nothing");
  const m3 = run(["--medians", path.join(logs, "shard-2.log"), "--medians", path.join(logs, "shard-1.log")], { dir: fx6 });
  ok(m3.status === 0 && /in 2 log files, 0 changed/.test(m3.stdout), "single files can be named, more than once");
  for (const [args, re, why] of [
    [["--medians", path.join(scratch, "no-such-dir")], /does not exist/, "a directory that is not there"],
    [["--medians", path.join(fx6, SUITES_DIR)], /no \.log or \.txt file to read/, "a directory with no log"],
    [["--medians", path.join(logs, "notes.md").replace("notes.md", "empty.log")], /does not exist/, "a file that is not there"],
    [["--medians", logs, "--repin"], /takes no other selection/, "--medians with --repin"],
    [["--medians", logs, "--only", "alpha"], /takes no other selection/, "--medians with --only"],
    [["--medians"], /--medians needs a value/, "--medians with no value"],
  ]) {
    const r = run(args, { dir: fx6 });
    ok(r.status === 2 && re.test(r.stderr), `${why} is a usage error that changes nothing (${r.stderr.slice(0, 120)})`);
  }
  writeFileSync(path.join(logs, "only-failures.log"), textTable([res("alpha", "fail", 3, { code: 1 })], 3));
  const bare = path.join(scratch, "fx6-bare");
  mkdirSync(bare);
  writeFileSync(path.join(bare, "x.log"), textTable([res("alpha", "fail", 3, { code: 1 })], 3));
  const m4 = run(["--medians", bare], { dir: fx6 });
  ok(m4.status === 2 && /no result table with a passed suite/.test(m4.stderr), "logs that hold no passed row are refused, never read as nothing to change");
  throwsLike(() => remedian(fx6, [bare]), UsageError, "and the function behind the flag throws the same");
}

console.log(`✓ run: ${checks} assertions — every registered suite attempted after a failure and after a hang, the hang and its children killed at the manifest's timeout, exit 1 on any failure and 0 only when all pass, one summary row per suite appended to the step summary with the last 40 lines of each failure inside a bounded summary, --bail and --only, an empty selection and a test:* script with no file in tests/suites/ refused before anything runs, a suite file that names another suite, carries two commands or pins a shard that does not exist refused, a suite whose output outlives it ended at its timeout, a child left in a suite's group killed when the suite exits or closes, a character split across a pipe chunk decoded whole, a timeout past setTimeout's range capped rather than fired at once, every shard-group suite pinning its own shard, the ${CI_SHARDS} CI shards equal to those pins and balanced within 1.3 times on the wall time the two-lane schedule gives each, a split suite held to every one of its parts, --medians reading the runner's own table back from CI logs, --repin rewriting the pins, two branches that each add a suite merging without a conflict, and, with the fast job, every suite exactly once for one to eight shards, --shard, --group and --needs-browser on a hand-worked fixture, and SIGINT, SIGTERM or SIGHUP passed to the running suite with a partial summary written, a repeat within ${REPEAT_WINDOW_MS} ms not escalated and a later one escalated to SIGKILL, and --jobs: ordinary suites side by side with each one's output printed whole, workerd and timing suites alone, the table in name order, a longer limit, a signal that stops every running suite, and the lock on the shared dry-run emit`);
