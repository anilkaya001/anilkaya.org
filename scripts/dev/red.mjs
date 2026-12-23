import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FULL_SHA, REPO, gh } from "./gh.mjs";

export const MOST = Object.freeze({ jobs: 8, lines: 12, line: 420 });

const PLAIN = /\x1b\[[0-9;]*m/g;
const STAMP = /^\ufeff?\d{4}-\d\d-\d\dT[\d:.]+Z /;
const TELLS = [/^\s*✗/, /^\s*(?:FAIL|TIMEOUT|FLAKY)\b/, /\b(?:Assertion|Type|Reference|Range|Syntax|Timeout)Error\b/, /^Error: /, /^\s*Error:? /, /PLANTED .*(?:PASSED|SURVIVED)/];
const DETAIL = /^[+-]\s+(?!actual - expected)(?=.*[\w'"`]).+/;
const NOISE = [/##\[error\]Process completed/, /^\s+at /, /node:internal/, /^\s*Node\.js v/];

export function failuresOf(log) {
  const lines = String(log).split("\n").map((l) => l.replace(STAMP, "").replace(PLAIN, "").trimEnd());
  const out = [], seen = new Set();
  for (const [i, line] of lines.entries()) {
    if (!TELLS.some((r) => r.test(line)) || NOISE.some((r) => r.test(line))) continue;
    const said = [line.trim()];
    if (/Error/.test(line)) for (const more of lines.slice(i + 1, i + 24)) { if (/^\s+at /.test(more)) break; if (DETAIL.test(more) && said.length < 5) said.push(more.replace(/^[+-]\s+/, "").replace(/,$/, "").trim()); }
    const whole = said.join(" ").slice(0, MOST.line);
    if (seen.has(whole)) continue;
    seen.add(whole);
    out.push(whole);
  }
  return out.length > MOST.lines ? [...out.slice(0, MOST.lines), `(${out.length - MOST.lines} more)`] : out;
}

export function together(jobs) {
  const out = [];
  for (const job of jobs) {
    const said = job.lines.join("\n").replace(/ after [\d.]+ s/g, ""), known = out.find((g) => g.said === said);
    if (known) known.names.push(job.name);
    else out.push({ said, names: [job.name], lines: job.lines });
  }
  return out;
}

export function headOf(name, read = gh) {
  if (FULL_SHA.test(name)) return name;
  if (/^\d+$/.test(name)) return read([`repos/${REPO}/pulls/${name}`]).head.sha;
  return execFileSync("git", ["rev-parse", name], { encoding: "utf8" }).trim();
}

function main() {
  const sha = headOf(process.argv[2] || "HEAD");
  const runs = gh([`repos/${REPO}/commits/${sha}/check-runs?per_page=100`]).check_runs;
  const bad = runs.filter((r) => r.status === "completed" && r.conclusion === "failure" && r.name !== "test");
  const waiting = runs.filter((r) => r.status !== "completed").length;
  console.log(`${sha.slice(0, 8)}: ${runs.length} checks, ${bad.length} red, ${waiting} not finished`);
  const jobs = bad.slice(0, MOST.jobs).map((job) => {
    let log = "";
    try { log = execFileSync("gh", ["api", `repos/${REPO}/actions/jobs/${job.id}/logs`], { encoding: "utf8", maxBuffer: 1 << 27, stdio: ["ignore", "pipe", "ignore"] }); } catch { log = "Error: the log could not be read"; }
    return { name: job.name, lines: failuresOf(log) };
  });
  for (const g of together(jobs)) console.log(`\n${g.names.join(", ")}\n${g.lines.map((line) => `  ${line}`).join("\n")}`);
  if (bad.length > MOST.jobs) console.log(`\n(${bad.length - MOST.jobs} more red jobs were not read)`);
  if (bad.length) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
