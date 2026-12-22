import { appendFileSync } from "node:fs";
import { PRECLOSE, QUOTES_KIND } from "../shared/flows-preclose.js";
import { QUOTE_FUNDS } from "../shared/flows-floor-funds.js";
import { precloseSaid, runPrecloseRead } from "./flows-legs/preclose.mjs";
import { harvestScreener } from "./flows-legs/universe.mjs";
import { eligible } from "./flows-nightly/rank.mjs";
import { UNIVERSE } from "./flows-nightly/vendor-params.mjs";
import { fakePrecloseDeps } from "./flows-legs/preclose-fake.mjs";
import { DRY_RUN } from "./flows-nightly/flags.mjs";
import { listStored, publish, readStored, retire, targetRefusal } from "./flows-nightly/store.mjs";
import { sleep, stats, uw } from "./flows-nightly/vendor.mjs";

export async function listQuotes(list = listStored) {
  const listing = await list([QUOTES_KIND]);
  const out = new Map();
  if (listing && listing.keys && typeof listing.keys === "object") {
    for (const [key, row] of Object.entries(listing.keys)) out.set(key, row && typeof row.sessionDate === "string" ? row.sessionDate : null);
  }
  return out;
}

export const TODAY_FILTERS = Object.freeze({
  min_underlying_price: UNIVERSE.minPrice,
  min_volume: Math.floor(UNIVERSE.minOptionVolume * PRECLOSE.TODAY_VOLUME_SHARE),
  min_oi: UNIVERSE.minOpenInterest,
  min_marketcap: UNIVERSE.minMarketCap,
});

export async function readToday(harvest = (filters) => harvestScreener(uw, { filters })) {
  const read = await harvest(TODAY_FILTERS);
  if (!read || !Array.isArray(read.rows) || !read.rows.length || read.truncated || read.repeated || (read.errors && read.errors.length)) return null;
  const minOptionVolume = TODAY_FILTERS.min_volume;
  return read.rows.filter((row) => row && typeof row.ticker === "string" && eligible(row, { minOptionVolume })).map((row) => row.ticker);
}

function summaryLine(line) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  try { appendFileSync(file, line + "\n"); } catch { return; }
}

async function main() {
  console.log(DRY_RUN ? "Flows pre-close quotes: DRY RUN (synthetic, no network)" : "Flows pre-close quotes");
  if (!DRY_RUN) {
    const missing = ["UW_API_KEY", "FLOWS_INGEST_TOKEN"].filter((k) => !process.env[k]);
    if (missing.length) throw new Error(`missing required environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`);
    const refused = targetRefusal();
    if (refused) throw new Error(refused);
  }
  const deps = DRY_RUN ? fakePrecloseDeps() : {
    sleep, uw, listQuotes,
    readUniverse: async () => (await readStored("universe")).payload,
    readToday: () => readToday(),
    funds: QUOTE_FUNDS,
  };
  const out = await runPrecloseRead({ ...deps, publish, retire, log: (line) => console.log(line) });
  const line = precloseSaid(out);
  (out.status === "failed" || (out.status === "read" && !out.done) ? console.warn : console.log)(line);
  if (!DRY_RUN && stats.calls) console.log(`  feed: ${stats.calls} call(s), ${stats.rateLimited} refused for rate, ${stats.retries} retried, ${stats.timedOut} timed out`);
  summaryLine(line);
  if (out.status === "failed" || (out.status === "read" && !out.done)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  main().catch((error) => { console.error(`preclose: ${error.message}`); process.exitCode = 1; });
}
