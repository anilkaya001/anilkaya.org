import { spawn } from "node:child_process";
import { readFileSync, appendFileSync, readdirSync, writeFileSync, rmSync, statSync } from "node:fs";
import { constants, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readQuarantine, recordedFor, todayUtc } from "./lib/quarantine.mjs";
import { SUITES_DIR, FIELD_ORDER, formatSuite, walkImports, entriesOf, LAUNCHER, ROOT as REPO_ROOT } from "./lib/suite-registry.mjs";
import { changedFiles, selectAffected, describeSelection, rootOf, versionOnlyFile } from "./lib/affected.mjs";
import { cachePath, keyOf, load as loadCache, lookup, record } from "./lib/result-cache.mjs";
import { foldMedians, planMedians } from "./lib/ci-medians.mjs";
export { SUITES_DIR, formatSuite };

export const DEFAULT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const TIMEOUT_FLOOR_S = 300;
export const TIMEOUT_MEDIAN_FACTOR = 3;
export const SLOW_FACTOR = 2;
export const SLOW_MARGIN_S = 30;
export const KILL_GRACE_MS = 2000;
export const REPEAT_WINDOW_MS = 500;
export const MAX_TIMER_MS = 2 ** 31 - 1;
export const FORWARDED_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];
export const TAIL_LINES = 40;
export const TAIL_LINE_CHARS = 400;
export const SUMMARY_TAIL_BUDGET = 512 * 1024;
export const CHROMIUM_SETUP_S = 24;
export const MAX_SHARDS = 32;
export const CI_SHARDS = 24;
export const CI_JOBS = 2;
export const SHARD_BALANCE = 1.3;
export const MAX_JOBS = 8;
export const PARALLEL_TIMEOUT_FACTOR = 1.5;
const CLASSES = new Set(["N", "C", "W"]);
const GROUPS = new Set(["fast", "shard"]);

export class UsageError extends Error {}

export function parseArgs(argv) {
  const opts = { dir: DEFAULT_DIR, bail: false, only: null, timeoutScale: 1, jobs: 1, shard: null, group: null, needsBrowser: false, repin: false, medians: null, affected: null, affectedList: false, affectedReach: false, affectedWorktree: false };
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    const eqAt = raw.indexOf("=");
    const flag = eqAt > 0 ? raw.slice(0, eqAt) : raw;
    const value = () => {
      if (eqAt > 0) return raw.slice(eqAt + 1);
      if (i + 1 >= argv.length) throw new UsageError(`${flag} needs a value`);
      return argv[++i];
    };
    if (flag === "--bail") opts.bail = true;
    else if (flag === "--dir") opts.dir = path.resolve(value());
    else if (flag === "--only") opts.only = value().split(",").map((s) => s.trim()).filter(Boolean);
    else if (flag === "--timeout-scale") {
      const n = Number(value());
      if (!Number.isFinite(n) || n <= 0) throw new UsageError("--timeout-scale needs a positive number");
      opts.timeoutScale = n;
    } else if (flag === "--jobs") {
      const v = value();
      if (!/^[1-9]\d*$/.test(v) || Number(v) > MAX_JOBS) throw new UsageError(`--jobs needs a whole number from 1 to ${MAX_JOBS}, not ${JSON.stringify(v)}`);
      opts.jobs = Number(v);
    } else if (flag === "--shard") {
      const v = value();
      const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(v);
      if (!m || Number(m[1]) > Number(m[2]) || Number(m[2]) > MAX_SHARDS) throw new UsageError(`--shard needs i/n with 1 <= i <= n <= ${MAX_SHARDS}, not ${JSON.stringify(v)}`);
      opts.shard = { index: Number(m[1]), count: Number(m[2]) };
    } else if (flag === "--group") {
      const v = value();
      if (!GROUPS.has(v)) throw new UsageError(`--group is fast or shard, not ${JSON.stringify(v)}`);
      opts.group = v;
    } else if (flag === "--needs-browser") opts.needsBrowser = true;
    else if (flag === "--repin") opts.repin = true;
    else if (flag === "--medians") {
      const v = value();
      if (!v || v.startsWith("-")) throw new UsageError(`--medians needs a directory or a file of CI shard logs, not ${JSON.stringify(v)}`);
      opts.medians = [...(opts.medians || []), path.resolve(v)];
    }
    else if (flag === "--affected") {
      const v = value();
      if (!v || v.startsWith("-")) throw new UsageError(`--affected needs a base ref, not ${JSON.stringify(v)}`);
      opts.affected = v;
    } else if (flag === "--affected-list") opts.affectedList = true;
    else if (flag === "--affected-reach") opts.affectedReach = true;
    else if (flag === "--affected-worktree") opts.affectedWorktree = true;
    else if (flag === "--reuse") opts.reuse = true;
    else throw new UsageError(`unknown argument ${raw}`);
  }
  if (opts.affectedList && !opts.affected) throw new UsageError("--affected-list needs --affected <base-ref>");
  if (opts.affectedWorktree && !opts.affected) throw new UsageError("--affected-worktree adds the uncommitted files to what --affected reads, so it needs --affected <base-ref>");
  if (opts.affectedReach && !opts.affectedList) throw new UsageError("--affected-reach widens what --affected-list prints, so it needs --affected-list");
  if (opts.affected && (opts.only || opts.repin)) throw new UsageError("--affected selects suites itself, so it takes no --only and no --repin");
  if (opts.repin && (opts.only || opts.shard || opts.group || opts.needsBrowser)) throw new UsageError("--repin rewrites the pins and takes no other selection");
  if (opts.medians && (opts.only || opts.shard || opts.group || opts.needsBrowser || opts.repin || opts.affected)) throw new UsageError("--medians rewrites the medians and takes no other selection; repin in a second command");
  if (opts.only && (opts.shard || opts.group)) throw new UsageError("--only names its suites itself, so it takes no --shard or --group");
  if (opts.shard && opts.group === "fast") throw new UsageError("--shard splits the shard group, so it cannot run with --group fast");
  return opts;
}

export const runsAlone = (suite) => suite.timing === true || suite.class === "W";

export function timeoutFor(suite, scale = 1) {
  const base = Number.isFinite(suite.timeoutS) && suite.timeoutS > 0
    ? suite.timeoutS
    : Math.max(TIMEOUT_FLOOR_S, Math.ceil(TIMEOUT_MEDIAN_FACTOR * (suite.medianS || 0)));
  return base * scale;
}

export function overMedian(suite, seconds) {
  const median = suite.medianS;
  return Number.isFinite(median) && median > 0 && Number.isFinite(seconds) && seconds > SLOW_FACTOR * median && seconds > median + SLOW_MARGIN_S;
}

export function timerDelayMs(limitS) {
  return Math.min(Math.max(0, limitS * 1000), MAX_TIMER_MS);
}

export function exitCodeFor(signal) {
  const n = constants.signals[signal];
  return Number.isInteger(n) ? 128 + n : 1;
}

export function readSuiteFiles(dir = DEFAULT_DIR) {
  const root = path.join(dir, SUITES_DIR);
  let names;
  try { names = readdirSync(root).filter((n) => n.endsWith(".json")).sort(); } catch { names = []; }
  const entries = [];
  const problems = [];
  for (const file of names) {
    let entry;
    try { entry = JSON.parse(readFileSync(path.join(root, file), "utf8")); } catch (err) { problems.push(`${SUITES_DIR}/${file}: not valid JSON (${err.message})`); continue; }
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) { problems.push(`${SUITES_DIR}/${file}: not a suite object`); continue; }
    if (entry.name !== file.slice(0, -5)) { problems.push(`${SUITES_DIR}/${file}: holds suite ${JSON.stringify(entry.name)}, and a file is named for the one suite it registers`); continue; }
    entries.push({ file, entry });
  }
  return { entries, problems };
}

export function loadManifest(dir = DEFAULT_DIR) {
  const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
  const scripts = pkg.scripts || {};
  const { entries, problems } = readSuiteFiles(dir);
  if (!entries.length && !problems.length) problems.push(`${SUITES_DIR}/ has no suites`);
  const suites = [];
  const seen = new Set();
  const rank = (s) => (s.group === "fast" ? 0 : 1);
  entries.sort((a, b) => rank(a.entry) - rank(b.entry) || (a.entry.name < b.entry.name ? -1 : a.entry.name > b.entry.name ? 1 : 0));
  for (const { entry: s } of entries) {
    if (typeof s.name !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(s.name)) { problems.push(`${SUITES_DIR}: bad suite name ${JSON.stringify(s.name)}`); continue; }
    seen.add(s.name);
    const hasScript = typeof scripts[`test:${s.name}`] === "string";
    const hasCommand = typeof s.command === "string" && s.command.trim() !== "";
    if (s.command !== undefined && !hasCommand) problems.push(`${SUITES_DIR}: ${s.name} has an empty command`);
    if (hasScript && s.command !== undefined) problems.push(`${SUITES_DIR}: ${s.name} has both a command and a test:${s.name} script in package.json, so it has two commands`);
    if (!hasScript && !hasCommand) problems.push(`${SUITES_DIR}: ${s.name} has neither a command nor a test:${s.name} script in package.json`);
    if (s.group !== undefined && !GROUPS.has(s.group)) problems.push(`${SUITES_DIR}: ${s.name} has group ${JSON.stringify(s.group)}, not fast or shard`);
    if (s.class !== undefined && !CLASSES.has(s.class)) problems.push(`${SUITES_DIR}: ${s.name} has class ${JSON.stringify(s.class)}, not N, C or W`);
    if (s.medianS !== undefined && s.medianS !== null && !(Number.isFinite(s.medianS) && s.medianS >= 0)) problems.push(`${SUITES_DIR}: ${s.name} has a bad medianS`);
    if (s.setupS !== undefined && !(Number.isFinite(s.setupS) && s.setupS > 0)) problems.push(`${SUITES_DIR}: ${s.name} has a setupS that is not a positive number of seconds`);
    if (s.timeoutS !== undefined && !(Number.isFinite(s.timeoutS) && s.timeoutS > 0)) problems.push(`${SUITES_DIR}: ${s.name} has a bad timeoutS`);
    if (s.shard !== undefined && !(Number.isInteger(s.shard) && s.shard >= 1 && s.shard <= CI_SHARDS)) problems.push(`${SUITES_DIR}: ${s.name} pins shard ${JSON.stringify(s.shard)}, not an integer from 1 to ${CI_SHARDS}`);
    if (s.timing !== undefined && typeof s.timing !== "boolean") problems.push(`${SUITES_DIR}: ${s.name} has a timing flag that is not true or false`);
    if (s.timing === true && s.class !== "N") problems.push(`${SUITES_DIR}: ${s.name} is tagged timing but is class ${JSON.stringify(s.class)}; only Node suites are retried, never one that drives Chromium or workerd`);
    if (s.files !== undefined && !(Array.isArray(s.files) && s.files.length && s.files.every((f) => typeof f === "string" && f))) problems.push(`${SUITES_DIR}: ${s.name} has a bad files list`);
    if (s.covers !== undefined && !(Array.isArray(s.covers) && s.covers.every((c) => typeof c === "string" && c))) problems.push(`${SUITES_DIR}: ${s.name} has a bad covers list`);
    suites.push({ ...s, script: `test:${s.name}`, command: hasScript ? scripts[`test:${s.name}`] : s.command });
  }
  for (const key of Object.keys(scripts)) {
    if (key.startsWith("test:") && !seen.has(key.slice(5))) problems.push(`package.json: ${key} is not in ${SUITES_DIR}/, so the runner would never run it`);
  }
  if (problems.length) throw new UsageError(problems.join("\n"));
  return suites;
}

export function selectSuites(suites, only) {
  if (!only) return suites;
  if (!only.length) throw new UsageError("--only names no suite, and a run of no suite proves nothing");
  const names = new Set(suites.map((s) => s.name));
  const unknown = only.filter((n) => !names.has(n));
  if (unknown.length) throw new UsageError(`--only names unknown suites: ${unknown.join(", ")}`);
  const want = new Set(only);
  return suites.filter((s) => want.has(s.name));
}

export const groupOf = (suite) => suite.group || "shard";

export const retryAllowed = (suite, env = process.env) => env.CI === "true" && suite.timing === true && suite.class === "N";

const launchesBrowser = (s) => Array.isArray(s.files) && walkImports(REPO_ROOT, entriesOf(s.files)).files.has(LAUNCHER);

export const needsBrowser = (suites) => suites.some((s) => s.class !== "N" || launchesBrowser(s));

const suiteCost = (s) => s.medianS || 0;
const suiteSetup = (s) => (Number.isFinite(s.setupS) && s.setupS > 0 ? s.setupS : 0);

export function shardWall(shard, jobs = CI_JOBS) {
  const lanes = Array.from({ length: Math.max(1, jobs) }, () => 0);
  let alone = 0;
  for (const s of shard) {
    if (runsAlone(s)) { alone += suiteCost(s); continue; }
    let k = 0;
    for (let i = 1; i < lanes.length; i++) if (lanes[i] < lanes[k]) k = i;
    lanes[k] += suiteCost(s);
  }
  return Math.max(...lanes) + alone + (shard.some((s) => s.class !== "N") ? CHROMIUM_SETUP_S : 0) + shard.reduce((t, s) => t + suiteSetup(s), 0);
}

export function packShards(suites, count, honourPins = count === CI_SHARDS, jobs = CI_JOBS) {
  const order = new Map(suites.map((s, i) => [s.name, i]));
  const sharded = suites.filter((s) => groupOf(s) === "shard");
  const bins = Array.from({ length: count }, () => []);
  const inOrder = (list) => list.slice().sort((a, b) => order.get(a.name) - order.get(b.name));
  const isPinned = (s) => honourPins && Number.isInteger(s.shard) && s.shard >= 1 && s.shard <= count;
  for (const s of sharded.filter(isPinned)) bins[s.shard - 1].push(s);
  const free = sharded.filter((s) => !isPinned(s)).sort((a, b) => suiteCost(b) - suiteCost(a) || order.get(a.name) - order.get(b.name));
  for (const s of free) {
    let best = -1, wall = Infinity, sum = Infinity;
    for (let k = 0; k < count; k++) {
      const w = shardWall(inOrder([...bins[k], s]), jobs);
      const t = bins[k].reduce((a, x) => a + suiteCost(x), 0);
      if (w < wall || (w === wall && t < sum)) { best = k; wall = w; sum = t; }
    }
    bins[best].push(s);
  }
  return bins.map(inOrder);
}

export function shardBalance(shards, tolerance = SHARD_BALANCE, jobs = CI_JOBS) {
  const loads = shards.map((sh) => shardWall(sh, jobs));
  const heaviest = Math.max(...loads);
  const lightest = Math.min(...loads);
  return { loads, heaviest, lightest, ratio: lightest > 0 ? heaviest / lightest : Infinity, tolerance, within: heaviest <= lightest * tolerance };
}

const logFilesOf = (target) => {
  let stat;
  try { stat = statSync(target); } catch { throw new UsageError(`--medians: ${target} does not exist`); }
  if (!stat.isDirectory()) return [target];
  return readdirSync(target).filter((n) => n.endsWith(".log") || n.endsWith(".txt")).sort().map((n) => path.join(target, n));
};

export function remedian(dir, targets) {
  const { entries, problems } = readSuiteFiles(dir);
  if (problems.length) throw new UsageError(problems.join("\n"));
  const files = targets.flatMap(logFilesOf);
  if (!files.length) throw new UsageError("--medians: no .log or .txt file to read");
  const medians = foldMedians(files.map((f) => readFileSync(f, "utf8")));
  if (!medians.size) throw new UsageError(`--medians: no result table with a passed suite in ${files.length} file${files.length === 1 ? "" : "s"}`);
  const plan = planMedians(entries.map((e) => e.entry), medians, { floorS: TIMEOUT_FLOOR_S, factor: TIMEOUT_MEDIAN_FACTOR });
  const next = new Map();
  for (const change of plan.changes) next.set(change.name, { medianS: change.to });
  for (const change of plan.timeouts) next.set(change.name, { ...next.get(change.name), timeoutS: change.to });
  for (const [name, fields] of next) {
    const { file, entry } = entries.find((e) => e.entry.name === name);
    writeFileSync(path.join(dir, SUITES_DIR, file), formatSuite({ ...entry, ...fields }));
  }
  return { ...plan, files: files.length, measured: medians.size };
}

export function seatBrowsers(bins) {
  const out = bins.map((b) => b.slice()), browsers = (b) => b.filter((s) => needsBrowser([s]));
  for (const bare of out.filter((b) => !needsBrowser(b))) {
    const spare = out.filter((b) => browsers(b).length > 1).flatMap((b) => browsers(b).map((s) => ({ b, s }))).sort((x, y) => (x.s.medianS || 0) - (y.s.medianS || 0) || (x.s.name < y.s.name ? -1 : 1))[0];
    if (!spare) break;
    spare.b.splice(spare.b.indexOf(spare.s), 1);
    bare.push(spare.s);
  }
  return out;
}

export function repin(dir = DEFAULT_DIR) {
  const { entries, problems } = readSuiteFiles(dir);
  if (problems.length) throw new UsageError(problems.join("\n"));
  const suites = entries.map((e) => e.entry);
  const bins = seatBrowsers(packShards(suites, CI_SHARDS, false));
  const changed = [];
  bins.forEach((sh, i) => {
    for (const s of sh) {
      if (s.shard === i + 1) continue;
      writeFileSync(path.join(dir, SUITES_DIR, `${s.name}.json`), formatSuite({ ...s, shard: i + 1 }));
      changed.push(s.name);
    }
  });
  for (const e of entries) {
    if (groupOf(e.entry) !== "shard" && e.entry.shard !== undefined) {
      const { shard, ...rest } = e.entry;
      writeFileSync(path.join(dir, SUITES_DIR, e.file), formatSuite(rest));
      changed.push(e.entry.name);
    }
  }
  return changed;
}

export function chooseSuites(suites, opts, affected = null) {
  if (opts.only) return selectSuites(suites, opts.only);
  if (!opts.shard && !opts.group) return affected ? suites.filter((s) => affected.has(s.name)) : suites;
  const chosen = opts.shard
    ? packShards(suites, opts.shard.count)[opts.shard.index - 1]
    : suites.filter((s) => groupOf(s) === opts.group);
  if (affected) return chosen.filter((s) => affected.has(s.name));
  if (!chosen.length) throw new UsageError(`${opts.shard ? `shard ${opts.shard.index}/${opts.shard.count}` : `group ${opts.group}`} holds no suite, and a run of no suite proves nothing`);
  return chosen;
}

export function runLabel(opts) {
  if (opts.shard) return `shard ${opts.shard.index}/${opts.shard.count}`;
  return opts.group || null;
}

const COUNT_LINE = /^\s*(?:✓\s*)?[A-Za-z0-9][\w.-]*:\s*([\d,]+)\s+(?:assertions|checks)\b/gm;
const ANSI = /\u001b\[[0-9;?]*[ -\/]*[@-~]/g;

export function countAssertions(text) {
  let total = 0;
  let found = false;
  for (const m of text.matchAll(COUNT_LINE)) {
    total += Number(m[1].replace(/,/g, ""));
    found = true;
  }
  return found ? total : null;
}

export function capLine(line) {
  return line.length > TAIL_LINE_CHARS ? line.slice(0, TAIL_LINE_CHARS) + "…" : line;
}

export function tailCollector() {
  const tail = [];
  const partial = { stdout: "", stderr: "" };
  let assertions = null;
  const keep = (line) => {
    const clean = capLine(line.replace(ANSI, ""));
    const n = countAssertions(clean);
    if (n != null) assertions = (assertions || 0) + n;
    tail.push(clean);
    if (tail.length > TAIL_LINES) tail.shift();
  };
  return {
    take(name, text) {
      const lines = (partial[name] + text).split("\n");
      partial[name] = lines.pop().slice(0, TAIL_LINE_CHARS + 1);
      for (const line of lines) keep(line);
    },
    note: keep,
    end() {
      for (const name of ["stdout", "stderr"]) if (partial[name]) keep(partial[name]);
      partial.stdout = partial.stderr = "";
    },
    pending: () => partial.stdout.length + partial.stderr.length,
    get tail() { return tail.slice(); },
    get assertions() { return assertions; },
  };
}

function killGroup(child, signal) {
  if (!child.pid) return;
  try { process.kill(-child.pid, signal); } catch {}
}

const running = new Set();
let interruptedBy = null;
let interruptedAt = 0;

export function interrupt(signal, now = Date.now()) {
  if (!interruptedBy) {
    interruptedBy = signal;
    interruptedAt = now;
    for (const handle of running) handle.stop(signal, "interrupt");
    return "forward";
  }
  if (now - interruptedAt < REPEAT_WINDOW_MS) return "repeat";
  for (const handle of running) handle.stop("SIGKILL", "interrupt");
  return "kill";
}

function runSuite(suite, dir, scale, out, extraEnv = {}) {
  return new Promise((resolve) => {
    const started = process.hrtime.bigint();
    const env = { ...process.env, ...extraEnv, PATH: [path.join(dir, "node_modules", ".bin"), process.env.PATH || ""].join(path.delimiter) };
    const child = spawn("/bin/sh", ["-c", suite.command], { cwd: dir, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    const lines = tailCollector();
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    const take = (name, text) => {
      (name === "stdout" ? out.stdout : out.stderr).write(text);
      lines.take(name, text);
    };
    child.stdout.on("data", (c) => take("stdout", c));
    child.stderr.on("data", (c) => take("stderr", c));
    const limitS = timeoutFor(suite, scale);
    let stopping = null;
    let timedOut = false;
    let held = false;
    let exit = null;
    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
    const cutStreams = () => {
      if (exit) held = true;
      child.stdout.destroy();
      child.stderr.destroy();
    };
    const stop = (signal, why) => {
      if (why === "interrupt" || !stopping) stopping = why;
      if (exit) { cutStreams(); return; }
      killGroup(child, signal);
      if (signal === "SIGKILL") { later(cutStreams, KILL_GRACE_MS); return; }
      later(() => {
        killGroup(child, "SIGKILL");
        later(cutStreams, KILL_GRACE_MS);
      }, KILL_GRACE_MS);
    };
    const handle = { stop };
    running.add(handle);
    later(() => {
      if (stopping) return;
      timedOut = true;
      stop("SIGTERM", "timeout");
    }, timerDelayMs(limitS));
    child.on("error", (err) => { exit = exit || { code: null, signal: null, error: err.message }; });
    child.on("exit", (code, signal) => {
      exit = { code, signal };
      if (!stopping) killGroup(child, "SIGKILL");
    });
    child.on("close", (code, signal) => {
      for (const t of timers) clearTimeout(t);
      timers.clear();
      killGroup(child, "SIGKILL");
      running.delete(handle);
      lines.end();
      const e = exit || { code, signal };
      if (held) lines.note(`run.mjs: the suite had exited (${e.signal || `exit ${e.code}`}) but a process outside its group still held its output open, so the output was cut`);
      const seconds = Number(process.hrtime.bigint() - started) / 1e9;
      const interrupted = stopping === "interrupt" ? interruptedBy : null;
      const status = interrupted ? "fail" : timedOut ? "timeout" : e.code === 0 ? "pass" : "fail";
      resolve({
        name: suite.name,
        status,
        code: e.code,
        signal: e.signal,
        error: interrupted ? `interrupted by ${interrupted}` : e.error || null,
        seconds,
        limitS,
        assertions: lines.assertions,
        tail: status === "pass" ? [] : lines.tail,
      });
    });
    if (interruptedBy) stop(interruptedBy, "interrupt");
  });
}

function fmtSeconds(s) {
  return s == null ? "" : s.toFixed(1);
}

function resultWord(r) {
  if (r.status === "pass" && r.flaky) return "passed on retry (FLAKY)";
  if (r.status === "pass") return "passed";
  if (r.status === "timeout") return `timed out at ${r.limitS} s`;
  if (r.status === "skipped") return "not run";
  const twice = r.retried ? ", twice" : "";
  if (r.error) return `failed (${r.error}${twice})`;
  return r.signal ? `failed (${r.signal}${twice})` : `failed (exit ${r.code}${twice})`;
}

export function tally(results) {
  const t = { total: results.length, pass: 0, fail: 0, timeout: 0, skipped: 0, flaky: 0, assertions: 0 };
  for (const r of results) {
    t[r.status]++;
    if (r.flaky) t.flaky++;
    if (r.assertions) t.assertions += r.assertions;
  }
  return t;
}

export function textTable(results, wallS) {
  const rows = results.map((r, i) => [String(i + 1), r.name, resultWord(r), fmtSeconds(r.seconds), r.assertions == null ? "" : String(r.assertions)]);
  const head = ["#", "suite", "result", "seconds", "assertions"];
  const widths = head.map((h, c) => Math.max(h.length, ...rows.map((r) => r[c].length)));
  const line = (cells) => cells.map((v, c) => (c === 0 || c >= 3 ? v.padStart(widths[c]) : v.padEnd(widths[c]))).join("  ").trimEnd();
  const t = tally(results);
  return [
    line(head),
    line(widths.map((w) => "-".repeat(w))),
    ...rows.map(line),
    "",
    `${t.total} suites: ${t.pass} passed${t.flaky ? ` (${t.flaky} FLAKY)` : ""}, ${t.fail} failed, ${t.timeout} timed out, ${t.skipped} not run; ${t.assertions} assertions; ${fmtSeconds(wallS)} s`,
  ].join("\n");
}

function fence(lines) {
  const text = lines.join("\n");
  let n = 3;
  for (const m of text.matchAll(/`+/g)) n = Math.max(n, m[0].length + 1);
  const f = "`".repeat(n);
  return `${f}text\n${text}\n${f}`;
}

function budgetTail(lines, budget) {
  const kept = [];
  let bytes = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const size = Buffer.byteLength(lines[i], "utf8") + 1;
    if (bytes + size > budget) break;
    kept.unshift(lines[i]);
    bytes += size;
  }
  return kept;
}

export function markdownSummary(results, wallS, { interrupted = null, label = null } = {}) {
  const t = tally(results);
  const icon = { pass: "✅", fail: "❌", timeout: "⏱️", skipped: "⏭️" };
  const mark = (r) => (r.status === "pass" && r.flaky ? "⚠️" : icon[r.status]);
  const out = [
    `### Regression suites${label ? `, ${label}` : ""}: ${t.fail + t.timeout ? `${t.fail + t.timeout} of ${t.total} failed` : `all ${t.pass} passed${t.flaky ? `, ${t.flaky} of them FLAKY` : ""}`}${interrupted ? ` (run interrupted by ${interrupted})` : ""}`,
    "",
    `${t.pass} passed${t.flaky ? ` (${t.flaky} FLAKY)` : ""}, ${t.fail} failed, ${t.timeout} timed out, ${t.skipped} not run; ${t.assertions} assertions; ${fmtSeconds(wallS)} s.`,
    "",
    "| # | Suite | Result | Seconds | Assertions |",
    "|---:|---|---|---:|---:|",
    ...results.map((r, i) => `| ${i + 1} | \`${r.name}\` | ${mark(r)} ${resultWord(r)} | ${fmtSeconds(r.seconds)} | ${r.assertions == null ? "" : r.assertions} |`),
  ];
  const failed = results.filter((r) => r.status === "fail" || r.status === "timeout");
  const flaky = results.filter((r) => r.flaky);
  const share = failed.length + flaky.length ? Math.floor(SUMMARY_TAIL_BUDGET / (failed.length + flaky.length)) : 0;
  for (const r of flaky) {
    const lines = budgetTail(r.flaky.first.tail.map(capLine), share);
    const status = r.flaky.recorded
      ? `recorded in tests/quarantine.json until ${r.flaky.recorded}`
      : "NOT RECORDED: add a tests/quarantine.json entry (suite, assertion, firstSeen, expires within 7 days, issue) or fix the test";
    out.push("", `<details><summary><code>${r.name}</code>: FLAKY, failed once and passed on retry; ${status}; first attempt, last ${lines.length} lines</summary>`, "", fence(lines), "", "</details>");
  }
  for (const r of failed) {
    const lines = budgetTail(r.tail.map(capLine), share);
    const cut = lines.length < r.tail.length ? ` (${r.tail.length - lines.length} earlier lines left out to keep the summary small)` : "";
    out.push("", `<details><summary><code>${r.name}</code>: ${resultWord(r)}, last ${lines.length} lines${cut}</summary>`, "", fence(lines), "", "</details>");
  }
  return out.join("\n") + "\n";
}

export async function main(argv, io = { stdout: process.stdout, stderr: process.stderr }, env = process.env) {
  let opts;
  let suites;
  let quarantine = [];
  let reuse = null;
  try {
    opts = parseArgs(argv);
    if (opts.medians) {
      const r = remedian(opts.dir, opts.medians);
      const moved = r.changes.slice().sort((a, b) => Math.abs((b.to || 0) - (b.from || 0)) - Math.abs((a.to || 0) - (a.from || 0))).slice(0, 12);
      io.stdout.write(`medians: ${r.measured} suites measured in ${r.files} log file${r.files === 1 ? "" : "s"}, ${r.changes.length} changed`
        + (moved.length ? `; largest: ${moved.map((c) => `${c.name} ${c.from ?? "none"} to ${c.to}`).join(", ")}` : "") + "\n");
      if (r.timeouts.length) io.stdout.write(`medians: ${r.timeouts.length} stated timeout${r.timeouts.length === 1 ? "" : "s"} raised to at least ${TIMEOUT_MEDIAN_FACTOR} medians: ${r.timeouts.map((c) => `${c.name} ${c.from} to ${c.to}`).join(", ")}\n`);
      if (r.unmeasured.length) io.stdout.write(`medians: ${r.unmeasured.length} registered suite${r.unmeasured.length === 1 ? " kept as it was" : "s kept as they were"}, with no passed row in the logs: ${r.unmeasured.join(", ")}\n`);
      if (r.unknown.length) io.stdout.write(`medians: ${r.unknown.length} row${r.unknown.length === 1 ? "" : "s"} for suites that are not registered here: ${r.unknown.join(", ")}\n`);
      io.stdout.write("medians: now run node run.mjs --repin and commit both\n");
      return 0;
    }
    if (opts.repin) {
      const changed = repin(opts.dir);
      io.stdout.write(changed.length ? `repinned ${changed.length} suites to the ${CI_SHARDS}-shard packing: ${changed.join(", ")}\n` : `every pin already equals the ${CI_SHARDS}-shard packing\n`);
      return 0;
    }
    const all = loadManifest(opts.dir);
    let affected = null;
    if (opts.affected) {
      const sel = selectAffected({ root: rootOf(opts.dir), suites: all, changed: changedFiles(rootOf(opts.dir), opts.affected, undefined, { worktree: opts.affectedWorktree }), versionOnly: (file) => versionOnlyFile(rootOf(opts.dir), opts.affected, file, undefined, { worktree: opts.affectedWorktree }), ...(opts.affectedReach ? { fanOut: 1 } : {}) });
      if (opts.affectedList) {
        io.stdout.write(describeSelection(sel, all).join("\n") + "\n");
        return 0;
      }
      (opts.needsBrowser ? io.stderr : io.stdout).write(`run.mjs: ${describeSelection(sel, all)[0]}\n`);
      affected = sel.full ? null : sel.names;
    }
    suites = chooseSuites(all, opts, affected);
    if (opts.reuse) {
      const root = rootOf(opts.dir);
      reuse = { file: cachePath(root), keys: new Map(), reused: [] };
      reuse.table = loadCache(reuse.file);
      suites = suites.filter((s) => {
        const key = keyOf(root, s, { env });
        reuse.keys.set(s.name, key);
        if (!lookup(reuse.table, s, key)) return true;
        reuse.reused.push(s.name);
        return false;
      });
      if (reuse.reused.length) io.stdout.write(`run.mjs: reused, not run (green on these exact inputs): ${reuse.reused.join(" ")}\n`);
    }
    const q = readQuarantine(opts.dir);
    if (q.problems.length) throw new UsageError(q.problems.join("\n"));
    quarantine = q.entries;
  } catch (err) {
    if (!(err instanceof UsageError)) throw err;
    io.stderr.write(`run.mjs: ${err.message}\n`);
    return 2;
  }
  if (opts.needsBrowser) {
    io.stdout.write(`${needsBrowser(suites)}\n`);
    return 0;
  }
  if (reuse && !suites.length) {
    io.stdout.write(`run.mjs: ${reuse.reused.length} suites reused, none run\n`);
    return 0;
  }
  const started = process.hrtime.bigint();
  let results = [];
  let stop = false;
  const emitDir = env.FLOWS_EMIT_DIR || path.join(tmpdir(), `flows-emit-run-${process.pid}-${Date.now()}`);
  const ownsEmit = !env.FLOWS_EMIT_DIR;
  const side = opts.jobs > 1;
  const scale = opts.timeoutScale * (side ? PARALLEL_TIMEOUT_FACTOR : 1);
  const skipped = (suite) => ({ name: suite.name, status: "skipped", seconds: null, assertions: null, tail: [] });
  const one = async (suite, out, alone) => {
    out.stdout.write(`\n> ${suite.script}\n> ${suite.command}\n\n`);
    let r = await runSuite(suite, opts.dir, scale, out, { FLOWS_EMIT_DIR: emitDir });
    if (r.status === "fail" && !interruptedBy && retryAllowed(suite, env)) {
      out.stderr.write(`\n↻ ${suite.script} failed after ${fmtSeconds(r.seconds)} s; it is tagged timing, so it runs once more (a second failure is a failure)\n`);
      out.stdout.write(`\n> ${suite.script} (retry)\n> ${suite.command}\n\n`);
      const first = r;
      r = await runSuite(suite, opts.dir, scale, out, { FLOWS_EMIT_DIR: emitDir });
      if (r.status === "pass") {
        const hit = recordedFor(quarantine, suite.name, todayUtc());
        r = { ...r, flaky: { first: { seconds: first.seconds, code: first.code, signal: first.signal, tail: first.tail, assertions: first.assertions }, recorded: hit ? hit.expires : null } };
        out.stderr.write(`\n⚠ FLAKY ${suite.script}: failed once, passed on retry; ${hit ? `recorded in tests/quarantine.json until ${hit.expires}` : "NOT RECORDED in tests/quarantine.json (suite, assertion, firstSeen, expires within 7 days, issue)"}\n`);
        if (env.GITHUB_ACTIONS) out.stdout.write(`::warning title=FLAKY ${suite.name}::${suite.script} failed once and passed on retry; ${hit ? `recorded until ${hit.expires}` : "add a tests/quarantine.json entry or fix the test"}\n`);
      } else {
        r = { ...r, retried: true };
      }
    }
    if (alone && r.status === "pass" && overMedian(suite, r.seconds)) {
      out.stderr.write(`\n⏱ ${suite.script} took ${fmtSeconds(r.seconds)} s against a medianS of ${suite.medianS}; refresh tests/suites/${suite.name}.json before the ${TIMEOUT_MEDIAN_FACTOR}x timeout catches it\n`);
      if (env.GITHUB_ACTIONS) out.stdout.write(`::warning title=SLOW ${suite.name}::${suite.script} took ${fmtSeconds(r.seconds)} s against a medianS of ${suite.medianS}; refresh tests/suites/${suite.name}.json\n`);
    }
    if (reuse && r.status === "pass" && !r.flaky && reuse.keys.has(suite.name)) reuse.table = record(reuse.file, reuse.table, suite, reuse.keys.get(suite.name), {});
    if (r.status !== "pass") {
      out.stderr.write(`\n✗ ${suite.script} ${resultWord(r)} after ${fmtSeconds(r.seconds)} s\n`);
      if (opts.bail) stop = true;
    }
    return r;
  };
  try {
    if (!side) {
      for (const suite of suites) results.push(stop || interruptedBy ? skipped(suite) : await one(suite, io, true));
    } else {
      const done = new Map();
      const pool = suites.filter((s) => !runsAlone(s)), alone = suites.filter(runsAlone);
      let next = 0;
      const lane = async () => {
        for (;;) {
          if (stop || interruptedBy) return;
          const suite = pool[next++];
          if (!suite) return;
          const held = [];
          const out = { stdout: { write: (text) => { held.push([io.stdout, text]); } }, stderr: { write: (text) => { held.push([io.stderr, text]); } } };
          const r = await one(suite, out, false);
          for (const [stream, text] of held) stream.write(text);
          done.set(suite.name, r);
        }
      };
      const lanes = [];
      for (let i = 0; i < Math.min(opts.jobs, pool.length); i++) lanes.push(lane());
      await Promise.all(lanes);
      for (const suite of alone) {
        if (stop || interruptedBy) break;
        done.set(suite.name, await one(suite, io, false));
      }
      results = suites.map((suite) => done.get(suite.name) || skipped(suite));
    }
  } finally {
    if (ownsEmit) {
      try { rmSync(emitDir, { recursive: true, force: true }); } catch {}
      try { rmSync(emitDir + ".lock", { recursive: true, force: true }); } catch {}
    }
  }
  const wallS = Number(process.hrtime.bigint() - started) / 1e9;
  io.stdout.write(`\n${textTable(results, wallS)}\n`);
  if (interruptedBy) io.stderr.write(`run.mjs: interrupted by ${interruptedBy}; the suites after it were not run\n`);
  if (env.GITHUB_STEP_SUMMARY) {
    try { appendFileSync(env.GITHUB_STEP_SUMMARY, markdownSummary(results, wallS, { interrupted: interruptedBy, label: runLabel(opts) })); }
    catch (err) { io.stderr.write(`run.mjs: could not write the step summary: ${err.message}\n`); }
  }
  if (interruptedBy) return exitCodeFor(interruptedBy);
  const t = tally(results);
  return t.fail + t.timeout > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  for (const stream of [process.stdout, process.stderr]) stream.on("error", () => {});
  for (const sig of FORWARDED_SIGNALS) {
    process.on(sig, () => {
      const what = interrupt(sig);
      if (what === "forward") process.stderr.write(`\nrun.mjs: ${sig} received; passing it to the running suite, SIGKILL in ${KILL_GRACE_MS} ms if it has not closed (a signal more than ${REPEAT_WINDOW_MS} ms later kills it now)\n`);
      else if (what === "kill") process.stderr.write(`\nrun.mjs: ${sig} received again; killing the running suite now\n`);
    });
  }
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => {
    process.stderr.write(`run.mjs: ${err && err.stack || err}\n`);
    process.exitCode = 2;
  });
}
