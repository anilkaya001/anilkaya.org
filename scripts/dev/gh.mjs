import { execFileSync } from "node:child_process";

export const REPO = "anilkaya001/anilkaya.org";
export const FULL_SHA = /^[0-9a-f]{40}$/;
export const GATE = "test";

export function gh(args, run = execFileSync) {
  const out = run("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  return out.trim() ? JSON.parse(out) : null;
}

export function summarize(runs, only = null) {
  const list = (Array.isArray(runs) ? runs : []).filter((r) => !only || only.test(r.name));
  const pending = list.filter((r) => r.status !== "completed").map((r) => r.name);
  if (!list.some((r) => r.name === GATE)) pending.push(GATE);
  const bad = list.filter((r) => r.status === "completed" && r.conclusion !== "success" && r.conclusion !== "skipped" && r.conclusion !== "neutral").map((r) => r.name);
  return { total: list.length, pending, bad, done: pending.length === 0, green: pending.length === 0 && bad.length === 0 };
}

export function checkRuns(sha, run = execFileSync, only = null) {
  if (!FULL_SHA.test(sha)) throw new Error(`a full 40-character sha is required, not ${JSON.stringify(sha)}`);
  const body = gh([`repos/${REPO}/commits/${sha}/check-runs?per_page=100`], run);
  return summarize(body && body.check_runs, only);
}
