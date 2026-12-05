import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const WIP_PREFIX = "claude/wip";
export const SKIP_BRANCHES = Object.freeze(["main", "master"]);
export const PUSH_WAITS_MS = Object.freeze([0, 3000, 6000, 12000]);

export const runGit = (dir, args, env = {}) =>
  execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }).trim();

export function parseWorktrees(porcelain) {
  const out = [];
  for (const block of String(porcelain).split(/\n\s*\n/)) {
    const entry = { dir: null, head: null, branch: null, bare: false, detached: false };
    for (const line of block.split("\n")) {
      if (line.startsWith("worktree ")) entry.dir = line.slice(9);
      else if (line.startsWith("HEAD ")) entry.head = line.slice(5);
      else if (line.startsWith("branch refs/heads/")) entry.branch = line.slice(18);
      else if (line === "bare") entry.bare = true;
      else if (line === "detached") entry.detached = true;
    }
    if (entry.dir) out.push(entry);
  }
  return out;
}

export const wipRef = (branch, prefix = WIP_PREFIX) => `refs/heads/${prefix}/${branch}`;

export function planSnapshots(worktrees, { skip = SKIP_BRANCHES, prefix = WIP_PREFIX } = {}) {
  const keep = [];
  const skipped = [];
  for (const w of worktrees) {
    if (w.bare) skipped.push({ dir: w.dir, why: "bare" });
    else if (w.detached || !w.branch) skipped.push({ dir: w.dir, why: "detached" });
    else if (skip.includes(w.branch)) skipped.push({ dir: w.dir, why: SKIP_BRANCHES.includes(w.branch) ? "the default branch is not snapshotted" : "skipped by name" });
    else if (w.branch.startsWith(prefix + "/")) skipped.push({ dir: w.dir, why: "already a snapshot branch" });
    else keep.push({ dir: w.dir, branch: w.branch, ref: wipRef(w.branch, prefix) });
  }
  return { keep, skipped };
}

export function snapshot(dir, { git = runGit, stamp = new Date().toISOString().slice(0, 16) + "Z", tmp = os.tmpdir() } = {}) {
  const branch = git(dir, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const head = git(dir, ["rev-parse", "HEAD"]);
  const real = git(dir, ["rev-parse", "--path-format=absolute", "--git-path", "index"]);
  const scratch = mkdtempSync(path.join(tmp, "keep-work-"));
  const index = path.join(scratch, "index");
  try {
    if (existsSync(real)) copyFileSync(real, index);
    const env = { GIT_INDEX_FILE: index };
    git(dir, ["add", "-A", "."], env);
    const tree = git(dir, ["write-tree"], env);
    const headTree = git(dir, ["rev-parse", "HEAD^{tree}"]);
    if (tree === headTree) return { branch, head, tree, commit: head, changed: false };
    const commit = git(dir, ["commit-tree", tree, "-p", head, "-m", `wip snapshot of ${branch} at ${stamp}`]);
    return { branch, head, tree, commit, changed: true };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function push(dir, commit, ref, { git = runGit, remote = "origin", waits = PUSH_WAITS_MS, wait = sleep } = {}) {
  let last = null;
  for (const ms of waits) {
    if (ms) await wait(ms);
    try {
      git(dir, ["push", "-q", "-f", remote, `${commit}:${ref}`]);
      return { ok: true, attempts: waits.indexOf(ms) + 1 };
    } catch (error) {
      last = error;
    }
  }
  return { ok: false, attempts: waits.length, error: String((last && (last.stderr || last.message)) || "push failed").trim().split("\n").pop() };
}

export async function keepAll(root, { git = runGit, remote = "origin", prefix = WIP_PREFIX, skip = SKIP_BRANCHES, log = () => {}, waits = PUSH_WAITS_MS, wait = sleep, tmp = os.tmpdir(), stamp } = {}) {
  const { keep, skipped } = planSnapshots(parseWorktrees(git(root, ["worktree", "list", "--porcelain"])), { skip, prefix });
  const results = [];
  for (const s of skipped) log(`skip  ${s.dir}  (${s.why})`);
  for (const item of keep) {
    let shot;
    try {
      shot = snapshot(item.dir, { git, tmp, stamp });
    } catch (error) {
      results.push({ ...item, ok: false, error: String(error.message).split("\n")[0] });
      log(`FAILED ${item.dir} [${item.branch}]: ${String(error.message).split("\n")[0]}`);
      continue;
    }
    const sent = await push(item.dir, shot.commit, item.ref, { git, remote, waits, wait });
    results.push({ ...item, ...shot, ok: sent.ok, error: sent.error || null });
    log(sent.ok
      ? `kept  ${item.dir} [${item.branch}] as ${item.ref.slice(11)} at ${shot.commit.slice(0, 9)}${shot.changed ? " (uncommitted work included)" : ""}`
      : `FAILED ${item.dir} [${item.branch}]: ${sent.error}`);
  }
  return { results, skipped };
}

const invoked = import.meta.url.startsWith("file:") && Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  const valueOf = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
  const skip = [...SKIP_BRANCHES, ...args.flatMap((a, i) => (a === "--skip" && args[i + 1] ? [args[i + 1]] : []))];
  if (args.includes("--list")) {
    const { keep, skipped } = planSnapshots(parseWorktrees(runGit(root, ["worktree", "list", "--porcelain"])), { prefix: valueOf("--prefix", WIP_PREFIX), skip });
    for (const k of keep) console.log(`would keep ${k.dir} [${k.branch}] as ${k.ref.slice(11)}`);
    for (const s of skipped) console.log(`skip ${s.dir} (${s.why})`);
  } else {
    const { results } = await keepAll(root, { remote: valueOf("--remote", "origin"), prefix: valueOf("--prefix", WIP_PREFIX), skip, log: (line) => console.log(line) });
    process.exit(results.every((r) => r.ok) ? 0 : 1);
  }
}
