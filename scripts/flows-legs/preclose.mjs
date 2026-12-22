import { CHAIN_MAX_PAGES, CHAIN_PAGE_SIZE, mergeChainPages } from "../../shared/flows-chain.js";
import { printOf } from "../../shared/flows-basis.js";
import { pathFor } from "../../shared/flows-vendor-ops.js";
import { PRECLOSE, QUOTES_KIND, orderNames, precloseAction, quotesKey, snapBody } from "../../shared/flows-preclose.js";
import { FOCUS_FUNDS } from "../../shared/flows-focus.js";
import { INDEX_TICKERS } from "./universe.mjs";

export const CARDED_FUNDS = Object.freeze([...new Set([...INDEX_TICKERS, ...FOCUS_FUNDS])]);

export const PRECLOSE_LANES = 6;

export const PRECLOSE_BEAT_MS = 10 * 60000;

export const PRECLOSE_RETIRE_MAX = 40;

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;

export function universeNames(payload) {
  const list = payload && Array.isArray(payload.t) ? payload.t : [];
  const seen = new Set();
  for (const t of list) if (typeof t === "string" && TICKER.test(t)) seen.add(t);
  return [...seen];
}

export async function readPages(ticker, { uw, budget, expired }) {
  const readPage = async (page) => {
    budget.calls++;
    const rows = await uw(pathFor("option-contracts", { ticker }), {
      exclude_zero_oi_chains: "true",
      limit: CHAIN_PAGE_SIZE,
      ...(page ? { page } : {}),
    });
    return Array.isArray(rows) ? rows : [];
  };
  const first = await readPage(0);
  const pages = [first];
  let next = 1;
  while (pages[pages.length - 1].length >= CHAIN_PAGE_SIZE && pages.length < CHAIN_MAX_PAGES && !expired() && budget.calls < PRECLOSE.MAX_CALLS) {
    let rows;
    try { rows = await readPage(next); } catch { break; }
    next++;
    if (next === 2 && rows.length && mergeChainPages([first, rows]).duplicates === rows.length) continue;
    pages.push(rows);
    if (mergeChainPages(pages).duplicates) break;
  }
  const merged = mergeChainPages(pages);
  return { rows: merged.rows, pages: pages.length, complete: merged.complete };
}

export async function readName(ticker, { day, uw, publish, now, budget, expired, fixture = false }) {
  budget.calls++;
  const state = await uw(pathFor("stock-state", { ticker }));
  const print = printOf({ state, readMs: now() });
  const px = print && print.source === "stock-state" && print.sessionDate === day && print.spot > 0 ? print.spot : null;
  if (px === null) return { status: "noPrint" };
  const chain = await readPages(ticker, { uw, budget, expired });
  const body = snapBody({ ticker, sessionDate: day, at: now(), px, rows: chain.rows, fixture });
  if (!body.twoSided) return { status: "noQuotes" };
  await publish(quotesKey(ticker), body);
  return { status: "written", n: body.n, twoSided: body.twoSided, pages: chain.pages };
}

export async function runPrecloseRead({
  now = () => Date.now(), sleep, uw, readUniverse, listQuotes, publish, retire = null, log = () => {}, clock = null, fixture = false,
  lanes = PRECLOSE_LANES, readToday = null, funds = [],
} = {}) {
  let act = precloseAction(now(), clock);
  if (act.act === "leave") return { status: "left", why: act.why, day: act.day || null };
  while (act.act === "wait") {
    log(`  preclose: the window opens in ${Math.ceil(act.waitMs / 60000)} minute(s); waiting`);
    await sleep(Math.min(act.waitMs, PRECLOSE_BEAT_MS));
    act = precloseAction(now(), clock);
  }
  if (act.act !== "read") return { status: "left", why: act.why, day: act.day || null };
  const { day, endMs } = act;
  const startedAt = now();

  const stored = universeNames(await readUniverse());
  if (!stored.length) return { status: "failed", why: "the stored universe could not be read", day };
  let today = null;
  if (readToday) {
    try { today = await readToday(day); } catch { today = null; }
    if (!Array.isArray(today) || !today.length) today = null;
  }
  const names = orderNames({ funds, today, stored });

  const listed = await listQuotes();
  const already = listed instanceof Map ? listed : new Map();
  const todo = names.filter((t) => already.get(quotesKey(t)) !== day);
  const out = {
    status: "read", day, names: names.length, funds: funds.length, today: today ? today.length : null, stored: stored.length,
    already: names.length - todo.length, todo: todo.length,
    written: 0, noPrint: 0, noQuotes: 0, failed: 0, late: 0, calls: 0, contracts: 0, twoSided: 0, retired: 0, first: [],
  };
  if (!todo.length) return { ...out, status: "left", why: "already read for this session" };

  const budget = { calls: 0 };
  const expired = () => now() >= endMs;
  let next = 0;
  const lane = async () => {
    for (;;) {
      const i = next++;
      if (i >= todo.length) return;
      if (expired() || budget.calls + PRECLOSE.CALLS_PER_NAME > PRECLOSE.MAX_CALLS) { out.late++; continue; }
      const ticker = todo[i];
      try {
        const got = await readName(ticker, { day, uw, publish, now, budget, expired, fixture });
        out[got.status]++;
        if (got.status === "written") { out.contracts += got.n; out.twoSided += got.twoSided; }
      } catch (error) {
        if (error && error.fixtureLeak) throw error;
        out.failed++;
        if (out.first.length < 3) out.first.push(String(error && error.message ? error.message : error).slice(0, 120));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(lanes, todo.length)) }, lane));
  out.calls = budget.calls;

  if (retire) {
    const wanted = new Set(names.map(quotesKey));
    const stale = [...already.keys()].filter((key) => key.startsWith(QUOTES_KIND + ":") && !wanted.has(key)).sort().slice(0, PRECLOSE_RETIRE_MAX);
    for (const key of stale) {
      let gone = null;
      try { gone = await retire(key); } catch { gone = null; }
      if (gone && gone.ok) out.retired++;
    }
  }
  out.ms = now() - startedAt;
  out.done = (out.already + out.written) / names.length >= PRECLOSE.DONE_SHARE;
  return out;
}

export function precloseSaid(out) {
  if (out.status === "left") return `preclose: nothing to do (${out.why})`;
  if (out.status === "failed") return `preclose: FAILED — ${out.why}`;
  const from = `of ${out.names} name(s): ` + (out.today === null ? "no screener read today, " : `${out.today} on today's screener, `) +
    `${out.stored} in the stored universe` + (out.funds ? `, ${out.funds} carded fund(s) first` : "");
  return `preclose ${out.day}: ${out.written} of ${out.todo} name(s) written (${out.contracts} contract(s), ${out.twoSided} two-sided) ${from}; ` +
    `${out.already} already held, ${out.noPrint} without a regular-session print, ${out.noQuotes} without a two-sided quote, ` +
    `${out.failed} failed, ${out.late} left when the window shut, ${out.calls} feed call(s) in ${Math.round(out.ms / 1000)} s` +
    (out.retired ? `, ${out.retired} retired` : "") + (out.first.length ? ` — first failure: ${out.first[0]}` : "");
}
