import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = import.meta.url.startsWith("file:") ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..") : process.cwd();
const TESTS = path.join(ROOT, "tests");
export const CHEAP_SECONDS = 30;
export const ALWAYS = ["contracts", "docs", "flows-weight", "architecture", "run", "server-kernel", "server-rt", "server-pages", "server-router", "route-matrix"];
export const RULES = [
  [/^assets\/css\/(flows|base)[^/]*\.css$|^shared\/flows-pages\.js$/, ["flows-pages-render", "flows-glass-render", "flows-overview", "flows-home-onescreen", "flows-kit"]],
  [/^assets\/js\/flows-(now|link)\.js$|^assets\/css\/flows-(now|popout)\.css$|^shared\/flows-pages\.js$/, ["flows-now-render"]],
  [/^assets\/js\/flows-(overview|home)[^/]*\.js$|^assets\/css\/flows-home\.css$/, ["flows-overview", "flows-home-onescreen", "flows-home-below-render", "flows-home-composition", "flows-pages-render"]],
  [/^assets\/js\/flows-market[^/]*\.js$|^assets\/css\/flows-lux-market\.css$/, ["flows-market-views", "flows-market-render", "flows-pages-render"]],
  [/^assets\/js\/flows-boards[^/]*\.js$|^assets\/css\/flows-lux-board\.css$/, ["flows-boards", "flows-boards-render", "flows-pages-render"]],
  [/^assets\/js\/flows-ticker[^/]*\.js$|^assets\/css\/flows-ticker\.css$/, ["flows-ticker", "flows-glance-render", "flows-pages-render"]],
  [/^assets\/js\/flows-(unusual|feed|net)[^/]*\.js$/, ["flows-unusual", "flows-net-render", "flows-flow-net-render", "flows-pages-render"]],
  [/^assets\/js\/flows-(lux-macro|macro|events|rotation|political|pos)[^/]*\.js$|^assets\/css\/flows-lux-macro\.css$|^shared\/flows-page-(bench|macro|events|positioning|rotation|political)\.js$/, ["flows-bench", "flows-macro-render", "flows-events-render", "flows-rotation-render", "flows-pos-render", "flows-political-render"]],
  [/^assets\/js\/flows-desk[^/]*\.js$|^assets\/css\/flows-desk\.css$/, ["flows-desk-client", "flows-desk-onescreen", "flows-desk-calls-render"]],
  [/^tests\/suites\/|^tests\/run/, ["run"]],
  [/^worker\.js$|^server\//, ["route-matrix", "flows-worker", "server-router"]],
  [/^scripts\/flows-/, ["pipeline", "flows-legs", "flows-pipeline-chaos"]],
];

export const emitDirFor = (root, tmp = os.tmpdir()) => path.join(tmp, `flows-emit-${createHash("sha1").update(root).digest("hex").slice(0, 10)}`);

export function parseArgs(argv) {
  const opts = { list: false, all: false, withBrowser: false, base: "origin/main", jobs: Math.max(1, Math.min(4, os.cpus().length)) };
  for (const a of argv) {
    if (a === "--list") opts.list = true;
    else if (a === "--with-browser") opts.withBrowser = true;
    else if (a === "--no-cache") opts.noCache = true;
    else if (a === "--all") opts.all = true;
    else if (a.startsWith("--base=")) opts.base = a.slice(7);
    else if (a.startsWith("--jobs=")) opts.jobs = Math.max(1, Math.min(8, Number(a.slice(7)) || opts.jobs));
    else throw new Error(`unknown argument ${a}`);
  }
  return opts;
}

export function plan({ suites, changed, selected, withBrowser, usesBrowser = () => false }) {
  const byName = new Map(suites.map((s) => [s.name, s]));
  const picked = new Set(ALWAYS);
  for (const s of suites) if (s.class === "N" && (s.medianS || 0) < CHEAP_SECONDS) picked.add(s.name);
  for (const file of changed) for (const [re, names] of RULES) if (re.test(file)) names.forEach((n) => picked.add(n));
  for (const name of selected) picked.add(name);
  const known = [...picked].filter((n) => byName.has(n));
  const unknown = [...picked].filter((n) => !byName.has(n));
  const run = known.filter((n) => withBrowser || (byName.get(n).class === "N" && !usesBrowser(byName.get(n))));
  const left = known.filter((n) => !run.includes(n));
  return { run, left, unknown };
}

export function launchesBrowser(suite, root = ROOT) {
  return (suite.files || []).some((f) => {
    try { return /lib\/browser\.mjs|from "playwright"/.test(fs.readFileSync(path.join(root, "tests", f), "utf8")); } catch { return false; }
  });
}

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);

function selection(base, ...extra) {
  const out = execFileSync("node", ["run.mjs", "--affected", base, "--affected-worktree", "--affected-list", ...extra], { cwd: TESTS, encoding: "utf8" }).trim();
  const lines = out.split("\n");
  return { partial: lines[0].startsWith("partial:"), head: lines[0], names: lines.slice(1).join(" ").split(/[\s,]+/).filter(Boolean) };
}

export function main(argv) {
  const opts = parseArgs(argv);
  const suites = fs.readdirSync(path.join(TESTS, "suites")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(TESTS, "suites", f), "utf8")));
  const changed = [...new Set([...git("diff", "--name-only", `${opts.base}...HEAD`), ...git("diff", "--name-only"), ...git("ls-files", "--others", "--exclude-standard")])];
  let selected = [];
  let why = "";
  try {
    const first = selection(opts.base);
    if (first.partial) selected = first.names;
    else {
      const reach = selection(opts.base, "--affected-reach");
      if (reach.partial) {
        selected = reach.names;
        why = `wide change (${first.head.replace(/^full:\s*/, "")}): the ${selected.length} suites it reaches`;
      } else {
        selected = opts.all ? suites.map((s) => s.name) : [];
        why = `${reach.head.replace(/^full:\s*/, "")}: ${opts.all ? "every suite" : "the cheap set only, CI runs the rest (--all runs every suite)"}`;
      }
    }
  } catch (error) {
    selected = opts.all ? suites.map((s) => s.name) : [];
    why = "the selection failed, so only the cheap set runs: " + String(error && error.message ? error.message : error).split("\n")[0];
  }
  const { run, left, unknown } = plan({ suites, changed, selected, withBrowser: opts.withBrowser, usesBrowser: launchesBrowser });
  if (why) console.log(why);
  if (unknown.length) console.error(`not in the registry, skipped: ${unknown.join(", ")}`);
  console.log(`${changed.length} changed files against ${opts.base}; running ${run.length} suites${left.length ? `, leaving ${left.length} browser or server suites to CI (--with-browser runs them)` : ""}`);
  if (left.length) console.log(`left to CI: ${left.join(" ")}`);
  if (opts.list) {
    console.log(run.join(" "));
    return 0;
  }
  const env = { ...process.env };
  env.FLOWS_EMIT_DIR = env.FLOWS_EMIT_DIR || emitDirFor(ROOT);
  if (!env.NODE_PATH && fs.existsSync(path.join(TESTS, "node_modules", "axe-core"))) env.NODE_PATH = path.join(TESTS, "node_modules");
  const started = Date.now();
  const result = spawnSync("node", ["run.mjs", "--only", run.join(","), "--jobs", String(opts.jobs), ...(opts.noCache ? [] : ["--reuse"])], { cwd: TESTS, env, stdio: "inherit" });
  console.log(`\nprepush: ${run.length} suites in ${Math.round((Date.now() - started) / 1000)} s, ${result.status === 0 ? "all passed" : "FAILED"}`);
  return result.status === 0 ? 0 : 1;
}

if (import.meta.url.startsWith("file:") && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
