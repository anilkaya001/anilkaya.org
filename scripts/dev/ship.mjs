import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FULL_SHA, REPO, checkRuns, gh } from "./gh.mjs";
import { exitCode, waitForChecks } from "./pr-wait.mjs";
import { GATING } from "../deploy.mjs";

export const ROOT = import.meta.url.startsWith("file:") ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..") : process.cwd();
export const DEPLOY_GAP_MS = 15 * 60 * 1000;
export const BLOCKED_FROM_MINUTE = 12 * 60;
export const BLOCKED_UNTIL_MINUTE = (20 + 1) * 60 + 35;
export const SITE = "https://anilkaya.org";
export const markerPath = (tmp = os.tmpdir()) => path.join(tmp, "flows-last-deploy.json");

export function windowRefusal(now) {
  const d = new Date(now);
  const weekday = d.getUTCDay() >= 1 && d.getUTCDay() <= 5;
  const minute = d.getUTCHours() * 60 + d.getUTCMinutes();
  if (weekday && minute >= BLOCKED_FROM_MINUTE && minute < BLOCKED_UNTIL_MINUTE) return "no deploy on a weekday from 12:00 until the archive is done, 35 minutes past the hour before 22:00 UTC";
  return null;
}

export function gapRefusal(now, lastDeployAt) {
  if (!Number.isFinite(lastDeployAt)) return null;
  const wait = lastDeployAt + DEPLOY_GAP_MS - now;
  return wait > 0 ? `the last deploy was ${Math.round((now - lastDeployAt) / 60000)} minutes ago; wait ${Math.ceil(wait / 60000)} more to stay clear of the API's rate limit` : null;
}

export function deployRefusals({ now, lastDeployAt, mainGreen }) {
  return [windowRefusal(now), gapRefusal(now, lastDeployAt), mainGreen ? null : "main's checks are not all green"].filter(Boolean);
}

export function mergeRefusals({ sha, pr, green }) {
  const out = [];
  if (!FULL_SHA.test(String(sha))) out.push("the merge needs the full 40-character head sha");
  else if (!pr || pr.head.sha !== sha) out.push("that sha is not the pull request's head");
  if (pr && pr.merged) out.push("the pull request is already merged");
  if (pr && pr.state !== "open") out.push("the pull request is not open");
  if (!green) out.push("the head's checks are not all green");
  return out;
}

export const releaseOf = (html) => (/Release (\d+\.\d+\.\d+)/.exec(String(html)) || [])[1] || null;

export function verifyLive({ html, version, health }, expected) {
  const problems = [];
  if (releaseOf(html) !== expected.release) problems.push(`the About page says ${releaseOf(html)} and the repository says ${expected.release}`);
  if (String(version).trim() !== String(expected.assets)) problems.push(`assets/version.txt is ${String(version).trim()} live and ${expected.assets} in the repository`);
  let ok = false;
  try { ok = JSON.parse(health).ok === true; } catch { ok = false; }
  if (!ok) problems.push("the health check is not ok");
  return problems;
}

const curl = (url, run = execFileSync) => run("curl", ["-s", "--max-time", "20", url], { encoding: "utf8" });

export function repoFacts(root = ROOT) {
  const release = /RELEASE = "(\d+\.\d+\.\d+)"/.exec(fs.readFileSync(path.join(root, "shared/flows-release.js"), "utf8"))[1];
  return { release, assets: fs.readFileSync(path.join(root, "assets/version.txt"), "utf8").trim() };
}

export async function merge(number, sha, { read = (n) => gh([`repos/${REPO}/pulls/${n}`]), runs = checkRuns, put = (args) => gh(args), log = console.log } = {}) {
  const pr = read(number);
  const green = FULL_SHA.test(String(sha)) ? runs(sha).green : false;
  const refusals = mergeRefusals({ sha, pr, green });
  if (refusals.length) return { ok: false, refusals };
  if (pr.draft) put([`repos/${REPO}/pulls/${number}/ccr/ready_for_review`, "-X", "POST"]);
  const done = put([`repos/${REPO}/pulls/${number}/merge`, "-X", "PUT", "-f", "merge_method=squash", "-f", `sha=${sha}`, "-f", `commit_title=${pr.title} (#${number})`]);
  log(`merged ${number} as ${done.sha}; unsubscribe from its activity`);
  return { ok: Boolean(done && done.merged), sha: done && done.sha };
}

export async function deploy({ now = Date.now(), tmp = os.tmpdir(), root = ROOT, runDeploy = () => execFileSync("node", ["scripts/deploy.mjs"], { cwd: root, stdio: "inherit" }), wait = waitForChecks, head = () => execFileSync("git", ["rev-parse", "origin/main"], { cwd: root, encoding: "utf8" }).trim(), fetchLive = () => ({ html: curl(`${SITE}/flows/about/`), version: curl(`${SITE}/assets/version.txt`), health: curl(`${SITE}/api/health`) }), log = console.log } = {}) {
  let lastDeployAt = null;
  try { lastDeployAt = JSON.parse(fs.readFileSync(markerPath(tmp), "utf8")).at; } catch { lastDeployAt = null; }
  const sha = head();
  const state = (await wait(sha, { deadlineMs: 10 * 60 * 1000, log, read: (at) => checkRuns(at, execFileSync, GATING) })).state;
  const refusals = deployRefusals({ now, lastDeployAt, mainGreen: state === "green" });
  if (refusals.length) return { ok: false, refusals };
  runDeploy();
  fs.writeFileSync(markerPath(tmp), JSON.stringify({ at: Date.now(), sha }));
  const problems = verifyLive(fetchLive(), repoFacts(root));
  return { ok: problems.length === 0, problems, sha };
}

if (import.meta.url.startsWith("file:") && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, a, b] = process.argv.slice(2);
  let result;
  if (command === "merge") result = await merge(Number(a), b);
  else if (command === "deploy") result = await deploy();
  else if (command === "wait") {
    const r = await waitForChecks(a, { log: (m) => console.error(m) });
    console.log(JSON.stringify(r));
    process.exit(exitCode(r.state));
  } else {
    console.error("usage: ship.mjs merge <pr> <full head sha> | deploy | wait <sha>");
    process.exit(2);
  }
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
}
