import { sessionClose } from "../../../shared/flows-freshness.js";
import { QUOTES_KIND, emptyTally, overlayQuotes, precloseMode, quotesKey, usableSnap } from "../../../shared/flows-preclose.js";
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
  const no = (reason, n = 1) => { why[reason] = (why[reason] || 0) + n; };
  let listing = null;
  try { listing = await list(); } catch { listing = null; }
  const keys = listing && listing.keys && typeof listing.keys === "object" ? listing.keys : null;
  if (!keys) {
    no("list-failed", tickers.length);
    return { bodies, why, listed: null };
  }
  const held = [];
  for (const ticker of tickers) {
    const row = keys[quotesKey(ticker)];
    if (!row || row.present === false) no("absent");
    else if (row.sessionDate !== sessionDate) no("session");
    else held.push(ticker);
  }
  await pooled(held, width, async (ticker) => {
    let got = null;
    try { got = await read(quotesKey(ticker)); } catch { got = null; }
    if (!got || got.failed) { no("read-failed"); return; }
    const verdict = usableSnap(got.payload, { ticker, sessionDate, closeMs, allowFixture });
    if (verdict.ok) bodies.set(ticker, got.payload);
    else no(verdict.why);
  });
  return { bodies, why, listed: held.length };
}

export function overlayAll(quantRows, bodies) {
  const rows = new Map();
  const px = new Map();
  let matched = 0, quoted = 0, thin = 0;
  let first = null, last = null;
  for (const ticker of [...bodies.keys()].sort()) {
    const body = bodies.get(ticker);
    const mine = quantRows.get(ticker);
    if (!mine) continue;
    const out = overlayQuotes(mine, body);
    if (!out.usable) { thin++; continue; }
    rows.set(ticker, out.rows);
    px.set(ticker, body.px);
    matched += out.matched;
    quoted += out.quoted;
    const ms = Date.parse(body.generatedAt);
    if (first === null || ms < first) first = ms;
    if (last === null || ms > last) last = ms;
  }
  return { rows, px, matched, quoted, thin, first, last };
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
    const { bodies, why, listed } = await loadPreclose({ tickers, sessionDate, allowFixture: DRY_RUN, ...source });
    const laid = overlayAll(quantRows, bodies);
    const names = {
      chains: tickers.length, listed, held: bodies.size, used: laid.rows.size, thin: laid.thin, matched: laid.matched, quoted: laid.quoted,
      first: laid.first === null ? null : new Date(laid.first).toISOString(), last: laid.last === null ? null : new Date(laid.last).toISOString(), refused: why,
    };
    stages.detail({ held: names.held, used: names.used });
    const said = Object.entries(why).map(([k, v]) => k + " " + v).join(", ");
    if (!laid.rows.size) {
      console.warn(`  preclose: no usable snapshot for ${tickers.length} name(s)${said ? " (" + said + ")" : ""} — the comparison is empty tonight`);
      Object.assign(ctx, { preclose: { mode, pass: null, px: laid.px, names, tally: null } });
      return;
    }
    const pass = QP.preparePass({
      rowsByTicker: laid.rows, sessionDate, rate: quantRate, spotOf: (t) => laid.px.get(t) || null,
      atrOf: quantInputs.atrOf, expiriesOf: quantInputs.expiriesOf, gammaUnit: quantInputs.gammaUnit, cohort: quantInputs.cohort,
    });
    console.log(`  preclose (${mode}): ${laid.rows.size} of ${tickers.length} name(s) carry quotes read before the close, ` +
      `${laid.matched} of ${laid.quoted} quoted contract(s) matched, ${pass.preps.size} name(s) fitted from them` + (said ? `; not used: ${said}` : ""));
    Object.assign(ctx, { preclose: { mode, pass, px: laid.px, names, tally: { post: emptyTally(), pre: emptyTally() } } });
  }, (error) => {
    console.warn(`  preclose: ${error.message} — the cards stand on the quotes read tonight`);
  });
}
