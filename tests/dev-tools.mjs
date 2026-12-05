import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lutimesSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as KEEP from "../scripts/keep-work.mjs";
import * as CLEAN from "../scripts/dev-clean.mjs";
import { SUITES_DIR, formatSuite } from "./run.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const scratch = realpathSync(mkdtempSync(path.join(tmpdir(), "dev-tools-")));
process.on("exit", () => { try { rmSync(scratch, { recursive: true, force: true }); } catch {} });

const ID = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.test", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.test", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
const git = (dir, args, env = {}) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env: { ...process.env, ...ID, ...env }, stdio: ["ignore", "pipe", "pipe"] }).trim();
const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const write = (dir, rel, text) => { mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); writeFileSync(path.join(dir, rel), text); };

function world(name) {
  const base = path.join(scratch, name);
  const remote = path.join(base, "remote.git");
  const main = path.join(base, "main");
  const feature = path.join(base, "feature");
  const loose = path.join(base, "loose");
  mkdirSync(base, { recursive: true });
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", remote], { env: { ...process.env, ...ID } });
  execFileSync("git", ["init", "-q", "-b", "main", main], { env: { ...process.env, ...ID } });
  write(main, "a.txt", "one\n");
  write(main, "dir/b.txt", "two\n");
  write(main, ".gitignore", "ignored/\n*.secret\n");
  git(main, ["add", "-A"]);
  git(main, ["commit", "-q", "-m", "first"]);
  git(main, ["remote", "add", "origin", remote]);
  git(main, ["push", "-q", "origin", "main"]);
  git(main, ["worktree", "add", "-q", "-b", "claude/feature", feature]);
  git(main, ["worktree", "add", "-q", "--detach", loose]);
  write(feature, "a.txt", "one changed\n");
  write(feature, "new/c.txt", "untracked\n");
  write(feature, "ignored/d.txt", "never kept\n");
  write(feature, "key.secret", "never kept\n");
  write(feature, "staged.txt", "staged\n");
  git(feature, ["add", "staged.txt"]);
  rmSync(path.join(feature, "dir/b.txt"));
  return { base, remote, main, feature, loose };
}

const treeOf = (repo, ref) => Object.fromEntries(git(repo, ["ls-tree", "-r", ref]).split("\n").filter(Boolean).map((l) => { const [meta, file] = l.split("\t"); return [file, meta.split(" ")[2]]; }));
const noWait = async () => {};
const quiet = { waits: [0], wait: noWait };

async function keepBattery(K, label) {
  const faults = [];
  const hold = (cond, msg) => { if (!cond) faults.push(msg); };
  const w = world("k-" + label + "-" + faults.length + "-" + Math.abs(createHash("md5").update(label).digest().readInt32LE(0)));
  const indexFile = git(w.feature, ["rev-parse", "--path-format=absolute", "--git-path", "index"]);
  const before = { status: git(w.feature, ["status", "--porcelain=v1"]), index: sha(indexFile), head: git(w.feature, ["rev-parse", "HEAD"]), branch: git(w.feature, ["rev-parse", "--abbrev-ref", "HEAD"]) };
  let out;
  try {
    out = await K.keepAll(w.main, { git, ...quiet, tmp: w.base, stamp: "2026-12-05T15:00Z" });
  } catch (error) {
    return ["threw: " + String(error.message).split("\n")[0]];
  }
  const after = { status: git(w.feature, ["status", "--porcelain=v1"]), index: sha(indexFile), head: git(w.feature, ["rev-parse", "HEAD"]), branch: git(w.feature, ["rev-parse", "--abbrev-ref", "HEAD"]) };
  hold(JSON.stringify(after) === JSON.stringify(before), "the working tree, its index, its head and its branch are untouched by a snapshot");
  const kept = out.results.filter((r) => r.ok).map((r) => r.branch);
  hold(JSON.stringify(kept) === JSON.stringify(["claude/feature"]), "the feature worktree is kept and nothing else: " + JSON.stringify(out.results.map((r) => [r.branch, r.ok])));
  hold(out.skipped.some((s) => s.dir === w.main && /default branch/.test(s.why)) && out.skipped.some((s) => s.dir === w.loose && s.why === "detached"), "the default branch and a detached worktree are skipped, each with its reason");
  const refs = git(w.remote, ["for-each-ref", "--format=%(refname)"]).split("\n").filter(Boolean).sort();
  hold(JSON.stringify(refs) === JSON.stringify(["refs/heads/claude/wip/claude/feature", "refs/heads/main"]), "the remote gains the snapshot ref and no other: " + JSON.stringify(refs));
  if (!refs.includes("refs/heads/claude/wip/claude/feature")) return faults;
  const tree = treeOf(w.remote, "refs/heads/claude/wip/claude/feature");
  const want = { ".gitignore": true, "a.txt": true, "new/c.txt": true, "staged.txt": true };
  hold(JSON.stringify(Object.keys(tree).sort()) === JSON.stringify(Object.keys(want).sort()), "the snapshot holds the changed, the staged and the untracked file, drops the deleted one and leaves out what is ignored: " + JSON.stringify(Object.keys(tree).sort()));
  hold(git(w.remote, ["cat-file", "-p", "refs/heads/claude/wip/claude/feature:a.txt"]) === "one changed", "with the uncommitted text of a tracked file");
  hold(git(w.remote, ["rev-parse", "refs/heads/claude/wip/claude/feature^"]) === before.head, "as one commit on top of the worktree's head");
  hold(git(w.remote, ["rev-parse", "refs/heads/main"]) === git(w.main, ["rev-parse", "main"]), "and the real branches on the remote do not move");
  write(w.feature, "a.txt", "one changed twice\n");
  const again = await K.keepAll(w.main, { git, ...quiet, tmp: w.base, stamp: "2026-12-05T15:15Z" });
  hold(again.results.every((r) => r.ok) && git(w.remote, ["cat-file", "-p", "refs/heads/claude/wip/claude/feature:a.txt"]) === "one changed twice", "a second snapshot replaces the first, though it is not its descendant");
  const restored = path.join(w.base, "restored");
  git(w.main, ["fetch", "-q", "origin", "refs/heads/claude/wip/claude/feature"]);
  git(w.main, ["worktree", "add", "-q", "--detach", restored, "FETCH_HEAD"]);
  const same = ["a.txt", "new/c.txt", "staged.txt", ".gitignore"].every((f) => existsSync(path.join(restored, f)) && sha(path.join(restored, f)) === sha(path.join(w.feature, f)));
  hold(same && !existsSync(path.join(restored, "dir/b.txt")) && !existsSync(path.join(restored, "key.secret")), "a worktree made from the snapshot is the working tree, file for file");
  hold(readdirSync(w.base).every((n) => !n.startsWith("keep-work-")), "and the snapshot leaves no scratch directory behind");
  git(w.feature, ["add", "-A"]);
  git(w.feature, ["commit", "-q", "-m", "all in"]);
  const clean = await K.keepAll(w.main, { git, ...quiet, tmp: w.base });
  const r = clean.results.find((x) => x.branch === "claude/feature");
  hold(r && r.ok && r.changed === false && r.commit === git(w.feature, ["rev-parse", "HEAD"]) && git(w.remote, ["rev-parse", "refs/heads/claude/wip/claude/feature"]) === r.commit, "a clean worktree keeps its head itself, so a commit that was never pushed is on the remote too");
  return faults;
}

{
  eq(KEEP.parseWorktrees("worktree /a\nHEAD 111\nbranch refs/heads/main\n\nworktree /b\nHEAD 222\ndetached\n\nworktree /c\nHEAD 333\nbranch refs/heads/claude/x\n\nworktree /d\nbare\n"),
    [{ dir: "/a", head: "111", branch: "main", bare: false, detached: false }, { dir: "/b", head: "222", branch: null, bare: false, detached: true },
      { dir: "/c", head: "333", branch: "claude/x", bare: false, detached: false }, { dir: "/d", head: null, branch: null, bare: true, detached: false }],
    "the worktree list is parsed block by block");
  const p = KEEP.planSnapshots(KEEP.parseWorktrees("worktree /a\nHEAD 1\nbranch refs/heads/main\n\nworktree /c\nHEAD 3\nbranch refs/heads/claude/x\n\nworktree /e\nHEAD 5\nbranch refs/heads/claude/wip/claude/x\n"));
  eq(p.keep, [{ dir: "/c", branch: "claude/x", ref: "refs/heads/claude/wip/claude/x" }], "a branch is kept under claude/wip/<branch>");
  eq(p.skipped.map((s) => s.dir), ["/a", "/e"], "the default branch and a snapshot of a snapshot are not");
  eq(await keepBattery(KEEP, "real"), [], "KEEP-WORK: a snapshot carries the uncommitted work to the remote and touches nothing it copies");
  let tries = 0;
  const failing = await KEEP.push("/x", "abc", "refs/heads/claude/wip/y", { git: () => { tries++; throw new Error("remote hung up"); }, waits: [0, 1, 1], wait: noWait });
  ok(failing.ok === false && tries === 3 && /remote hung up/.test(failing.error), "a push that keeps failing is tried once per wait and reported, not thrown");
}

const KEEP_PLANTS = [
  ["the snapshot is staged in the worktree's own index", [["    const env = { GIT_INDEX_FILE: index };", "    const env = {};"]]],
  ["untracked files are left out", [['git(dir, ["add", "-A", "."], env);', 'git(dir, ["add", "-u", "."], env);']]],
  ["ignored files are swept in", [['git(dir, ["add", "-A", "."], env);', 'git(dir, ["add", "-A", "-f", "."], env);']]],
  ["the snapshot is pushed over the branch itself", [["export const wipRef = (branch, prefix = WIP_PREFIX) => `refs/heads/${prefix}/${branch}`;", "export const wipRef = (branch) => `refs/heads/${branch}`;"]]],
  ["the push is not forced", [['git(dir, ["push", "-q", "-f", remote, `${commit}:${ref}`]);', 'git(dir, ["push", "-q", remote, `${commit}:${ref}`]);']]],
  ["the default branch is snapshotted too", [['export const SKIP_BRANCHES = Object.freeze(["main", "master"]);', "export const SKIP_BRANCHES = Object.freeze([]);"]]],
  ["a clean worktree is not pushed", [["    if (tree === headTree) return { branch, head, tree, commit: head, changed: false };", "    if (tree === headTree) throw new Error(\"nothing to keep\");"]]],
  ["the scratch index is left behind", [["    rmSync(scratch, { recursive: true, force: true });", "    void scratch;"]]],
];
for (const [name, transforms] of KEEP_PLANTS) {
  const mutated = await loadMutated("scripts/keep-work.mjs", transforms);
  const faults = await keepBattery(mutated, name);
  ok(faults.length > 0, `PLANTED WRONG WORK-KEEPER FAILS: ${name}`);
}

function cleanWorld(name) {
  const root = path.join(scratch, name);
  const proc = path.join(scratch, name + "-proc");
  mkdirSync(root, { recursive: true });
  const old = new Date(Date.now() - 3 * 3600000);
  const make = (entry, { fresh = false } = {}) => {
    write(root, entry + "/deep/file.txt", "x".repeat(2048));
    if (!fresh) for (const p of [entry + "/deep/file.txt", entry + "/deep", entry]) utimesSync(path.join(root, p), old, old);
  };
  make("flows-pages-AAA111");
  make("flows-pages-BBB222", { fresh: true });
  make("flows-var-FFF666", { fresh: true });
  make("anilkaya-worker-tree-CCC333");
  make("playwright_chromiumdev_profile-DDD444");
  make("miniflare-EEE555");
  make("my-notes");
  make("flows-important");
  make("claude-0");
  const outside = path.join(scratch, name + "-outside");
  write(outside, "precious.txt", "keep me\n");
  symlinkSync(outside, path.join(root, "flows-warn-LINK99"));
  lutimesSync(path.join(root, "flows-warn-LINK99"), old, old);
  mkdirSync(path.join(proc, "100", "fd"), { recursive: true });
  symlinkSync(path.join(root, "miniflare-EEE555"), path.join(proc, "100", "cwd"));
  writeFileSync(path.join(proc, "100", "cmdline"), "node\0run.mjs\0");
  writeFileSync(path.join(proc, "100", "environ"), "A=1\0");
  mkdirSync(path.join(proc, "200", "fd"), { recursive: true });
  symlinkSync("/", path.join(proc, "200", "cwd"));
  symlinkSync(path.join(root, "playwright_chromiumdev_profile-DDD444", "deep", "file.txt"), path.join(proc, "200", "fd", "7"));
  writeFileSync(path.join(proc, "200", "cmdline"), "chrome\0");
  writeFileSync(path.join(proc, "200", "environ"), "");
  mkdirSync(path.join(proc, "300", "fd"), { recursive: true });
  symlinkSync(path.join(root, "flows-pages-BBB222"), path.join(proc, "300", "cwd"));
  writeFileSync(path.join(proc, "300", "cmdline"), "node\0");
  writeFileSync(path.join(proc, "300", "environ"), "");
  mkdirSync(path.join(proc, "self"), { recursive: true });
  return { root, proc, outside };
}

function cleanBattery(C, label) {
  const faults = [];
  const hold = (cond, msg) => { if (!cond) faults.push(msg); };
  const w = cleanWorld("c-" + Math.abs(createHash("md5").update(label).digest().readInt32LE(0)));
  const facts = (target) => ({ newest: C.newestIn(target), bytes: C.sizeOf(target) });
  let dry;
  let done;
  try {
    const held = C.heldPaths(w.proc);
    hold(held.known === true, "a process table that exists is read");
    const steps = C.plan({ root: w.root, names: readdirSync(w.root), facts, held: held.paths, now: Date.now() });
    dry = C.execute(steps, { apply: false });
    hold(readdirSync(w.root).length === 10, "a dry run removes nothing");
    done = C.execute(steps, { apply: true });
  } catch (error) {
    return ["threw: " + String(error.message).split("\n")[0]];
  }
  const left = readdirSync(w.root).sort();
  hold(JSON.stringify(left) === JSON.stringify(["claude-0", "flows-important", "flows-pages-BBB222", "flows-var-FFF666", "miniflare-EEE555", "my-notes", "playwright_chromiumdev_profile-DDD444"]),
    "an old leftover of a known family goes, the sibling of a held one included; a recent one, one a process stands in, one a process has a file open in, and anything outside the families stay: " + JSON.stringify(left));
  hold(existsSync(path.join(w.outside, "precious.txt")), "a leftover that is a link is unlinked and what it points at is not followed");
  hold(dry && done && dry.removed === 3 && done.removed === 3 && done.kept === 4 && done.failed === 0, "the count says three removed and four kept: " + JSON.stringify(done && [done.removed, done.kept, done.failed]));
  hold(done && done.bytes >= 2 * 2048 && done.bytes < 64 * 1024, "and the bytes freed are the leftovers' own: " + (done && done.bytes));
  return faults;
}

{
  ok(CLEAN.familyOf("flows-pages-yMCAno") === "suite leftovers" && CLEAN.familyOf("flows-important") === null && CLEAN.familyOf("claude-0") === null && CLEAN.familyOf("flows-run-tmp-123-456") !== null,
    "a family is a whole pattern, never a bare prefix");
  ok(CLEAN.heldPaths(path.join(scratch, "no-such-proc")).known === false, "a machine with no process table says so, and nothing is taken as held");
  ok(CLEAN.holds(["/t/a/b"], "/t/a") && !CLEAN.holds(["/t/ab"], "/t/a") && CLEAN.holds(["/t/a"], "/t/a"), "a path holds a directory when it is the directory or inside it, not when it only starts with its name");
  eq(cleanBattery(CLEAN, "real"), [], "DEV-CLEAN: old leftovers go, and nothing in use, recent or unknown is touched");
  const never = CLEAN.execute([{ target: "/nowhere/x", action: "remove", why: "t", bytes: 5 }], { apply: true, remove: () => { throw new Error("EACCES"); } });
  ok(never.failed === 1 && never.removed === 0 && never.bytes === 0, "a removal that fails is counted as failed and frees nothing");
}

const CLEAN_PLANTS = [
  ["a directory a process stands in is removed", [["    if (holds(held, target)) { steps.push({ target, action: \"keep\", why: \"a live process holds it\" }); continue; }\n    const f = facts(target);", "    const f = facts(target);"]]],
  ["a recent directory is removed", [["    if (now - f.newest < idleMinutes * 60000) {", "    if (false) {"]]],
  ["a family is a bare prefix", [["  const hit = families.find(([re]) => re.test(name));", "  const hit = families.find(([re]) => re.test(name)) || (name.startsWith(\"flows-\") ? [null, \"prefix\"] : null);"]]],
  ["a dry run removes", [["    if (apply) {\n      try {\n        remove(step.target);", "    if (true) {\n      try {\n        remove(step.target);"]]],
  ["open files are not read", [["    for (const fd of fds) { try { paths.push(readlinkSync(path.join(base, \"fd\", fd))); } catch {} }", ""]]],
  ["the age of a directory is its own stamp, not its newest file's", [["    at = Math.max(at, newestIn(path.join(target, name), budget));", "    void name;"]]],
  ["a path that starts with the name holds it", [["export const holds = (held, target) => held.some((h) => h === target || h.startsWith(target + path.sep));", "export const holds = (held, target) => held.some((h) => h.startsWith(target.slice(0, target.lastIndexOf(\"-\"))));"]]],
];
for (const [name, transforms] of CLEAN_PLANTS) {
  const mutated = await loadMutated("scripts/dev-clean.mjs", transforms);
  const faults = name.startsWith("the age of a directory") ? ageBattery(mutated) : cleanBattery(mutated, name);
  ok(faults.length > 0, `PLANTED WRONG CLEANER FAILS: ${name}`);
}

function ageBattery(C) {
  const root = path.join(scratch, "age-" + Math.random().toString(36).slice(2));
  write(root, "flows-var-OLDTOP/inner/busy.txt", "x");
  const old = new Date(Date.now() - 3 * 3600000);
  utimesSync(path.join(root, "flows-var-OLDTOP"), old, old);
  utimesSync(path.join(root, "flows-var-OLDTOP", "inner"), old, old);
  const steps = C.plan({ root, names: readdirSync(root), facts: (t) => ({ newest: C.newestIn(t), bytes: 1 }), held: [], now: Date.now() });
  return steps.length === 1 && steps[0].action === "keep" ? [] : ["a directory whose top is old but which holds a file written just now was planned for removal"];
}
eq(ageBattery(CLEAN), [], "a directory is as recent as the newest thing in it");

{
  const fx = path.join(scratch, "runfx");
  const marks = path.join(scratch, "runfx-marks");
  mkdirSync(path.join(fx, SUITES_DIR), { recursive: true });
  mkdirSync(marks, { recursive: true });
  writeFileSync(path.join(fx, "package.json"), JSON.stringify({ name: "fixture", private: true, type: "module", scripts: { "test:one": "node leak.mjs", "test:two": "node after.mjs" } }));
  writeFileSync(path.join(fx, SUITES_DIR, "one.json"), formatSuite({ name: "one", class: "N", medianS: 0.1 }));
  writeFileSync(path.join(fx, SUITES_DIR, "two.json"), formatSuite({ name: "two", class: "N", medianS: 0.1 }));
  writeFileSync(path.join(fx, "leak.mjs"), `import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const dir = mkdtempSync(path.join(tmpdir(), "flows-warn-"));
writeFileSync(path.join(dir, "left.txt"), "left behind");
writeFileSync(${JSON.stringify(path.join(marks, "leak.json"))}, JSON.stringify({ dir, tmp: tmpdir(), run: process.env.FLOWS_RUN_TMP || null }));
console.log("✓ one: 1 assertions");
`);
  writeFileSync(path.join(fx, "after.mjs"), `import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
const first = JSON.parse(readFileSync(${JSON.stringify(path.join(marks, "leak.json"))}, "utf8"));
writeFileSync(${JSON.stringify(path.join(marks, "after.json"))}, JSON.stringify({ sameTmp: tmpdir() === first.tmp, stillThere: existsSync(first.dir) }));
console.log("✓ two: 1 assertions");
`);
  const outer = path.join(scratch, "outer-tmp");
  mkdirSync(outer, { recursive: true });
  const r = spawnSync(process.execPath, [path.join(HERE, "run.mjs"), "--dir", fx], { cwd: scratch, encoding: "utf8", timeout: 60000, env: { ...process.env, TMPDIR: outer, GITHUB_STEP_SUMMARY: "" } });
  eq(r.status, 0, "the fixture run passes: " + (r.stderr || "").slice(-300));
  const leak = JSON.parse(readFileSync(path.join(marks, "leak.json"), "utf8"));
  const after = JSON.parse(readFileSync(path.join(marks, "after.json"), "utf8"));
  ok(leak.run !== null && leak.tmp === leak.run && path.dirname(leak.run) === outer && /^flows-run-tmp-\d+-\d+$/.test(path.basename(leak.run)), "THE RUNNER GIVES A RUN ITS OWN TEMPORARY DIRECTORY, inside the one it was started with: " + JSON.stringify(leak));
  ok(leak.dir.startsWith(leak.run + path.sep), "a suite that makes a temporary directory makes it there");
  ok(after.sameTmp === true && after.stillThere === true, "one directory serves every suite of the run, and it lasts until the run ends");
  ok(!existsSync(leak.dir) && !existsSync(leak.run), "AND THE RUNNER REMOVES IT, so what a suite leaves behind does not outlive the run");
  eq(readdirSync(outer).filter((n) => !n.startsWith("flows-emit-run-")), [], "nothing is left in the temporary directory the run was started with");
}

console.log(`✓ dev-tools: ${checks} assertions — the work-keeper carries a worktree's uncommitted, staged and untracked work to claude/wip/<branch> on the remote without touching the tree, its index or its branch, a worktree made from the snapshot is the working tree file for file, ${KEEP_PLANTS.length} planted wrong keepers fail; the cleaner removes old leftovers of the known families and nothing a process holds, nothing recent and nothing unknown, ${CLEAN_PLANTS.length} planted wrong cleaners fail; and the runner gives each run a temporary directory of its own and removes it`);
