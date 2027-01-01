import { execFile } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CALENDAR_LAST, coverage } from "../../shared/flows-calendar.js";
import { REPO, summarize } from "./gh.mjs";
import { BLOCKED_FROM_MINUTE, BLOCKED_UNTIL_MINUTE, SITE, releaseOf, windowRefusal } from "./ship.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const LIMIT = Object.freeze({ lines: 45, chars: 4000, line: 260 });
export const STATES = Object.freeze(["doing", "next", "paused", "blocked"]);

export const CHROMIUM = "/opt/pw-browsers/chromium";

export function roomFor(env = process.env, has = existsSync) {
  const out = {};
  if (!env.PW_CHROMIUM_PATH && has(CHROMIUM)) out.PW_CHROMIUM_PATH = CHROMIUM;
  if (!env.FLOWS_EMIT_STORE && !env.FLOWS_EMIT_DIR) out.FLOWS_EMIT_STORE = path.join(os.tmpdir(), "flows-emit-store");
  return out;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TRT_MS = 3 * 3600 * 1000;

const text = (v) => typeof v === "string" && v.trim().length > 0;

export function planProblems(plan) {
  const out = [];
  if (!plan || typeof plan !== "object") return ["docs/work.json is not an object"];
  if (!DAY.test(String(plan.asOf))) out.push("asOf is not a day");
  for (const key of ["work", "checks", "owner", "later"]) if (!Array.isArray(plan[key])) out.push(`${key} is not a list`);
  if (out.length) return out;
  const ids = new Set();
  for (const [i, w] of plan.work.entries()) {
    const at = `work ${i + 1}`;
    for (const key of ["id", "title", "done", "next"]) if (!text(w[key])) out.push(`${at} has no ${key}`);
    if (!STATES.includes(w.state)) out.push(`${at} is ${w.state}, not one of ${STATES.join(", ")}`);
    if (ids.has(w.id)) out.push(`${at} repeats the id ${w.id}`);
    ids.add(w.id);
    if (text(w.next) && w.next.length > 220) out.push(`${at} says its next step in ${w.next.length} characters, over 220`);
  }
  const doing = plan.work.filter((w) => w.state === "doing");
  if (doing.length > 1) out.push(`${doing.length} pieces are being done at once`);
  if (doing.length === 1 && plan.work[0] !== doing[0]) out.push("the piece being done is not the first");
  for (const [i, c] of plan.checks.entries()) {
    if (!Number.isFinite(Date.parse(c.after))) out.push(`check ${i + 1} has no time`);
    if (!text(c.what) || !text(c.how)) out.push(`check ${i + 1} has no what or no how`);
  }
  for (const [i, line] of [...plan.owner, ...plan.later].entries()) if (!text(line)) out.push(`line ${i + 1} for the owner or for later is empty`);
  return out;
}

const cut = (s, n = LIMIT.line) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const clock = (ms) => new Date(ms).toISOString().slice(11, 16);

export function failedOf(runs) {
  const latest = new Map();
  for (const r of runs) if (r.status === "completed" && !["cancelled", "skipped"].includes(r.conclusion) && !latest.has(r.name)) latest.set(r.name, r.conclusion);
  return [...latest].filter(([, conclusion]) => !["success", "neutral"].includes(conclusion)).map(([name]) => name);
}

export function upkeepOf(keep) {
  if (!keep) return "";
  const out = [];
  if (keep.failed && keep.failed.length) out.push(`failing on main: ${keep.failed.join(", ")}`);
  if (keep.older) out.push(`${keep.older} older pull request${keep.older > 1 ? "s" : ""} open${keep.bumps ? ` (${keep.bumps} dependency)` : ""}`);
  if (Number.isFinite(keep.calendar)) out.push(`the calendar ends in ${keep.calendar} days`);
  return out.join(" · ");
}

const hourOf = (minute) => [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, "0")).join(":");
export function say(facts, plan, now) {
  const d = new Date(now);
  const day = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const out = [`${day}, ${clock(now)} UTC (${clock(now + TRT_MS)} TRT)`];
  const live = facts.live ? `Live: ${facts.live.release || "unread"}, assets ${facts.live.assets || "unread"}, health ${facts.live.ok ? "ok" : "NOT ok"}.` : "Live: not read.";
  const main = facts.main ? `main ${facts.main.sha.slice(0, 8)} is ${facts.main.release || "unread"}, checks ${facts.main.checks || "not read"}.` : "main: not read.";
  out.push(`${live} ${main}`);
  if (facts.live && facts.main && facts.live.release && facts.main.release && facts.live.release !== facts.main.release) out.push("main is ahead of the site: a deploy is due.");
  if (facts.here) out.push(`Here: ${facts.here.branch}, ${facts.here.behind} behind main, ${facts.here.ahead} ahead, ${facts.here.dirty} file(s) changed.${facts.here.behind > 0 ? " Bring main in before you read the code." : ""}`);
  if (facts.tools === false) out.push("tests/node_modules is missing: (cd tests && npm ci)");
  const shut = windowRefusal(now);
  const weekday = d.getUTCDay() >= 1 && d.getUTCDay() <= 5, early = d.getUTCHours() * 60 + d.getUTCMinutes() < BLOCKED_FROM_MINUTE;
  out.push(shut ? `Deploys: closed until ${hourOf(BLOCKED_UNTIL_MINUTE)} UTC.` : weekday && early ? `Deploys: open until ${hourOf(BLOCKED_FROM_MINUTE)} UTC.` : "Deploys: open.");
  if (facts.prs) out.push(facts.prs.length ? `Open pull requests here: ${facts.prs.map((p) => `#${p.number}${p.draft ? " (draft)" : ""} ${cut(p.title, 70)}`).join("; ")}` : "No open pull request of the last two weeks.");
  if (facts.nightly) out.push(`Last nightly: ${facts.nightly}.`);
  if (upkeepOf(facts.upkeep)) out.push(cut(`Upkeep: ${upkeepOf(facts.upkeep)}.`));
  out.push("", `Work, in order (docs/work.json, ${plan.asOf}):`);
  for (const [i, w] of plan.work.entries()) out.push(cut(`${i + 1}. [${w.state}] ${w.title}. Next: ${w.next}${w.branch ? ` (${w.branch})` : ""}`));
  const due = plan.checks.filter((c) => Date.parse(c.after) <= now);
  if (due.length) out.push("", "Checks that are due:", ...due.map((c) => cut(`- ${c.what}: ${c.how}`)));
  if (plan.owner.length) out.push("", "To tell or ask the owner:", ...plan.owner.map((line) => cut(`- ${line}`)));
  const lines = out.slice(0, LIMIT.lines);
  if (out.length > lines.length) lines.push(`(${out.length - lines.length} more lines in docs/work.json)`);
  const said = lines.join("\n");
  return said.length > LIMIT.chars ? `${said.slice(0, LIMIT.chars - 1)}…` : said;
}

const shell = (cmd, args, ms) => new Promise((resolve) => {
  execFile(cmd, args, { cwd: ROOT, timeout: ms, encoding: "utf8", maxBuffer: 1 << 26 }, (error, out) => resolve(error ? null : String(out).trim()));
});

const parsed = (s) => { try { return JSON.parse(s); } catch { return null; } };

export async function readFacts({ run = shell, offline = false, now = Date.now() } = {}) {
  const git = (...args) => run("git", args, 12000);
  const web = (args) => (offline ? Promise.resolve(null) : run("curl", ["-s", "--max-time", "8", ...args], 9000));
  const api = (address) => (offline ? Promise.resolve(null) : run("gh", ["api", address], 9000));
  if (!offline) await git("fetch", "--quiet", "origin", "main");
  const since = new Date(now - 3 * 86400000).toISOString().slice(0, 10);
  const [branch, sha, counts, status, source, about, assets, health, pulls, nights, recent] = await Promise.all([
    git("rev-parse", "--abbrev-ref", "HEAD"),
    git("rev-parse", "origin/main"),
    git("rev-list", "--left-right", "--count", "origin/main...HEAD"),
    git("status", "--porcelain"),
    git("show", "origin/main:shared/flows-release.js"),
    web([`${SITE}/flows/about/`]),
    web([`${SITE}/assets/version.txt`]),
    web([`${SITE}/api/health`]),
    api(`repos/${REPO}/pulls?state=open&sort=updated&direction=desc&per_page=50`),
    api(`repos/${REPO}/actions/workflows/flows-pipeline.yml/runs?per_page=8`),
    api(`repos/${REPO}/actions/runs?branch=main&per_page=100&created=%3E%3D${since}`),
  ]);
  const runs = sha ? parsed(await api(`repos/${REPO}/commits/${sha}/check-runs?per_page=100`)) : null;
  const seen = runs ? summarize(runs.check_runs) : null;
  const [behind, ahead] = String(counts || "0\t0").split(/\s+/).map(Number);
  const open = parsed(pulls);
  const night = (parsed(nights)?.workflow_runs || []).find((r) => Date.parse(r.updated_at) - Date.parse(r.created_at) > 10 * 60 * 1000);
  const mine = (p) => String(p.head?.ref).startsWith("claude/") && now - Date.parse(p.updated_at) < 14 * 86400000;
  const older = open ? open.filter((p) => !mine(p)) : [];
  return {
    here: branch ? { branch, behind: behind || 0, ahead: ahead || 0, dirty: status ? status.split("\n").length : 0 } : null,
    main: sha ? { sha, release: (/RELEASE = "(\d+\.\d+\.\d+)"/.exec(source || "") || [])[1] || null, checks: seen ? (seen.green ? "green" : seen.bad.length ? `RED on ${seen.bad.join(", ")}` : seen.total ? `running, ${seen.pending.length} left` : "not started") : null } : null,
    live: about || assets || health ? { release: releaseOf(about), assets: assets ? assets.slice(0, 12) : null, ok: parsed(health)?.ok === true } : null,
    prs: open ? open.filter(mine).slice(0, 4).map((p) => ({ number: p.number, draft: p.draft, title: p.title })) : null,
    nightly: night ? `${night.updated_at.slice(0, 16).replace("T", " ")} UTC, ${night.conclusion || night.status}` : null,
    tools: existsSync(path.join(ROOT, "tests", "node_modules")),
    upkeep: {
      failed: failedOf(parsed(recent)?.workflow_runs || []),
      older: older.length,
      bumps: older.filter((p) => String(p.user?.login).startsWith("dependabot")).length,
      calendar: coverage(now).warn ? Math.round((Date.parse(CALENDAR_LAST) - now) / 86400000) : null,
    },
  };
}

export const readPlan = (root = ROOT) => JSON.parse(readFileSync(path.join(root, "docs", "work.json"), "utf8"));

async function main() {
  const hook = process.argv.includes("--hook");
  const offline = process.argv.includes("--offline");
  if (hook) setTimeout(() => process.exit(0), 25000).unref();
  try {
    if (hook && process.env.CLAUDE_ENV_FILE) appendFileSync(process.env.CLAUDE_ENV_FILE, Object.entries(roomFor()).map(([k, v]) => `export ${k}=${v}\n`).join(""));
    if (hook && process.env.CLAUDE_CODE_REMOTE === "true" && !existsSync(path.join(ROOT, "tests", "node_modules"))) await shell("npm", ["ci", "--prefix", "tests", "--no-audit", "--no-fund"], 20000);
    const plan = readPlan(), problems = planProblems(plan);
    if (problems.length) console.log(`docs/work.json: ${problems.join("; ")}`);
    console.log(say(await readFacts({ offline }), plan, Date.now()));
  } catch (error) {
    console.log(`brief: ${error.message}`);
    if (!hook) process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
