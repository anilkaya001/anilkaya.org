import { appendFileSync } from "node:fs";
import { sessionClose } from "../shared/flows-freshness.js";
import { PRECLOSE, QUOTES_KIND } from "../shared/flows-preclose.js";
import { precloseSaid, runPrecloseRead } from "./flows-legs/preclose.mjs";
import { DRY_RUN } from "./flows-nightly/flags.mjs";
import { DRY_SESSION_DATE, fakeChain } from "./flows-nightly/fixtures.mjs";
import { listStored, publish, readStored, retire, targetRefusal } from "./flows-nightly/store.mjs";
import { sleep, stats, uw } from "./flows-nightly/vendor.mjs";

export const DRY_NAMES = Object.freeze(["SYX001", "SYX002", "SYX003", "SYX004", "SYX005", "SYX006"]);

export async function listQuotes(list = listStored) {
  const listing = await list([QUOTES_KIND]);
  const out = new Map();
  if (listing && listing.keys && typeof listing.keys === "object") {
    for (const [key, row] of Object.entries(listing.keys)) out.set(key, row && typeof row.sessionDate === "string" ? row.sessionDate : null);
  }
  return out;
}

export function dryDeps() {
  const closeMs = sessionClose(DRY_SESSION_DATE);
  let at = closeMs - (PRECLOSE.LEAD_MIN + 30) * 60000;
  const spot = (ticker) => 40 + 15 * DRY_NAMES.indexOf(ticker);
  return {
    fixture: true,
    now: () => at,
    sleep: async (ms) => { at += ms; },
    readUniverse: async () => ({ t: DRY_NAMES.slice() }),
    listQuotes: async () => new Map([["quotes:SYX006", DRY_SESSION_DATE], ["quotes:GONE1", "2026-08-21"]]),
    uw: async (path, params = {}) => {
      at += 400;
      const ticker = path.split("/")[3];
      const index = DRY_NAMES.indexOf(ticker);
      if (path.endsWith("/stock-state")) {
        return index === 4 ? { close: spot(ticker), market_time: "po", tape_time: new Date(at).toISOString() }
          : { close: spot(ticker), market_time: "r", tape_time: new Date(at).toISOString() };
      }
      return fakeChain(ticker, spot(ticker), 9100 + index, { wide: index === 0, page: params.page || 0 });
    },
  };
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
  const deps = DRY_RUN ? dryDeps() : {
    sleep, uw, listQuotes,
    readUniverse: async () => (await readStored("universe")).payload,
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
