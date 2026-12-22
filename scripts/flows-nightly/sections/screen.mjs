import { runExtras } from "../../flows-legs/screen.mjs";
import { DRY_RUN } from "../flags.mjs";
import { ARCHIVE_DATE_RE, publish, publishedStore } from "../store.mjs";

export async function runScreenStage(ctx) {
  const { stages, sessionDate, generatedAt } = ctx;
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) {
    stages.skip("screen-extras", "no session date");
    return;
  }
  await stages.run("screen-extras", async () => {
    const universe = publishedStore.universe;
    if (!universe || !Array.isArray(universe.t)) throw new Error("no universe was written tonight");
    const built = await runExtras({ sessionDate, generatedAt, names: universe.t, stored: (key) => publishedStore[key] || null, publish, always: DRY_RUN });
    stages.detail({ names: built.payload.n, kb: Math.round(built.bytes / 1024) });
    (built.state === "published" ? console.log : console.warn)(built.line);
  }, (error) => {
    console.warn(`  universe-x: ${error.message}; the stored row stands`);
  });
}
