import { TIDE_DAILY_KEY, TIDE_INDEXES } from "../../../shared/flows-tide-daily.js";
import { runTideDaily } from "../../flows-legs/tide-daily.mjs";
import { fakeTideFeed } from "../../flows-legs/tide-daily-fake.mjs";
import { DRY_RUN } from "../flags.mjs";
import { ARCHIVE_DATE_RE, publish, readStored } from "../store.mjs";
import { CALL_COST, DEADLINE_MS } from "../vendor-params.mjs";
import { stats, uw } from "../vendor.mjs";

export const TIDE_NIGHTLY_READS = CALL_COST.tideDaily - TIDE_INDEXES.length;

export async function runTideDailyStage(ctx) {
  const { stages, sessionDate, generatedAt } = ctx;
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) {
    stages.skip("tide-daily", "no session date");
    return;
  }
  const deadline = stats.startedAt + DEADLINE_MS;
  await stages.run("tide-daily", async () => {
    const built = await runTideDaily({
      sessionDate, generatedAt, publish, fixture: DRY_RUN,
      uw: DRY_RUN ? fakeTideFeed() : uw,
      readPrior: () => readStored(TIDE_DAILY_KEY),
      cap: DRY_RUN ? Infinity : TIDE_NIGHTLY_READS,
      stop: () => Date.now() > deadline,
    });
    const out = built.out || {};
    stages.detail({ held: built.payload ? built.payload.counts.held : 0, read: out.read || 0, failed: out.failed || 0, waiting: out.waiting || 0 });
    (built.state === "published" ? console.log : console.warn)(built.line);
  }, (error) => {
    if (error && error.fixtureLeak) throw error;
    console.warn(`  tide-daily: ${error.message} — the stored row stands`);
  });
}
