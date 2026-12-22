import { sessionClose } from "../../../shared/flows-freshness.js";
import { QUOTES_KIND, emptyCards, emptyTally, overlayQuotes, precloseMode, quotesKey, usableSnap } from "../../../shared/flows-preclose.js";
import * as QP from "../../flows-quant-pipeline.mjs";
import { DRY_RUN } from "../flags.mjs";
import { fakePreclose } from "../fixtures.mjs";
import { listStored, readStored } from "../store.mjs";

export const PRECLOSE_READ_WIDTH = 8;

async function pooled(items, width, work) {
  let next = 0;
  const lane = async () => { while (next < items.length) await work(items[next++]); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(width, items.length)) }, lane));
}

export async function loadPreclose({
  tickers, sessionDate, list = () => listStored([QUOTES_KIND]), read = readStored, width = PRECLOSE_READ_WIDTH, allowFixture = false,
} = {}) {
  const closeMs = sessionClose(sessionDate);
  const bodies = new Map();
  const why = {};
  const whyOf = new Map();
  const no = (reason, n = 1) => { why[reason] = (why[reason] || 0) + n; };
  let listing = null;
  try { listing = await list(); } catch { listing = null; }
  const keys = listing && listing.keys && typeof listing.keys === "object" ? listing.keys : null;
  if (!keys) {
    no("list-failed", tickers.length);
    for (const ticker of tickers) whyOf.set(ticker, "none");
    return { bodies, why, listed: null, whyOf };
  }
  const held = [];
  for (const ticker of tickers) {
    const row = keys[quotesKey(ticker)];
    if (!row || row.present === false) { no("absent"); whyOf.set(ticker, "absent"); }
    else if (row.sessionDate !== sessionDate) { no("session"); whyOf.set(ticker, "absent"); }
    else held.push(ticker);
  }
  await pooled(held, width, async (ticker) => {
    let got = null;
    try { got = await read(quotesKey(ticker)); } catch { got = null; }
    if (!got || got.failed) { no("read-failed"); whyOf.set(ticker, "unusable"); return; }
    const verdict = usableSnap(got.payload, { ticker, sessionDate, closeMs, allowFixture });
    if (verdict.ok) bodies.set(ticker, got.payload);
    else { no(verdict.why); whyOf.set(ticker, "unusable"); }
  });
  return { bodies, why, listed: held.length, whyOf };
}

export function overlayAll(quantRows, bodies) {
  const rows = new Map();
  const px = new Map();
  const at = new Map();
  const thinned = new Set();
  let matched = 0, quoted = 0, thin = 0;
  let first = null, last = null;
  for (const ticker of [...bodies.keys()].sort()) {
    const body = bodies.get(ticker);
    const mine = quantRows.get(ticker);
    if (!mine) continue;
    const out = overlayQuotes(mine, body);
    if (!out.usable) { thin++; thinned.add(ticker); continue; }
    rows.set(ticker, out.rows);
    px.set(ticker, body.px);
    at.set(ticker, body.generatedAt);
    matched += out.matched;
    quoted += out.quoted;
    const ms = Date.parse(body.generatedAt);
    if (first === null || ms < first) first = ms;
    if (last === null || ms > last) last = ms;
  }
  return { rows, px, at, thinned, matched, quoted, thin, first, last };
}

export function fundQuotesOf({ mode, sessionDate, ...source }) {
  const closeMs = sessionClose(sessionDate);
  return async (tickers) => {
    if (mode !== "cards") return { bodies: new Map(), whyOf: new Map(), closeMs };
    const { bodies, whyOf } = await loadPreclose({ tickers, sessionDate, ...source });
    return { bodies, whyOf, closeMs };
  };
}

function dryPreclose(tickers, { quantRows, sessionDate, spotOf }) {
  const closeMs = sessionClose(sessionDate);
  const fake = new Map(tickers.map((t) => [t, fakePreclose(t, quantRows.get(t), { sessionDate, closeMs, px: spotOf(t) })]));
  const keys = {};
  for (const [t, body] of fake) if (body) keys[quotesKey(t)] = { present: true, sessionDate: body.sessionDate };
  return {
    list: async () => ({ keys }),
    read: async (key) => ({ payload: fake.get(key.slice(QUOTES_KIND.length + 1)) || null }),
  };
}

export async function runPreclose(ctx) {
  const { stages, sessionDate, quantRows, quantRate, quantInputs } = ctx;
  const mode = precloseMode(process.env.FLOWS_PRECLOSE);
  const ready = Boolean(quantRows && quantRows.size && quantRate && quantInputs);
  if (mode === "off" || !ready) {
    stages.skip("preclose", mode === "off" ? "FLOWS_PRECLOSE is off" : "no chains tonight");
    return;
  }
  await stages.run("preclose", async () => {
    const tickers = [...quantRows.keys()].sort();
    const source = DRY_RUN ? dryPreclose(tickers, { quantRows, sessionDate, spotOf: quantInputs.spotOf }) : {};
    const fundQuotes = fundQuotesOf({ mode, sessionDate, ...(DRY_RUN ? { list: async () => ({ keys: {} }) } : {}) });
    const { bodies, why, listed, whyOf } = await loadPreclose({ tickers, sessionDate, allowFixture: DRY_RUN, ...source });
    const laid = overlayAll(quantRows, bodies);
    for (const ticker of laid.thinned) whyOf.set(ticker, "thin");
    const closeMs = sessionClose(sessionDate);
    const names = {
      chains: tickers.length, listed, held: bodies.size, used: laid.rows.size, thin: laid.thin, matched: laid.matched, quoted: laid.quoted,
      first: laid.first === null ? null : new Date(laid.first).toISOString(), last: laid.last === null ? null : new Date(laid.last).toISOString(), refused: why,
    };
    stages.detail({ held: names.held, used: names.used });
    const said = Object.entries(why).map(([k, v]) => k + " " + v).join(", ");
    if (!laid.rows.size) {
      console.warn(`  preclose: no usable snapshot for ${tickers.length} name(s)${said ? " (" + said + ")" : ""} — the comparison is empty tonight`);
      Object.assign(ctx, { preclose: { mode, pass: null, px: laid.px, at: laid.at, closeMs, whyOf, names, tally: null, cards: emptyCards(), fundQuotes } });
      return;
    }
    const pass = QP.preparePass({
      rowsByTicker: laid.rows, sessionDate, rate: quantRate, spotOf: (t) => laid.px.get(t) || null,
      atrOf: quantInputs.atrOf, expiriesOf: quantInputs.expiriesOf, gammaUnit: quantInputs.gammaUnit, cohort: quantInputs.cohort,
    });
    console.log(`  preclose (${mode}): ${laid.rows.size} of ${tickers.length} name(s) carry quotes read before the close, ` +
      `${laid.matched} of ${laid.quoted} quoted contract(s) matched, ${pass.preps.size} name(s) fitted from them` + (said ? `; not used: ${said}` : ""));
    Object.assign(ctx, { preclose: { mode, pass, px: laid.px, at: laid.at, closeMs, whyOf, names, tally: { post: emptyTally(), pre: emptyTally() }, cards: emptyCards(), fundQuotes } });
  }, (error) => {
    console.warn(`  preclose: ${error.message} — the cards stand on the quotes read tonight`);
  });
}
