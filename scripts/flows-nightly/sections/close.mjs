import { num } from "../../../shared/flows-features.js";
import { neuronCoverage } from "../../../shared/flows-neuron-coverage.js";
import { emptyTally, precloseSummary } from "../../../shared/flows-preclose.js";
import { NDX_100, NDX_AS_OF } from "../../../shared/flows-universe.js";
import { FOCUS_FUNDS } from "../../../shared/flows-focus.js";
import { INDEX_TICKERS } from "../../flows-legs/universe.mjs";
import { dryLiveTicks } from "../../flows-legs/live.mjs";
import { runHealthGate, republishRepair } from "../../flows-legs/health.mjs";
import { reportHealth } from "../../flows-legs/witness.mjs";
import { DRY_RUN } from "../flags.mjs";
import { healthRecord } from "../stages.mjs";
import { CALL_BUDGET, CALL_OVERRUN_MARGIN, RATE, callModel } from "../vendor-params.mjs";
import { delayFloorMs, delayMs, describeFloorVerdict, permits, stats, wire } from "../vendor.mjs";
import { summarize } from "../../../shared/flows-call-meter.js";
import { extrasStanding } from "../../../shared/flows-vendor-extras.js";
import { volAuditState, volAuditStanding } from "../../flows-legs/health.mjs";
import {
  ARCHIVE_DATE_RE, LEDGER_LIST_KINDS, ORACLE_LIST_KINDS, bindStages, edgeSnapshot, landedKeys, listStored, probeStored, publish, writeBatchStats,
  publishedStore, readStored, reconcile,
} from "../store.mjs";
import { PIPELINE_CADENCE } from "../clock.mjs";
import { shapeNews } from "../rank.mjs";
import { dryRosterList, dryRosterProbe, dryRosterReader } from "../fixtures.mjs";
import {
  LEDGER_PROBE_RETRY_BUDGET_MS, ensureArchived, pickPriorRoster, plainRedispatchSaid, retireAndRoster,
} from "../archive.mjs";

export function describeGammaRange(profiles) {
  const decades = [];
  for (const bars of profiles || []) {
    const mags = (Array.isArray(bars) ? bars : [])
      .map((b) => Math.abs(num(b && b.g, NaN)))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (mags.length < 5) continue;
    decades.push(Math.log10(Math.max(...mags) / Math.min(...mags)));
  }
  if (!decades.length) {
    return { names: 0, median: null, p90: null,
      line: "gamma range: no name carried five non-zero strikes, so the axis " +
        "question is not measurable on this run." };
  }
  decades.sort((a, b) => a - b);
  const at = (p) => decades[Math.min(decades.length - 1, Math.floor(p * decades.length))];
  const median = at(0.5), p90 = at(0.9);
  const verdict = median >= 3.5
    ? "SYMLOG IS EARNED — a linear cap would collapse the wings, and the axis " +
      "note is describing the data rather than apologising for a choice."
    : "SYMLOG MAY NOT BE EARNED at this range: a declared cap with clip marks " +
      "would leave the wings readable and let bar length mean magnitude again. " +
      "Worth re-measuring before changing anything.";
  return {
    names: decades.length, median: Number(median.toFixed(2)), p90: Number(p90.toFixed(2)),
    line: `gamma range: per-name dealer gamma spans ${median.toFixed(2)} orders of ` +
      `magnitude at the median and ${p90.toFixed(2)} at the 90th, over ` +
      `${decades.length} name(s). The symlog axis justifies itself on "four or five". ` +
      verdict,
  };
}

export async function runClose(ctx) {
  const {
    stages, sessionDate, generatedAt, crossSectionTickers, onBoard, deepSet, dossierBuilt, focusDeep, screener,
    guaranteed, earlyRoster, deadline, gammaProfiles, prunePromise, scoresPayload, payloads, marketLegs, universe,
    neuronTiers, enriched, liquid, cardsBuilt, cardsFailed, cardsSkipped, extraBuilt, membership, ndxAge, ndx,
    focusCarded, byCard, coverageNotes, gate, intraday, screenerReadAt, screenerTruncated, dating, variationRun,
    deepTickers, vendor, extraFailed, deadlineSkipped, extraSkipped, deepen, rotationCards, volAudit,
  } = ctx;
  const rotation = deepen ? deepen.set : new Set();
  const carriedDeep = deepen ? deepen.carried : new Map();
  let rosterSummary = null;
  let rosterThrew = false;
  const probeBudget = { spentMs: 0, budgetMs: LEDGER_PROBE_RETRY_BUDGET_MS };
  const rosterCandidates = [...new Set([...screener.map((r) => r && r.ticker).filter(Boolean), ...guaranteed, ...FOCUS_FUNDS,
    ...INDEX_TICKERS, ...NDX_100])];
  await stages.run("roster", async () => {
    rosterSummary = await retireAndRoster({
      sessionDate, generatedAt,
      depth: new Map([
        ...crossSectionTickers.map((t) => [t, "cross"]),
        ...[...onBoard.keys()].map((t) => [t, deepSet.has(t) ? "board" : rotation.has(t) ? "deep" : "focus"]),
        ...dossierBuilt,
      ]),
      exempt: new Set([...INDEX_TICKERS, ...FOCUS_FUNDS, ...focusDeep, ...carriedDeep.keys(),
        ...(deepen && deepen.mode === "protect" ? rosterCandidates : [])]),
      candidates: rosterCandidates,
      reader: DRY_RUN ? dryRosterReader(sessionDate)
        : (key) => readStored(key, { budget: probeBudget }),
      probeMany: DRY_RUN ? dryRosterProbe(sessionDate)
        : (keys) => probeStored(keys, { budget: probeBudget }),
      lister: DRY_RUN ? dryRosterList(sessionDate)
        : () => listStored(LEDGER_LIST_KINDS, { budget: probeBudget }),
      oracleLister: DRY_RUN ? null : () => listStored(ORACLE_LIST_KINDS, { budget: probeBudget }),
      prior: DRY_RUN ? await dryRosterReader(sessionDate)("roster")
        : pickPriorRoster(await readStored("roster", { budget: probeBudget }), await earlyRoster,
          { log: (line) => console.warn(line) }),
      deadline,
    });
    const swept = rosterSummary && rosterSummary.oracle;
    if (swept && (swept.retired || swept.refused || swept.left)) {
      stages.detail({ oracleRetired: swept.retired, ...(swept.refused ? { oracleRefused: swept.refused } : {}), ...(swept.left ? { oracleLeft: swept.left } : {}) });
    }
  }, (error) => {
    rosterThrew = true;
    console.warn(`  roster: ${error.message} — the retire step stopped before the roster was written; the stored ` +
      "roster stays at its older session, so the next run finds the gap and probes the store");
  });

  console.log("  " + (DRY_RUN ? "[dry-run] " : "") + describeGammaRange(gammaProfiles).line +
    (DRY_RUN
      ? " ON SYNTHETIC ROWS THIS SETTLES NOTHING: the fixture spans about 1.7" +
        " orders of magnitude, so it does not exhibit the problem symlog exists" +
        " to solve. Only a live run answers this."
      : ""));

  stages.step("archive-check");
  const pruned = await prunePromise;
  if (pruned === null) console.warn("  prune: the sweep did not complete this run");

  if (ARCHIVE_DATE_RE.test(String(sessionDate || ""))) {
    const archive = await ensureArchived({
      [`scores:${sessionDate}`]: scoresPayload,
      [`board:long:${sessionDate}`]: payloads.long,
      [`board:short:${sessionDate}`]: payloads.short,
    }, { landed: landedKeys, write: publish });
    const lost = archive.filter((a) => a.state === "lost");
    const repaired = archive.filter((a) => a.state === "repaired");
    const held = archive.filter((a) => a.state === "held");
    if (repaired.length) {
      console.log(`  archive check: ${repaired.map((a) => a.key).join(", ")} was missing and ` +
        "has now been written from this run's payload");
    }
    if (held.length) {
      console.warn(`  archive check: ${held.map((a) => a.key).join(", ")} already held an ` +
        "earlier run's payload for this session, which the archive keeps");
    }
    if (lost.length) {
      console.warn(`  ARCHIVE LOST: ${lost.map((a) => `${a.key} (${a.detail})`).join("; ")} — ` +
        `the record has no copy of what this run published for ${sessionDate}. Dispatch the ` +
        "workflow with republish_session to rewrite scores, board:long and board:short " +
        "together; " + plainRedispatchSaid(archive) + ". The run finishes publishing and " +
        "then exits non-zero, so the loss turns the workflow red instead of scrolling past in " +
        "a green log.");
      console.warn(`  ${republishRepair(sessionDate)}`);
      process.exitCode = 1;
    } else if (!repaired.length && !held.length) {
      console.log(`  archive check: scores, board:long and board:short are all written for ${sessionDate}`);
    }
  }

  let neuronLedger = null;
  await stages.run("neuron-ledger", async () => {
    neuronLedger = neuronCoverage({ universe: marketLegs ? marketLegs.universe : null, eligible: universe.length, cards: neuronTiers,
      held: rosterSummary ? rosterSummary.heldKeys : {}, sessionDate });
    const L = neuronLedger;
    console.log(`  neuron coverage: ${L.universe} universe name(s) — priced ${L.priced}, stand-aside ${L.standAside}, family ${L.family}, screen ${L.screen}` +
      `, unpriceable ${L.unpriceable}, expired ${L.expired}, stale ${L.stale}, missing ${L.missing}; screen ideas: ${L.screenIdeas.family} family, ${L.screenIdeas.none} No position` +
      `; engine ${L.engine.built} of ${L.engine.expected} deep card(s)` + (L.absentInputs.length ? `; inputs absent from the payload: ${L.absentInputs.join(", ")}` : ""));
  }, (error) => {
    console.warn(`  neuron coverage: ${error.message} — the ledger is not published this run`);
  });

  const extrasRun = marketLegs && marketLegs.extras ? marketLegs.extras : null;
  let priorExtras = null;
  if (extrasRun) {
    try {
      const held = await readStored("meta");
      priorExtras = held && held.payload && typeof held.payload === "object" ? held.payload.extras || null : null;
    } catch {
      priorExtras = null;
    }
  }
  const extrasSummary = extrasRun ? {
    calls: extrasRun.calls, due: extrasRun.plan.due, deferred: extrasRun.plan.deferred, picked: extrasRun.plan.picked,
    priorFailed: extrasRun.priorFailed, health: extrasRun.health, ...extrasStanding(extrasRun.health, priorExtras),
    ...(extrasRun.reasons && Object.keys(extrasRun.reasons).length ? { reasons: extrasRun.reasons } : {}),
  } : null;

  let macroNight = null;
  if (ctx.macroMeta) {
    let priorClean = 0;
    try {
      const held = await readStored("meta");
      const prior = held && held.payload && typeof held.payload === "object" ? held.payload.macro : null;
      priorClean = prior && Number.isInteger(prior.clean) ? prior.clean : 0;
    } catch {
      priorClean = 0;
    }
    macroNight = { ...ctx.macroMeta, priorClean, clean: ctx.macroMeta.written && !ctx.macroMeta.address ? Math.min(priorClean + 1, 99) : 0 };
  }
  const volAuditRun = volAudit || null;
  let volauditSummary = null;
  if (volAuditRun) {
    let priorVol = null;
    try {
      const held = await readStored("meta");
      priorVol = held && held.payload && typeof held.payload === "object" ? held.payload.volaudit || null : null;
    } catch {
      priorVol = null;
    }
    const state = volAuditState(volAuditRun.summary);
    volauditSummary = { ...volAuditRun.summary, ...volAuditStanding(state, priorVol) };
  }

  const early = ctx.preclose || null;
  const precloseBlock = early ? precloseSummary({
    mode: early.mode, sessionDate, names: { ...early.names, failed: early.failed || 0 },
    post: early.tally ? early.tally.post : emptyTally(), pre: early.tally ? early.tally.pre : emptyTally(), cards: early.cards || null,
  }) : null;

  let metaBody = null;
  try {
    metaBody = {
      generatedAt, sessionDate,
      universe: universe.length,
      enriched: enriched.length,
      liquid: liquid.length,
      cardsBuilt, cardsFailed, cardsSkipped,
      ...(neuronLedger ? { neuron: neuronLedger } : {}),
      ...(extrasSummary ? { extras: extrasSummary } : {}),
      ...(macroNight ? { macro: macroNight } : {}),
      ...(volauditSummary ? { volaudit: volauditSummary } : {}),
      ...(precloseBlock ? { preclose: precloseBlock } : {}),
      ...(ctx.curves ? { curves: ctx.curves } : {}),
      ...(deepen && deepen.plan ? { deepen: {
        mode: deepen.mode, chosen: deepen.plan.n, built: rotationCards ? rotationCards.built : 0,
        failed: rotationCards ? rotationCards.failed : 0, carried: carriedDeep.size, never: deepen.plan.never ?? 0,
        binding: deepen.plan.binding, nights: deepen.plan.nights ?? null,
      } } : {}),

      crossSectionCards: extraBuilt,
      cardsTotal: cardsBuilt + extraBuilt + (rotationCards ? rotationCards.built : 0),
      apiCalls: stats.calls,
      ...(stats.calls > 0 ? { vendor: summarize(wire.snapshot()) } : {}),
      coverage: {
        membership: { source: membership.source, asOf: membership.asOf, members: membership.members.length,
          fallback: membership.fallback, constantAsOf: NDX_AS_OF, constantAgeDays: ndxAge.days },
        ndx10: { tickers: ndx.tickers, source: ndx.source },
        focusDeep: focusCarded.length,
        gatedCarded: [...byCard.values()].filter((e) => e.gate).length,
        dossiers: Object.fromEntries(["index", "fund"].map((d) => [d, [...dossierBuilt.values()].filter((v) => v === d).length])),
        retired: rosterSummary ? rosterSummary.retired : null,
        held: rosterSummary ? rosterSummary.held : null,
      },
      warnings: coverageNotes,

      schedule: {
        cadence: PIPELINE_CADENCE,
        gate: gate.mode,
        intraday: intraday ? intraday.allowed : false,
        screenerReadAt,
        screenerTruncatedBands: screenerTruncated,
        endDateHonoured: dating.endDateHonoured,
      },
      variation: {
        convention: variationRun.probe,
        kc: variationRun.kc,
        unit: variationRun.unit,
        vannaScale: variationRun.vannaScale,
        strikeBook: variationRun.strikeSign,
        next: variationRun.next,
        votes: false,
      },
    };
    publishedStore.meta = metaBody;
  } catch (error) {
    console.warn(`  meta: ${error.message}`);
  }

  await stages.run("brief", async () => {
    const { buildBrief, briefStoreFrom } = await import("../../../shared/flows-brief.js");
    const { buildFactIndex } = await import("../../../shared/flows-ask.js");
    const { assess, assessStoreFrom } = await import("../../../shared/flows-warnings.js");

    const index = buildFactIndex(Object.fromEntries(Object.entries(publishedStore).filter(([k]) => !(k.startsWith("card:") && rotation.has(k.slice(5))))));

    const alarm = assess(assessStoreFrom(publishedStore));
    if (alarm.warnings.length) {
      console.log(`  warnings: ${alarm.warnings.length} raised from ${alarm.checked} checks that could run`);
      for (const w of alarm.warnings) console.log(`    [${w.severity}] ${w.say}`);
    } else {
      console.log(`  warnings: none, from ${alarm.checked} checks that could run`);
    }

    const { shedCardFacts, CARD_CORE_FACTS, BRIEF_BYTE_BUDGET, briefOver } = await import("../../../shared/flows-ask.js");
    const { dayBrief } = await import("../../../shared/flows-day-story.js");
    const story = dayBrief({ tide: publishedStore["tide-daily"], universe: publishedStore.universe, regime: publishedStore.regime, events: publishedStore.events }, sessionDate);
    console.log(`  brief: the day's story is ${story ? story.text.length + " characters from " + (story.market.length + story.found.length + story.ahead.length) + " findings" : "not written, no index or breadth reading for the session"}`);
    const base = {
      generatedAt, sessionDate,
      ...buildBrief(briefStoreFrom(publishedStore)),
      silences: index.silences,
      warnings: alarm.warnings,
      warningsChecked: alarm.checked,

      warningsQuestions: alarm.questions,
      ...(story ? { story } : {}),
    };
    const over = (facts) => briefOver(base, facts);
    const indexed = index.cardNames || [];
    const priority = [...focusCarded, ...deepTickers.filter((t) => !focusDeep.has(t))];
    const briefOrder = [...priority.filter((t) => indexed.includes(t)), ...indexed.filter((t) => !priority.includes(t))];
    const shed = shedCardFacts(index.facts, briefOrder, over, { lean: CARD_CORE_FACTS });
    const cardCount = shed.facts.filter((f) => typeof f.source === "string" && f.source.startsWith("card:")).length;
    console.log(`  brief: ${shed.facts.length} facts, ${cardCount} of them per-name over ` +
      `${shed.namesIndexed.indexed} of ${shed.namesIndexed.of} carded names` +
      (shed.leaned.length ? `; ${shed.leaned.length} lean (${CARD_CORE_FACTS.join(", ")} only, to stay under ` +
        `${BRIEF_BYTE_BUDGET} bytes: the weakest ${shed.leaned.join(", ")}; focus names are leaned last)` : "") +
      (shed.namesIndexed.shed ? ` (${shed.namesIndexed.shed} shed to stay under ${BRIEF_BYTE_BUDGET} bytes: ` +
        `the weakest board name(s) ${briefOrder.slice(briefOrder.length - shed.namesIndexed.shed).join(", ")}; ` +
        "focus names are kept first)" : ""));
    await publish("brief", { ...base, facts: shed.facts, namesIndexed: shed.namesIndexed });
  }, (error) => {
    console.warn(`  brief: ${error.message}`);
  });

  if (DRY_RUN) {
    stages.step("live-dry");
    console.log("live layer (dry run of the --live mode: two synthetic Tier 2 ticks; a real nightly never writes live:*)");
    await dryLiveTicks({ publish, store: publishedStore, shapeNews });
  }

  const elapsed = (Date.now() - stats.startedAt) / 1000;
  console.log(
    `\ndone in ${elapsed.toFixed(1)}s — ${stats.calls} API calls` +
    `, ${stats.retries} retries, ${stats.rateLimited} rate-limited` +
    `, achieved ${(stats.calls / Math.max(elapsed, 1)).toFixed(2)} req/s` +
    ` (final inter-call delay ${Math.round(delayMs)}ms` +

    `, learned floor ${Math.round(delayFloorMs)}ms` +
    (delayFloorMs > RATE.minDelayMs ? "" : ", never raised") + ")",
  );
  console.log("Record the achieved rate: the feed documents no limit, so this is how the real one gets discovered.");

  {
    const shape = {
      enriched: enriched.length, deep: onBoard.size, cross: crossSectionTickers.length,
      dossiers: dossierBuilt.size, earnings: marketLegs && marketLegs.earnings ? marketLegs.earnings.size : 0,
    };
    const model = callModel(shape);
    console.log(`calls: modelled ${model.total} for this run's shape (${Object.entries(shape).map(([k, v]) => `${k} ${v}`).join(", ")}) — ` +
      Object.entries(model.legs).map(([k, v]) => `${k} ${Math.round(v)}`).join(", ") +
      `; nominal budget ${CALL_BUDGET}` + (DRY_RUN ? `; the dry-run fixtures answered ${vendor.calls.length} market, coverage and focus read(s)` : ""));
    const ceiling = Math.max(CALL_BUDGET, Math.ceil(model.total * (1 + CALL_OVERRUN_MARGIN)));
    if (stats.calls > ceiling) {
      const over = stats.calls - model.total;
      console.warn(
        `BUDGET: ${stats.calls} attempts against ${model.total} modelled for this run's shape — ` +
        `${over} over (${((over / model.total) * 100).toFixed(1)}%). ` +
        `${stats.rateLimited} of those attempts were 429 retries rather than distinct calls. ` +
        "The budget is what DEADLINE_MS was sized against; a run that exceeds it is " +
        "spending time the chain and card legs were promised.",
      );
    }
  }

  const secs = (ms) => `${(ms / 1000).toFixed(1)}s`;
  if (!stats.calls) {

    console.log(
      "wall clock: no feed call was made, so queueing, wire time and backoff were not " +
      "measured this run — these are absent readings rather than zero ones, and nothing " +
      "about the floor can be concluded from them.");
  } else {
    console.log(
      `wall clock over ${secs(elapsed * 1000)} elapsed, summed per caller: ` +
      `queued ${secs(stats.permitWaitMs)}` +
      ` | wire ${secs(stats.networkMs)}` +
      ` | refused ${secs(stats.rateLimitWaitMs)}` +
      ` (the queue itself was pushed back ${secs(stats.rateLimitQueueMs)}, which is the ` +
      `run-seconds the refusals actually cost)` +
      ` | peak in flight ${permits.stats().peakInFlight}` +
      ` | per call: ${Math.round(stats.permitWaitMs / stats.calls)}ms queued, ` +
      `${Math.round(stats.networkMs / stats.calls)}ms wire`);
  }
  if (stats.networkMs > 0 && permits.stats().peakInFlight <= 1) {
    console.log(
      "  peak in flight was 1, so no round trip ever overlapped another: the feed answers " +
      "faster than the floor issues permits. That is the expected shape at a high floor and it " +
      "means the saving here is the serial delay+network stacking, not concurrency.");
  }

  const verdict = describeFloorVerdict(stats);
  if (verdict) console.log("  " + verdict);

  stages.step("gate");
  if (writeBatchStats.batches || writeBatchStats.off) {
    console.log(`  writes: ${writeBatchStats.keys} key(s) in ${writeBatchStats.batches} batch request(s), ${writeBatchStats.fellBack} written alone after a refusal` +
      (writeBatchStats.off ? `; batching stopped: ${writeBatchStats.off}` : ""));
  }
  let reconciled = null;
  try {
    reconciled = await reconcile();
    (reconciled.ok === false ? console.warn : console.log)("  " + reconciled.said);
  } catch (error) {
    console.warn(`  reconcile: ${error.message}`);
  }
  const health = await runHealthGate({ sessionDate, read: readStored, dry: DRY_RUN, edge: edgeSnapshot,
    annotate: process.env.GITHUB_ACTIONS === "true",
    night: {
      cardsFailed: cardsFailed + extraFailed, deadlineSkipped: deadlineSkipped + extraSkipped,
      planned: byCard.size - (deepen ? deepen.added.size : 0) - [...(deepen ? deepen.keep : [])].filter((t) => byCard.has(t)).length + dossierBuilt.size, rostered: rosterSummary ? rosterSummary.rostered : null,
      rosterWritten: rosterSummary ? rosterSummary.written : (rosterThrew ? false : undefined), enriched: enriched.length,
      neuron: neuronLedger,
      extras: extrasSummary,
      macro: macroNight,
      volaudit: volauditSummary,
    } });
  stages.finish();
  bindStages(null);
  if (health.failures.length) process.exitCode = 1;

  if (metaBody) {
    const outside = stages.outside();
    try {
      await publish("meta", {
        ...metaBody,
        stages: stages.records(),
        ...(outside.length ? { stagesOutside: outside.slice(0, 5) } : {}),
        ...(reconciled && reconciled.asked
          ? { reconcile: { asked: reconciled.asked, differed: reconciled.need.length, resent: reconciled.resent, still: reconciled.still.length, requests: reconciled.requests } }
          : {}),
        health: healthRecord(health),
      });
    } catch (error) {
      console.warn(`  meta: ${error.message}`);
    }
  }
  await reportHealth({ failures: health.failures, applies: health.applies, dry: DRY_RUN, env: process.env });
}
