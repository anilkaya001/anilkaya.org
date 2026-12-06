import { appendFileSync } from "node:fs";
import { lastCompletedSession } from "../shared/flows-freshness.js";
import { TIDE_DAILY_KEY, TIDE_READS_MAX } from "../shared/flows-tide-daily.js";
import { runTideDaily } from "./flows-legs/tide-daily.mjs";
import { fakeTideFeed } from "./flows-legs/tide-daily-fake.mjs";
import { DRY_RUN } from "./flows-nightly/flags.mjs";
import { DRY_SESSION_DATE } from "./flows-nightly/fixtures.mjs";
import { publish, readStored, targetRefusal } from "./flows-nightly/store.mjs";
import { stats, uw } from "./flows-nightly/vendor.mjs";

export const TIDE_RUN_MS = 15 * 60000;

function summaryLine(line) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  try { appendFileSync(file, line.trim() + "\n"); } catch { return; }
}

async function main() {
  const all = process.argv.includes("--all");
  console.log(DRY_RUN ? "Flows daily tide: DRY RUN (synthetic, no network)" : "Flows daily tide");
  if (!DRY_RUN) {
    const missing = ["UW_API_KEY", "FLOWS_INGEST_TOKEN"].filter((k) => !process.env[k]);
    if (missing.length) throw new Error(`missing required environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`);
    const refused = targetRefusal();
    if (refused) throw new Error(refused);
  }
  const started = Date.now();
  const sessionDate = DRY_RUN ? DRY_SESSION_DATE : lastCompletedSession(new Date(started));
  if (!sessionDate) throw new Error("no completed session could be named");
  const out = await runTideDaily({
    sessionDate, all, fixture: DRY_RUN, cap: TIDE_READS_MAX,
    uw: DRY_RUN ? fakeTideFeed() : uw,
    readPrior: DRY_RUN ? async () => ({ payload: null, absent: true }) : () => readStored(TIDE_DAILY_KEY),
    publish: DRY_RUN ? async () => null : publish,
    stop: () => Date.now() > started + TIDE_RUN_MS,
  });
  (out.state === "published" ? console.log : console.warn)(out.line);
  if (!DRY_RUN && stats.calls) console.log(`  feed: ${stats.calls} call(s), ${stats.rateLimited} refused for rate, ${stats.retries} retried, ${stats.timedOut} timed out`);
  summaryLine(out.line);
  if (out.state !== "published") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  main().catch((error) => { console.error(`tide-daily: ${error.message}`); process.exitCode = 1; });
}
