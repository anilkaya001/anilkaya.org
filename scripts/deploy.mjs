import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RELEASE } from "../shared/flows-release.js";
import { DEFAULT_HEALTH_PATH } from "./ops-probe.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = "anilkaya001/anilkaya.org";
const SITE = "https://anilkaya.org";
const DRY = process.argv.includes("--dry-run");
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts }).trim();
const stop = (why) => { console.error("deploy: refused: " + why); process.exit(1); };

export const GATING = /^(plan|reuse|fast|test|shard \(\d+\))$/;

export function gate({ dirty, head, main, checks }) {
  if (dirty) return "the working tree has changes that are not committed";
  if (!head || head !== main) return "HEAD is not origin/main";
  if (!Array.isArray(checks) || !checks.length) return "no check has run on this commit";
  checks = checks.filter((c) => GATING.test(c.name));
  if (!checks.length) return "no check of the regression workflow has run on this commit";
  const open = checks.filter((c) => c.status !== "completed");
  if (open.length) return `${open.length} check(s) still running: ${open.map((c) => c.name).slice(0, 4).join(", ")}`;
  const bad = checks.filter((c) => c.conclusion !== "success" && c.conclusion !== "skipped");
  if (bad.length) return `${bad.length} check(s) did not pass: ${bad.map((c) => c.name).slice(0, 4).join(", ")}`;
  if (!checks.some((c) => c.name === "test" && c.conclusion === "success")) return "the test check has not passed on this commit";
  return null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run("git", ["fetch", "-q", "origin", "main"]);
  const head = run("git", ["rev-parse", "HEAD"]), main = run("git", ["rev-parse", "origin/main"]);
  const dirty = run("git", ["status", "--porcelain"]) !== "";
  let checks = [];
  try { checks = JSON.parse(run("gh", ["api", `repos/${REPO}/commits/${head}/check-runs?per_page=100`, "--jq", "[.check_runs[]|{name,status,conclusion}]"])); } catch { stop("the commit's checks could not be read"); }
  const why = gate({ dirty, head, main, checks });
  if (why) stop(why);
  const title = run("git", ["log", "-1", "--format=%s"]).slice(0, 80);
  const wrangler = [process.env.WRANGLER_BIN, path.join(ROOT, "tests/node_modules/.bin/wrangler")].find((p) => p && fs.existsSync(p));
  if (!wrangler) stop("wrangler is not installed under tests/node_modules; run npm ci there or set WRANGLER_BIN");
  const args = ["deploy", "--message", `${RELEASE} ${head.slice(0, 8)}: ${title}`, ...(DRY ? ["--dry-run", "--outdir", fs.mkdtempSync(path.join(os.tmpdir(), "deploy-dry-"))] : [])];
  console.log(`deploy: ${DRY ? "dry run of" : "publishing"} release ${RELEASE}, commit ${head.slice(0, 8)}`);
  execFileSync(wrangler, args, { cwd: ROOT, stdio: "inherit" });
  if (DRY) process.exit(0);
  const want = fs.readFileSync(path.join(ROOT, "assets/version.txt"), "utf8").trim();
  for (let i = 0; i < 12; i++) {
    const got = await fetch(SITE + "/assets/version.txt", { cache: "no-store" }).then((r) => r.text()).catch(() => "");
    const health = await fetch(SITE + DEFAULT_HEALTH_PATH).then((r) => r.json()).catch(() => null);
    if (got.trim() === want && health && health.ok === true) { console.log(`deploy: live, assets ${want}, health ok`); process.exit(0); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  stop("published, but the live site did not answer with assets " + want + " and a healthy check within a minute");
}
