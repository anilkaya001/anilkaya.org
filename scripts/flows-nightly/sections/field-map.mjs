import { FIELD_MAP_KEY, runFieldMap } from "../../flows-legs/field-map.mjs";
import { ARCHIVE_DATE_RE, publish, publishedStore, readStored } from "../store.mjs";

const tonight = (key, sessionDate) => { const p = publishedStore[key]; return p && p.sessionDate === sessionDate ? p : null; };

export async function runFieldMapStage(ctx) {
  const { stages, sessionDate } = ctx;
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) {
    stages.skip("field-map", "no session date");
    return;
  }
  await stages.run("field-map", async () => {
    const built = await runFieldMap({ sessionDate, relations: tonight("relations", sessionDate), universe: tonight("universe", sessionDate), readPrior: () => readStored(FIELD_MAP_KEY), publish });
    if (built.payload) stages.detail({ names: built.payload.n, moved: built.payload.night ? built.payload.night.wide.far : 0 });
    (built.state === "published" ? console.log : console.warn)(built.line);
  }, (error) => {
    if (error && error.fixtureLeak) throw error;
    console.warn(`  field-map: ${error.message} — the stored row stands`);
  });
}
