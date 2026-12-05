import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const IDLE_MINUTES = 45;
export const WALK_BUDGET = 4000;

export const FAMILIES = Object.freeze([
  Object.freeze([/^flows-(pages|warn|var|emit|door|legs|vol|quant|sim|run|golden|preview|film|render)[-.]/, "suite leftovers"]),
  Object.freeze([/^flows-run-tmp-\d+-\d+$/, "a test run's own temporary directory"]),
  Object.freeze([/^keep-work-/, "snapshot scratch"]),
  Object.freeze([/^feed-refresh-(clone|work|remote)-/, "feed specification refresh leftovers"]),
  Object.freeze([/^anilkaya-worker-(tree|test)-/, "copies of the tree made for the local Worker"]),
  Object.freeze([/^ci-reuse-/, "ci-reuse leftovers"]),
  Object.freeze([/^miniflare-/, "local runtime state"]),
  Object.freeze([/^playwright(_chromiumdev_profile|-artifacts)-/, "browser profiles"]),
  Object.freeze([/^org\.chromium\.Chromium\./, "browser scratch"]),
]);

export const familyOf = (name, families = FAMILIES) => {
  const hit = families.find(([re]) => re.test(name));
  return hit ? hit[1] : null;
};

export function newestIn(target, budget = { left: WALK_BUDGET }) {
  let st;
  try { st = lstatSync(target); } catch { return 0; }
  let at = st.mtimeMs;
  if (!st.isDirectory() || st.isSymbolicLink() || budget.left <= 0) return at;
  let names = [];
  try { names = readdirSync(target); } catch { return at; }
  for (const name of names) {
    if (budget.left-- <= 0) break;
    at = Math.max(at, newestIn(path.join(target, name), budget));
  }
  return at;
}

export function sizeOf(target) {
  let st;
  try { st = lstatSync(target); } catch { return 0; }
  if (!st.isDirectory() || st.isSymbolicLink()) return st.size;
  let sum = 0;
  let names = [];
  try { names = readdirSync(target); } catch { return 0; }
  for (const name of names) sum += sizeOf(path.join(target, name));
  return sum;
}

export function heldPaths(proc = "/proc") {
  if (!existsSync(proc)) return { known: false, paths: [] };
  const paths = [];
  let pids = [];
  try { pids = readdirSync(proc).filter((p) => /^\d+$/.test(p)); } catch { return { known: false, paths: [] }; }
  for (const pid of pids) {
    const base = path.join(proc, pid);
    try { paths.push(readlinkSync(path.join(base, "cwd"))); } catch {}
    try { paths.push(...readFileSync(path.join(base, "cmdline"), "utf8").split("\0").filter((a) => a.startsWith("/"))); } catch {}
    try {
      for (const pair of readFileSync(path.join(base, "environ"), "utf8").split("\0")) {
        const i = pair.indexOf("=");
        if (i > 0 && pair[i + 1] === "/") paths.push(pair.slice(i + 1));
      }
    } catch {}
    let fds = [];
    try { fds = readdirSync(path.join(base, "fd")); } catch {}
    for (const fd of fds) { try { paths.push(readlinkSync(path.join(base, "fd", fd))); } catch {} }
  }
  return { known: true, paths };
}

export const holds = (held, target) => held.some((h) => h === target || h.startsWith(target + path.sep));

export function plan({ root, names, facts, held = [], now, idleMinutes = IDLE_MINUTES, families = FAMILIES }) {
  const steps = [];
  for (const name of names) {
    if (name === "." || name === ".." || name.includes(path.sep)) continue;
    const why = familyOf(name, families);
    if (why === null) continue;
    const target = path.join(root, name);
    if (holds(held, target)) { steps.push({ target, action: "keep", why: "a live process holds it" }); continue; }
    const f = facts(target);
    if (now - f.newest < idleMinutes * 60000) { steps.push({ target, action: "keep", why: `touched in the last ${idleMinutes} minutes` }); continue; }
    steps.push({ target, action: "remove", why, bytes: f.bytes });
  }
  return steps;
}

export function execute(steps, { apply = false, remove = (target) => rmSync(target, { recursive: true, force: true }) } = {}) {
  const out = { removed: 0, kept: 0, failed: 0, bytes: 0, lines: [] };
  for (const step of steps) {
    if (step.action === "keep") { out.kept++; out.lines.push(`keep          ${step.target}  (${step.why})`); continue; }
    if (apply) {
      try {
        remove(step.target);
      } catch (error) {
        out.failed++;
        out.lines.push(`FAILED        ${step.target}: ${String(error.message).split("\n")[0]}`);
        continue;
      }
    }
    out.removed++;
    out.bytes += step.bytes || 0;
    out.lines.push(`${apply ? "removed      " : "would remove "} ${step.target}  ${megabytes(step.bytes || 0)}  (${step.why})`);
  }
  return out;
}

export const megabytes = (bytes) => (bytes / 1048576).toFixed(1) + " MB";

export function worktreeReport(root, { git = (dir, args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(), held = [] } = {}) {
  const rows = [];
  const blocks = git(root, ["worktree", "list", "--porcelain"]).split(/\n\s*\n/);
  for (const block of blocks.slice(1)) {
    const dir = (block.split("\n").find((l) => l.startsWith("worktree ")) || "").slice(9);
    if (!dir) continue;
    let dirty = null;
    let remote = null;
    try {
      dirty = git(dir, ["status", "--porcelain"]) !== "";
      remote = git(dir, ["branch", "-r", "--contains", "HEAD"]).split("\n").map((l) => l.trim()).filter(Boolean)[0] || null;
    } catch {
      rows.push({ dir, safe: false, why: "git could not read it" });
      continue;
    }
    if (dirty) rows.push({ dir, safe: false, why: "it has uncommitted changes" });
    else if (!remote) rows.push({ dir, safe: false, why: "its head is on no remote branch" });
    else if (holds(held, dir)) rows.push({ dir, safe: false, why: "a live process holds it" });
    else rows.push({ dir, safe: true, why: "clean, head on " + remote });
  }
  return rows;
}

const invoked = import.meta.url.startsWith("file:") && Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const args = process.argv.slice(2);
  const valueOf = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
  const apply = args.includes("--apply");
  const root = path.resolve(valueOf("--root", os.tmpdir()));
  const idleMinutes = Number(valueOf("--idle", IDLE_MINUTES));
  if (!(idleMinutes >= 0)) { console.error("dev-clean: --idle takes a number of minutes"); process.exit(2); }
  const held = heldPaths();
  if (!held.known) console.log("no /proc here: what a live process holds cannot be read, so only the idle time protects a directory in use");
  const steps = plan({ root, names: readdirSync(root), facts: (target) => ({ newest: newestIn(target), bytes: sizeOf(target) }), held: held.paths, now: Date.now(), idleMinutes });
  const done = execute(steps, { apply });
  for (const line of done.lines) console.log(line);
  console.log(`${apply ? "removed" : "would remove"} ${done.removed} item(s), ${megabytes(done.bytes)}; kept ${done.kept} in use or recent${done.failed ? `; ${done.failed} failed` : ""}${apply ? "" : "; pass --apply to remove"}`);
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const named = args.flatMap((a, i) => (a === "--remove-worktree" && args[i + 1] ? [path.resolve(args[i + 1])] : []));
  let refused = 0;
  if (args.includes("--worktrees") || named.length) {
    for (const row of worktreeReport(repo, { held: held.paths })) {
      const wanted = named.includes(path.resolve(row.dir));
      if (wanted && row.safe && apply) {
        execFileSync("git", ["-C", repo, "worktree", "remove", row.dir], { stdio: "ignore" });
        console.log(`removed worktree ${row.dir}  (${row.why})`);
      } else if (wanted && !row.safe) {
        refused++;
        console.log(`refused worktree ${row.dir}  (${row.why})`);
      } else {
        console.log(`${row.safe ? "removable" : "in use   "} worktree ${row.dir}  (${row.why})`);
      }
    }
  }
  process.exit(done.failed || refused ? 1 : 0);
}
