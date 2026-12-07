import { read, rowsOf } from "./common.mjs";
import { pathFor } from "../../shared/flows-vendor-ops.js";
import { SWEEP_READ, sweepAggregate, sweepPages, sweepParams } from "../../shared/flows-sweep.js";

export async function runSweepLeg({ uw, session, date = null, maxPages = SWEEP_READ.maxPages, stop = () => false } = {}) {
  const got = await sweepPages(async (page) => {
    if (stop()) return { error: "the run's deadline or call budget stopped the sweep" };
    const res = await read(uw, pathFor("screener-stocks"), sweepParams(page, date));
    return res.ok ? { rows: rowsOf(res.body) } : { error: res.error };
  }, maxPages);
  const tot = got.rows.length ? await read(uw, pathFor("total-options-volume"), { limit: SWEEP_READ.totalRows }) : { ok: false };
  return sweepAggregate(got.rows, { session, totals: tot.ok ? rowsOf(tot.body) : null, pages: got.pages, truncated: got.truncated, errors: got.errors });
}

export const sweepDetail = (s) => (s && s.read ? { sweepPages: s.read.pages, sweepRows: s.read.used, ...(s.why ? { sweepWhy: s.why } : {}) } : {});
