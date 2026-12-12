import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = import.meta.url.startsWith("file:") ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..") : process.cwd();

export function parseList(text) {
  const out = [];
  let cur = null;
  for (const line of String(text).split("\n")) {
    if (line.startsWith("worktree ")) { cur = { path: line.slice(9), branch: null, head: null, bare: false }; out.push(cur); }
    else if (cur && line.startsWith("HEAD ")) cur.head = line.slice(5);
    else if (cur && line.startsWith("branch ")) cur.branch = line.slice(7).replace(/^refs\/heads\//, "");
    else if (cur && line === "bare") cur.bare = true;
  }
  return out;
}

export function classify({ dirty, ahead, mergedIntoMain, hasRemote }) {
  if (dirty) return { keep: true, why: "uncommitted work" };
  if (ahead > 0 && !mergedIntoMain) return { keep: true, why: `${ahead} commit(s) not on main` };
  if (!mergedIntoMain && !hasRemote) return { keep: true, why: "no remote copy" };
  return { keep: false, why: mergedIntoMain ? "merged into main" : "pushed and clean" };
}

export function safeToRemove(dir, root = ROOT) {
  const resolved = path.resolve(dir);
  return resolved !== path.resolve(root) && resolved.split(path.sep).filter(Boolean).length > 3;
}

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

export function inspect(entry, root = ROOT) {
  const dirty = git(entry.path, "status", "--porcelain").length > 0;
  const mergedIntoMain = entry.head ? (() => { try { git(root, "merge-base", "--is-ancestor", entry.head, "origin/main"); return true; } catch { return false; } })() : false;
  const ahead = Number(git(entry.path, "rev-list", "--count", "origin/main..HEAD") || 0);
  const hasRemote = Boolean(entry.branch) && git(root, "ls-remote", "--heads", "origin", entry.branch).length > 0;
  return { ...entry, dirty, mergedIntoMain, ahead, hasRemote, ...classify({ dirty, ahead, mergedIntoMain, hasRemote }) };
}

if (import.meta.url.startsWith("file:") && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const remove = process.argv.includes("--remove");
  const rows = parseList(git(ROOT, "worktree", "list", "--porcelain")).filter((e) => !e.bare && path.resolve(e.path) !== ROOT).map((e) => inspect(e));
  for (const r of rows) console.log(`${r.keep ? "keep  " : "remove"} ${r.path} (${r.branch || "detached"}): ${r.why}`);
  if (remove) for (const r of rows.filter((x) => !x.keep && safeToRemove(x.path, ROOT))) execFileSync("git", ["worktree", "remove", r.path], { cwd: ROOT, stdio: "inherit" });
  console.log(`${rows.filter((r) => !r.keep).length} of ${rows.length} worktrees are safe to remove${remove ? ", removed" : " (--remove removes them)"}`);
}
