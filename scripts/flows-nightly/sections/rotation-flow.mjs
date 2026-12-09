import { ROTATION_FLOW_CALLS, runRotationFlow } from "../../flows-legs/rotation-flow.mjs";
import { fakeRotationFlowFeed } from "../../flows-legs/rotation-flow-fake.mjs";
import { DRY_RUN } from "../flags.mjs";
import { ARCHIVE_DATE_RE, publish } from "../store.mjs";
import { DEADLINE_MS } from "../vendor-params.mjs";
import { stats, uw } from "../vendor.mjs";

export async function runRotationFlowStage(ctx) {
  const { stages, sessionDate, generatedAt } = ctx;
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) {
    stages.skip("rotation-flow", "no session date");
    return;
  }
  const deadline = stats.startedAt + DEADLINE_MS;
  await stages.run("rotation-flow", async () => {
    const built = await runRotationFlow({
      sessionDate, generatedAt, publish, fixture: DRY_RUN,
      uw: DRY_RUN ? fakeRotationFlowFeed({ sessionDate }) : uw,
      stop: () => Date.now() > deadline,
    });
    const p = built.payload;
    const funds = p ? Object.values(p.read).filter((r) => r === "ok").length : 0;
    if (built.out.failed || funds < ROTATION_FLOW_CALLS) stages.detail({ funds, failed: built.out.failed });
    (built.state === "published" ? console.log : console.warn)(built.line);
  }, (error) => {
    if (error && error.fixtureLeak) throw error;
    console.warn(`  rotation-flow: ${error.message} — the stored row stands`);
  });
}
