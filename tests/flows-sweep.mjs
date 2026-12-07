import assert from "node:assert/strict";
import * as REAL from "../shared/flows-sweep.js";
import { FLOOR_FUNDS } from "../shared/flows-floor-funds.js";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const failures = [];
const ok = (c, m) => { checks++; if (!c) failures.push(m); };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " against " + JSON.stringify(b));

const TABLE = new Set([...FLOOR_FUNDS.funds, ...FLOOR_FUNDS.etf, ...Object.values(FLOOR_FUNDS.other).flat()]);
const SESSION = "2026-12-04";
const TOP = 6, SLACK = 0.005;

const AMOUNTS = [
  [null, null], [undefined, null], ["", null], [0, 0], ["0", 0], [12, 12], [12.4, 12], [12.5, 13], ["12.5", 13], [" 7 ", 7], ["1234567.49", 1234567],
  [-1, NaN], ["-1", NaN], ["1e3", NaN], ["abc", NaN], ["12,5", NaN], [Infinity, NaN], [NaN, NaN], [true, NaN], [{}, NaN],
];
const CLASSES = [
  [{ ticker: "SPY", issue_type: "ETF" }, "table"], [{ ticker: "xlk", issue_type: "ETF" }, "table"], [{ ticker: "SPXW", issue_type: "Index" }, "table"], [{ ticker: "GLD" }, "table"],
  [{ ticker: "SYE101", issue_type: "ETF", sector: "Technology" }, "etfs"], [{ ticker: "SYI101", issue_type: "Index" }, "indices"], [{ ticker: "SYI102", issue_type: "Common Stock", is_index: true }, "indices"],
  [{ ticker: "SYX101", issue_type: "Common Stock", sector: "Technology" }, "stock:Technology"], [{ ticker: "SYX102", sector: " Energy " }, "stock:Energy"],
  [{ ticker: "SYX103", sector: "" }, "stock:No sector"], [{ ticker: "SYX104", sector: null }, "stock:No sector"], [{ ticker: "BRK.B", sector: "Financial Services" }, "stock:Financial Services"],
  [{ ticker: "" }, null], [{ ticker: "TWO WORDS" }, null], [{ ticker: 101 }, null], [{}, null], [null, null], [{ ticker: "ABCDEFGHIJKLM" }, null],
];

function known(S) {
  for (const [v, want] of AMOUNTS) {
    const got = S.sweepAmount(v);
    ok(Number.isNaN(want) ? Number.isNaN(got) : got === want, "an amount of " + JSON.stringify(v) + " reads " + got + ", the rule gives " + want);
  }
  for (const [row, want] of CLASSES) {
    const got = S.sweepClassOf(row);
    ok((got ? got.key : null) === want, "the row " + JSON.stringify(row) + " is classed " + (got && got.key) + ", the rule gives " + want);
  }
  same(S.sweepParams(0), { order: "premium", order_direction: "desc", limit: 500, offset: 0 }, "the first page is the 500 names of most premium");
  same(S.sweepParams(3, SESSION), { order: "premium", order_direction: "desc", limit: 500, offset: 3, date: SESSION }, "a later page is a page index, dated when asked");
  same(S.sweepParams(1, "12/04/2026"), { order: "premium", order_direction: "desc", limit: 500, offset: 1 }, "a date that is not a calendar day is not sent");
  ok(S.sweepTotal([{ date: "2026-12-03", call_premium: "5", put_premium: "5" }, { date: SESSION, call_premium: "10", put_premium: "20.6", call_volume: "3", put_volume: null }], SESSION).cp === 10, "the market total is the session's own row");
  same(S.sweepTotal([{ date: SESSION, call_premium: "10", put_premium: "20.6", call_volume: "3", put_volume: null }], SESSION), { date: SESSION, cp: 10, pp: 21, cv: 3, pv: null }, "a total keeps a volume it lacks as null");
  ok(S.sweepTotal([{ date: "2026-12-03", call_premium: "5", put_premium: "5" }], SESSION) === null, "a total of another day is no total");
  ok(S.sweepTotal([{ date: SESSION, call_premium: "x", put_premium: "5" }], SESSION) === null, "a total that cannot be read is no total");
  ok(S.sweepTotal(null, SESSION) === null, "no rows is no total");
}

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SECTORS = ["Technology", "Healthcare", "Energy", "Financial Services", "Consumer Cyclical", "", null];
const TABLE_LIST = [...TABLE];
function world(seed) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const amt = () => (r() < 0.04 ? pick([null, "", "abc", -5, "1e3"]) : r() < 0.5 ? String(Math.round(r() * 4e7) / 100) : Math.round(r() * 4e5) * (r() < 0.2 ? 0.5 : 1));
  const rows = [];
  const holes = r() < 0.5;
  const n = 40 + Math.floor(r() * 400);
  for (let i = 0; i < n; i++) {
    const kind = r();
    const cp = amt(), pp = amt();
    const cpn = REAL.sweepAmount(cp), ppn = REAL.sweepAmount(pp);
    const gross = Number.isInteger(cpn) && Number.isInteger(ppn) ? cpn + ppn : 1e6;
    const over = r() < 0.05;
    const bu = r() < 0.06 ? null : Math.round(gross * r() * (over ? 1.4 : 0.6)), be = r() < 0.06 ? null : Math.round(gross * r() * (over ? 1.4 : 0.4));
    const vol = holes && r() < 0.08;
    const base = { call_premium: cp, put_premium: pp, call_volume: vol ? null : String(Math.round(r() * 9000)), put_volume: vol ? null : String(Math.round(r() * 9000)), bullish_premium: bu === null ? null : String(bu), bearish_premium: be === null ? null : String(be) };
    if (kind < 0.12) rows.push({ ticker: pick(TABLE_LIST), issue_type: "ETF", ...base });
    else if (kind < 0.24) rows.push({ ticker: "SYE" + (100 + Math.floor(r() * 60)), issue_type: "ETF", sector: pick(SECTORS), ...base });
    else if (kind < 0.30) rows.push({ ticker: "SYI" + (100 + Math.floor(r() * 20)), issue_type: r() < 0.5 ? "Index" : "Common Stock", is_index: true, ...base });
    else if (kind < 0.97) rows.push({ ticker: "SYX" + (100 + Math.floor(r() * 700)), issue_type: "Common Stock", sector: pick(SECTORS), ...base });
    else rows.push({ ticker: pick(["", "TWO WORDS", 5, "ABCDEFGHIJKLM"]), ...base });
  }
  const read = refAggregate(rows, SESSION, null).total;
  const mode = r();
  const factor = mode < 0.1 ? 0.9 : mode < 0.2 ? 1.001 : 1 + r() * 0.6;
  const vf = r();
  const M = Math.round((read.cp + read.pp) * factor), V = Math.round((read.cv + read.pv) * (vf < 0.15 ? 0.8 : vf < 0.2 ? 0.998 : 1 + r()));
  const totals = mode < 0.28 && mode >= 0.2 ? null : [{ date: "2026-12-03", call_premium: "7", put_premium: "7", call_volume: "1", put_volume: "1" }, { date: SESSION, call_premium: String(Math.round(M * 0.48)), put_premium: String(M - Math.round(M * 0.48)), call_volume: r() < 0.1 ? null : String(Math.round(V / 2)), put_volume: String(V - Math.round(V / 2)) }];
  return { rows, totals, truncated: r() < 0.1, errors: r() < 0.05 ? ["a page failed"] : [] };
}

function refAmount(v) {
  if (v === null || v === undefined || v === "") return { absent: true };
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? { n: Math.round(v) } : { bad: true };
  if (typeof v === "string" && /^\s*\d+(\.\d+)?\s*$/.test(v)) return { n: Math.round(Number(v)) };
  return { bad: true };
}
function refAggregate(rows, session, totals, { truncated = false, errors = [], pages = 1 } = {}) {
  const first = new Map();
  const outcome = { bad: 0, dup: 0 };
  for (const row of rows) {
    const t = row && typeof row.ticker === "string" ? row.ticker.trim().toUpperCase() : "";
    if (!/^[A-Z0-9.^/-]{1,12}$/.test(t)) { outcome.bad++; continue; }
    if (first.has(t)) { outcome.dup++; continue; }
    first.set(t, row);
  }
  const buckets = new Map();
  const zero = () => ({ cp: 0, pp: 0, cv: 0, pv: 0, bu: 0, be: 0, n: 0, sided: 0, vols: 0, badSides: 0, top: [] });
  for (const [t, row] of first) {
    const cp = refAmount(row.call_premium), pp = refAmount(row.put_premium);
    if (!("n" in cp) || !("n" in pp)) { outcome.bad++; continue; }
    const type = typeof row.issue_type === "string" ? row.issue_type.trim() : "";
    const key = TABLE.has(t) ? "table" : type === "ETF" ? "etfs" : type === "Index" || row.is_index === true ? "indices" : "stock:" + (typeof row.sector === "string" && row.sector.trim() ? row.sector.trim() : "No sector");
    if (!buckets.has(key)) buckets.set(key, zero());
    const b = buckets.get(key);
    b.cp += cp.n; b.pp += pp.n; b.n += 1;
    const cv = refAmount(row.call_volume), pv = refAmount(row.put_volume);
    if ("n" in cv && "n" in pv) { b.cv += cv.n; b.pv += pv.n; b.vols += 1; }
    const bu = refAmount(row.bullish_premium), be = refAmount(row.bearish_premium);
    let net = null, sided = null;
    if ("n" in bu && "n" in be) {
      if (bu.n + be.n <= cp.n + pp.n + 1) { b.bu += bu.n; b.be += be.n; b.sided += 1; net = bu.n - be.n; sided = bu.n + be.n; } else b.badSides += 1;
    }
    if (key !== "table") b.top.push([t, cp.n + pp.n, net, sided]);
  }
  const strip = (b) => ({ cp: b.cp, pp: b.pp, cv: b.cv, pv: b.pv, bu: b.bu, be: b.be, n: b.n, sided: b.sided, vols: b.vols, badSides: b.badSides });
  const table = buckets.get("table") || zero();
  const total = zero();
  for (const b of buckets.values()) for (const k of Object.keys(strip(b))) total[k] += b[k];
  const classes = {};
  for (const key of [...buckets.keys()].filter((k) => k !== "table").sort()) {
    const b = buckets.get(key);
    classes[key] = { ...strip(b), top: b.top.slice().sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).slice(0, TOP) };
  }
  let market = null;
  const hit = Array.isArray(totals) ? totals.find((x) => x && x.date === session) : null;
  if (hit) {
    const a = refAmount(hit.call_premium), b = refAmount(hit.put_premium), c = refAmount(hit.call_volume), d = refAmount(hit.put_volume);
    if ("n" in a && "n" in b) market = { date: session, cp: a.n, pp: b.n, cv: "n" in c ? c.n : null, pv: "n" in d ? d.n : null };
  }
  const readP = total.cp + total.pp;
  let rest = null, why = null;
  if (!rows.length) why = errors.length ? "failed" : "not_read";
  else if (!market) why = "no_total";
  else {
    const left = market.cp + market.pp - readP;
    if (left < -SLACK * (market.cp + market.pp)) why = "over";
    else {
      const mv = market.cv !== null && market.pv !== null ? market.cv + market.pv : null;
      const lv = mv !== null && total.vols === total.n ? mv - total.cv - total.pv : null;
      rest = { prem: Math.max(0, left), vol: lv === null || lv < -SLACK * mv ? null : Math.max(0, lv) };
    }
  }
  if (truncated && !why) why = "truncated";
  return {
    v: 1, session, status: !rows.length ? "unavailable" : truncated ? "partial" : "ok", why,
    read: { pages, rows: rows.length, used: total.n, bad: outcome.bad, dup: outcome.dup, truncated: Boolean(truncated), errors: errors.slice(0, 4) },
    table: strip(table), total: strip(total), classes, market, rest,
  };
}

async function paging(S) {
  const page = (n, from) => Array.from({ length: n }, (_, i) => ({ ticker: "SYX" + (from + i), call_premium: "1", put_premium: "1", extra: "dropped" }));
  let asked = [];
  let got = await S.sweepPages(async (p) => { asked.push(p); return { rows: p < 2 ? page(500, p * 500) : page(37, 1000) }; }, 16);
  same([asked, got.pages, got.rows.length, got.truncated, got.errors], [[0, 1, 2], 3, 1037, false, []], "the sweep reads full pages until a short one");
  ok(got.rows.every((x) => !("extra" in x) && "bullish_premium" in x), "and keeps each row's own fields alone");
  asked = [];
  got = await S.sweepPages(async (p) => { asked.push(p); return { rows: page(500, p * 500) }; }, 4);
  same([asked, got.pages, got.truncated], [[0, 1, 2, 3], 4, true], "a sweep that reaches its page cap with full pages says it was cut short");
  asked = [];
  got = await S.sweepPages(async (p) => { asked.push(p); return { rows: page(500, 0) }; }, 16);
  same([asked, got.pages, got.truncated, got.errors], [[0, 1], 2, false, ["a page repeated"]], "a page that repeats the last stops the sweep and says so");
  got = await S.sweepPages(async (p) => { if (p === 1) throw new Error("timed out"); return { rows: page(500, p * 500) }; }, 16);
  same([got.pages, got.rows.length, got.errors], [1, 500, ["timed out"]], "a failed page keeps the pages before it and names the failure");
  got = await S.sweepPages(async () => ({ error: "http_429" }), 16);
  same([got.pages, got.rows.length, got.errors], [0, 0, ["http_429"]], "a refused first page reads nothing and names the refusal");
  got = await S.sweepPages(async () => ({ nope: 1 }), 16);
  same([got.pages, got.errors], [0, ["unshaped"]], "an answer with no rows is named unshaped");
}

function fitting(S) {
  const w = world(7);
  const full = S.sweepAggregate(w.rows, { session: SESSION, totals: w.totals });
  const size = (o) => new TextEncoder().encode(JSON.stringify(o)).length;
  ok(S.fitSweep(full, size(full) + 10) === full, "a sweep under its budget is kept as it is");
  const cap = Math.floor(size(full) * 0.7);
  const fit = S.fitSweep(full, cap);
  ok(size(fit) <= cap || fit.shed === TOP, "a sweep over its budget sheds the names behind each class until it fits: " + size(fit) + " against " + cap);
  ok(Object.keys(fit.classes).join() === Object.keys(full.classes).join() && Object.keys(full.classes).every((k) => ["cp", "pp", "cv", "pv", "bu", "be", "n", "sided"].every((f) => fit.classes[k][f] === full.classes[k][f])), "and never a class or a dollar of one");
  ok(fit.shed >= 1 && Object.values(fit.classes).every((c) => c.top.length <= TOP - fit.shed), "and says how many names it shed: " + fit.shed);
  ok(JSON.stringify({ ...fit, classes: null, shed: null }) === JSON.stringify({ ...full, classes: null, shed: null }), "the totals, the market and the remainder are untouched");
}

async function run(S) {
  const mark = failures.length;
  known(S);
  for (let seed = 1; seed <= 300; seed++) {
    const w = world(seed);
    const got = S.sweepAggregate(w.rows, { session: SESSION, totals: w.totals, pages: 1, truncated: w.truncated, errors: w.errors });
    const want = refAggregate(w.rows, SESSION, w.totals, { truncated: w.truncated, errors: w.errors });
    same(got, want, "world " + seed + ": the sweep against the independent sum");
    const parts = Object.values(got.classes).reduce((a, c) => a + c.cp + c.pp, 0) + got.table.cp + got.table.pp;
    ok(parts === got.total.cp + got.total.pp, "world " + seed + ": the classes and the fund table add to the total read");
    if (got.rest) ok(got.rest.prem === Math.max(0, got.market.cp + got.market.pp - parts) && got.why !== "over", "world " + seed + ": the remainder is the market less every class read");
  }
  const empty = S.sweepAggregate([], { session: SESSION, totals: null, errors: ["http_500"] });
  same([empty.status, empty.why, empty.rest], ["unavailable", "failed", null], "a sweep that read nothing is unavailable and says it failed");
  same([S.sweepAggregate([], { session: SESSION }).why], ["not_read"], "and one that was not asked says so");
  await paging(S);
  fitting(S);
  return failures.slice(mark);
}

const base = await run(REAL);
if (base.length) { console.error(base.slice(0, 12).join("\n")); console.error("flows-sweep: " + base.length + " failures"); process.exit(1); }

const MUTANTS = [
  ["a fund-table name counted as a class of its own", 'if (TABLE.has(t)) return { key: "table", t };', 'if (false) return { key: "table", t };'],
  ["a duplicate counted twice", "if (seen.has(c.t)) { dup++; continue; }", "if (false) { dup++; continue; }"],
  ["sides past the premium kept", "if (bu + be <= cp + pp + 1)", "if (true)"],
  ["an absent premium read as zero", 'if (v === null || v === undefined || v === "") return null;', 'if (v === null || v === undefined || v === "") return 0;'],
  ["an exponent read as a number", "if (typeof v === \"string\" && !/^\\s*\\d+(\\.\\d+)?\\s*$/.test(v)) return NaN;", "if (typeof v === \"string\" && !/^\\s*[\\d.e+-]+\\s*$/.test(v)) return NaN;"],
  ["a negative amount kept", "if (!Number.isFinite(n) || n < 0) return NaN;", "if (!Number.isFinite(n)) return NaN;"],
  ["the index flag ignored", 'if (type === "Index" || row.is_index === true) return { key: "indices", t };', 'if (type === "Index") return { key: "indices", t };'],
  ["a blank sector filed as its own sector", "row.sector.trim() ? row.sector.trim() : SWEEP_NO_SECTOR", "row.sector.trim() !== undefined ? row.sector.trim() : SWEEP_NO_SECTOR"],
  ["the market total of another day", 'const hit = list.find((r) => r && typeof r.date === "string" && r.date === session);', 'const hit = list.find((r) => r && typeof r.date === "string");'],
  ["the over check left out", 'if (prem < -SWEEP_SLACK * (market.cp + market.pp)) why = "over";', 'if (false) why = "over";'],
  ["a volume remainder from partial volumes", "const vol = mv !== null && total.vols === total.n ? mv", "const vol = mv !== null ? mv"],
  ["an impossible volume remainder drawn as zero", "vol: vol === null || vol < -SWEEP_SLACK * mv ? null : Math.max(0, vol)", "vol: vol === null ? null : Math.max(0, vol)"],
  ["the names behind a class unsorted", "top: g.top.sort(byPrem).slice(0, SWEEP_TOP)", "top: g.top.slice(0, SWEEP_TOP)"],
  ["a cut sweep called whole", 'status: !list.length ? "unavailable" : truncated ? "partial" : "ok"', 'status: !list.length ? "unavailable" : "ok"'],
  ["a page offset as a row offset", "offset: page,", "offset: page * SWEEP_READ.limit,"],
  ["a short page read past", "if (got.rows.length < SWEEP_READ.limit) break;", "if (got.rows.length === 0) break;"],
  ["a repeated page read again", 'if (!added) { errors.push("a page repeated"); break; }', "if (false) { break; }"],
  ["the cap never reported", "if (page === maxPages - 1) truncated = true;", "if (false) truncated = true;"],
  ["fitting drops a class", "for (const k of Object.keys(out.classes)) out.classes[k] = { ...out.classes[k], top: out.classes[k].top.slice(0, keep) };", "for (const k of Object.keys(out.classes).slice(0, 1)) delete out.classes[k];"],
];
let killed = 0;
for (const [name, from, to] of MUTANTS) {
  let caught = null;
  try {
    const M = await loadMutated("shared/flows-sweep.js", [[from, to]], { salt: killed + 1 });
    const bad = await run(M);
    caught = bad.length ? bad[0] : null;
  } catch (e) { caught = "threw: " + String(e.message).split("\n")[0]; }
  if (process.env.SWEEP_SHOW === "1") console.log("  planted " + name + ": " + (caught || "NOT CAUGHT").slice(0, 140));
  assert.ok(caught !== null, "THE PLANTED WRONG BUILD \"" + name + "\" PASSES THE SWEEP SUITE");
  killed++;
}
failures.length = 0;
console.log("flows-sweep: " + checks + " checks, " + killed + " planted wrong builds killed");
