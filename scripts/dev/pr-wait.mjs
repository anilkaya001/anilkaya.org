import { fileURLToPath } from "node:url";
import path from "node:path";
import { checkRuns } from "./gh.mjs";

export async function waitForChecks(sha, { deadlineMs = 25 * 60 * 1000, pollMs = 30 * 1000, read = checkRuns, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = () => {} } = {}) {
  const until = now() + deadlineMs;
  let last = null;
  for (;;) {
    last = read(sha);
    if (last.done) return { state: last.green ? "green" : "red", ...last };
    if (now() >= until) return { state: "timeout", ...last };
    log(`${last.total - last.pending.length} of ${last.total} checks done, waiting on ${last.pending.length}`);
    await sleep(Math.min(pollMs, Math.max(0, until - now())));
  }
}

export const exitCode = (state) => (state === "green" ? 0 : state === "red" ? 1 : 3);

if (import.meta.url.startsWith("file:") && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sha = process.argv[2];
  const minutes = Number(process.argv[3]) || 25;
  const result = await waitForChecks(sha, { deadlineMs: minutes * 60 * 1000, log: (m) => console.error(m) });
  console.log(JSON.stringify({ sha, state: result.state, total: result.total, bad: result.bad, pending: result.pending }));
  process.exit(exitCode(result.state));
}
