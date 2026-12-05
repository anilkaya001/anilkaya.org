import { num } from "../../../shared/flows-features.js";
import { runRelations } from "../../flows-legs/relations.mjs";
import { DRY_RUN } from "../flags.mjs";
import { CALL_COST, DEADLINE_MS } from "../vendor-params.mjs";
import { poolWidth, runPooled, stats } from "../vendor.mjs";
import { ARCHIVE_DATE_RE, publish, publishedStore } from "../store.mjs";
import { barsInHand } from "../rank.mjs";

function cardBars(card) {
  const context = card && card.panels && card.panels.context;
  const list = context && Array.isArray(context.candles) ? context.candles : null;
  if (!list) return null;
  const bars = [];
  for (const k of list) if (Array.isArray(k) && k[0]) bars.push({ d: String(k[0]), c: num(k[4], null) });
  return { bars, breaks: (Array.isArray(context.breaks) ? context.breaks : []).map((b) => b && b.date).filter(Boolean) };
}

export async function runRelationsStage(ctx) {
  const { stages, sessionDate, generatedAt, universe, byCard, dailyBars, closeBars } = ctx;
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) {
    stages.skip("relations", "no session date");
    return;
  }
  const deadline = stats.startedAt + DEADLINE_MS;
  await stages.run("relations", async () => {
    const built = await runRelations({
      sessionDate, generatedAt, publish, always: DRY_RUN,
      universe: (Array.isArray(universe) ? universe : []).map((r) => ({ t: r && r.ticker, sector: r && typeof r.sector === "string" ? r.sector.trim() : null })),
      barsFor: async (ticker) => barsInHand(byCard && byCard.get(ticker)) || cardBars(publishedStore["card:" + ticker]) || (dailyBars && dailyBars.get(ticker)) || null,
      fetchBars: DRY_RUN || typeof closeBars !== "function" ? null : async (ticker) => (Date.now() > deadline ? null : closeBars(ticker)),
      pool: runPooled, width: poolWidth(2).width, cap: CALL_COST.relations, stop: () => Date.now() > deadline,
    });
    const basis = (built.payload && built.payload.basis) || {}, reads = basis.reads || {};
    stages.detail({ names: num(basis.names, 0), groups: num(basis.groups, 0), read: num(reads.read, 0), left: num(reads.left, 0) });
    (built.state === "published" ? console.log : console.warn)(built.line);
  }, (error) => {
    console.warn(`  relations: ${error.message} — the stored row stands`);
  });
}
