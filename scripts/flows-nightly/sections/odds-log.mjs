import { ODDS_LOG_JOB, buildOddsLog, oddsLogKey } from "../../flows-legs/odds-log.mjs";
import { stampNow } from "../../flows-legs/stamp.mjs";
import { publish } from "../store.mjs";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function runOddsLog(ctx) {
  const { stages, computed, sessionDate } = ctx;
  if (!DAY.test(String(sessionDate || ""))) {
    stages.skip("odds-log", "no session date");
    return;
  }
  await stages.run("odds-log", async () => {
    const said = computed && computed.results ? computed.results.get(ODDS_LOG_JOB.id) : null;
    if (!said || !said.size) throw new Error("no name had a field to record");
    const body = buildOddsLog({ said, sessionDate, generatedAt: stampNow() });
    await publish(oddsLogKey(sessionDate), body);
    stages.detail({ names: body.n, cut: body.cut });
    console.log(`  odds log: ${body.n} name(s) recorded for ${sessionDate}`);
  }, (error) => {
    console.warn(`  odds log: ${error.message}`);
  });
}
