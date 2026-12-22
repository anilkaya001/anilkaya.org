import { num } from "../../../shared/flows-features.js";
import { industriesOf } from "../../../shared/flows-attrib.js";
import { daysTonight } from "../../flows-legs/days.mjs";
import { cardBars, cardIndustry, reactsOf, runRelations } from "../../flows-legs/relations.mjs";
import { DRY_RUN } from "../flags.mjs";
import { CALL_COST, DEADLINE_MS } from "../vendor-params.mjs";
import { poolWidth, runPooled, stats } from "../vendor.mjs";
import { ARCHIVE_DATE_RE, publish, publishedStore, readStored } from "../store.mjs";
import { barsInHand } from "../rank.mjs";

export async function runRelationsStage(ctx) {
  const { stages, sessionDate, generatedAt, universe, byCard, dailyBars, closeBars } = ctx;
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) {
    stages.skip("relations", "no session date");
    return;
  }
  const deadline = stats.startedAt + DEADLINE_MS;
  await stages.run("relations", async () => {
    const prior = industriesOf((await readStored("relations")).payload);
    const built = await runRelations({
      sessionDate, generatedAt, publish, always: DRY_RUN, reacts: reactsOf(publishedStore.universe), days: daysTonight(ctx.computed, sessionDate),
      industryOf: (ticker) => cardIndustry(publishedStore["card-x:" + ticker]) || prior.get(ticker) || null,
      universe: (Array.isArray(universe) ? universe : []).map((r) => ({ t: r && r.ticker, sector: r && typeof r.sector === "string" ? r.sector.trim() : null })),
      barsFor: async (ticker) => barsInHand(byCard && byCard.get(ticker)) || cardBars(publishedStore["card:" + ticker]) || (dailyBars && dailyBars.get(ticker)) || null,
      fetchBars: DRY_RUN || typeof closeBars !== "function" ? null : async (ticker) => (Date.now() > deadline ? null : closeBars(ticker)),
      pool: runPooled, width: poolWidth(2).width, cap: CALL_COST.relations, stop: () => Date.now() > deadline,
    });
    const basis = (built.payload && built.payload.basis) || {}, reads = basis.reads || {}, split = built.payload && built.payload.split, days = built.payload && built.payload.days;
    stages.detail({ names: num(basis.names, 0), groups: num(basis.groups, 0), split: split ? split.by.filter(Boolean).length : 0, days: days ? days.read : 0, daysNamed: days ? Object.keys(days.named).length : 0, read: num(reads.read, 0), left: num(reads.left, 0) });
    (built.state === "published" ? console.log : console.warn)(built.line);
  }, (error) => {
    console.warn(`  relations: ${error.message} — the stored row stands`);
  });
}
