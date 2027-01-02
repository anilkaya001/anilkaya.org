import { politicalPage } from "../../shared/flows-pages.js";
import { trailBody } from "../../shared/flows-political-trail.js";
import { mulberry32 } from "../../shared/flows-stats.js";
import { openBench, still } from "./bench-rig.mjs";

export const NOW = Date.parse("2026-12-19T09:10:00Z"), SESSION = "2026-12-18", WINDOW = Object.freeze({ from: "2026-09-19", to: SESSION });
const DAY = 864e5, HOLIDAY = new Set(["2026-11-26"]);
export const at = (d) => Date.parse(d + "T00:00:00Z") / DAY;
export const plus = (d, n) => new Date((at(d) + n) * DAY).toISOString().slice(0, 10);

export const BANDS = Object.freeze([[1001, 15000, "$1K to $15K"], [15001, 50000, "$15K to $50K"], [50001, 100000, "$50K to $100K"], [100001, 250000, "$100K to $250K"], [250001, 500000, "$250K to $500K"], [500001, 1000000, "$500K to $1M"], [1000001, 5000000, "$1M to $5M"]]);
export const OPEN = Object.freeze([50000001, null, "over $50M"]);
const PEOPLE = [["Alma Quillfeather", "AQ", "house", "House"], ["Boris Tanglewood", "BT", "senate", "Senate"], ["Celia Moorhen", "CM", "house", "House"], ["Dorian Ashgrove", "DA", "executive", "Executive"], ["Edda Farnley", "EF", null, ""]];
const LEFT_OUT = 4, SILENT = 9, WIDE_OPEN = 2, ONLY_BOUGHT = 6, ONLY_SOLD = 7, NO_RANGE = 12;

export function politicalWorld(seed = 20261218) {
  const rnd = mulberry32(seed), pick = (list) => list[Math.floor(rnd() * list.length)], panels = new Map(), assets = [], own = new Map(), recent = [];
  for (let i = 0; i < 34; i++) {
    const t = "SYQ" + (101 + i), n = Math.max(3, 15 - Math.floor(i / 2)), trades = [];
    for (let k = 0; k < n; k++) {
      const filed = plus(WINDOW.from, 6 + Math.floor(rnd() * 84)), delay = 3 + Math.floor(rnd() * 44), p = pick(PEOPLE), side = i === ONLY_BOUGHT ? "buy" : i === ONLY_SOLD ? "sell" : rnd() < 0.5 ? "buy" : "sell";
      trades.push({ side, band: i === WIDE_OPEN && !k ? OPEN : BANDS[Math.min(6, Math.floor(rnd() ** 2 * 7))], txn: plus(filed, -delay), filed, p, delay });
    }
    if (i === WIDE_OPEN) trades[0].side = "buy";
    const bands = (side) => trades.filter((x) => x.side === side).map((x) => x.band), sum = (list, k) => list.reduce((a, b) => a + (b[k] ?? b[0]), 0), mid = (list) => list.reduce((a, b) => a + (b[1] === null ? b[0] : (b[0] + b[1]) / 2), 0), late = trades.map((x) => x.delay).sort((a, b) => a - b);
    const row = { t, buys: bands("buy").length, sells: bands("sell").length, filers: new Set(trades.map((x) => x.p[0])).size + (i === 3 ? 9 : 0), medianLagDays: i === 11 ? null : (late[(n - 1) >> 1] + late[n >> 1]) / 2, openBands: i === WIDE_OPEN ? 1 : 0, bought: mid(bands("buy")), boughtLo: sum(bands("buy"), 0), boughtHi: i === NO_RANGE ? null : sum(bands("buy"), 1), sold: mid(bands("sell")) };
    assets.push(row);
    const kept = i === SILENT ? trades.map((x) => ({ ...x, txn: plus(x.txn, -200), filed: plus(x.filed, -200) })) : trades;
    if (i !== LEFT_OUT) panels.set(t, { trades: kept.map((x) => ({ side: x.side, amountLow: x.band[0], amountHigh: x.band[1], txnDate: x.txn, filedDate: x.filed, member: x.p[0], chamber: x.p[2] })) });
    own.set(t, { row, trades: i === LEFT_OUT || i === SILENT ? [] : trades, read: i !== LEFT_OUT });
  }
  for (let k = 0; k < 22; k++) {
    const filed = plus(SESSION, -Math.floor(k / 4)), delay = 5 + Math.floor(rnd() * 40), p = pick(PEOPLE), band = k === 3 ? OPEN : pick(BANDS), side = k === 5 ? "exchange" : rnd() < 0.5 ? "buy" : "sell";
    recent.push({ t: k % 7 === 6 ? null : "SYR" + (301 + k), side, lo: band[0], hi: band[1], txnDate: plus(filed, -delay), filedDate: filed, who: p[0], memberType: p[2], band, p, delay });
  }
  assets.push({ t: "SPY", buys: 60, sells: 40, filers: 22, medianLagDays: 9, bought: 1, boughtLo: 1, boughtHi: 1, sold: 0 });
  const payload = { sessionDate: SESSION, window: WINDOW, filings: 1126, latestFiled: SESSION, assets: { status: "ok", seen: 340, rows: assets }, clusters: { rows: [] }, recent: { rows: recent.map(({ band, p, delay, ...r }) => (void band, void p, void delay, r)) }, late: { rows: [] } };
  return { payload, panels, own, recent, body: trailBody(payload, panels, { late: false }) };
}

export function laterBody({ payload, panels }, t, climber) {
  const band = BANDS[3], txn = plus(SESSION, -6), who = "Alma Quillfeather", trade = { side: "buy", amountLow: band[0], amountHigh: band[1], txnDate: txn, filedDate: SESSION, member: who, chamber: "house" };
  const rows = payload.assets.rows.map((r) => (r.t === climber ? { ...r, buys: r.buys + 40 } : r)), recent = [{ t: "SYR399", side: "buy", lo: band[0], hi: band[1], txnDate: txn, filedDate: SESSION, who, memberType: "house" }, ...payload.recent.rows];
  return trailBody({ ...payload, assets: { ...payload.assets, rows }, recent: { rows: recent } }, new Map([...panels, [t, { trades: [...panels.get(t).trades, trade] }]]), { late: false });
}

export const HTML = politicalPage({ username: "t", now: NOW });
export const SESSIONS = (() => { const out = []; for (let d = SESSION; out.length < 60; d = plus(d, -1)) { const w = new Date(at(d) * DAY).getUTCDay(); if (w % 6 && !HOLIDAY.has(d)) out.unshift(d); } return out; })();
export function closesOf(t, n = 60) {
  const rnd = mulberry32(Number(t.slice(3)) * 31);
  let v = 40 + 200 * rnd();
  return { d: SESSION, c: Array.from({ length: n }, () => Math.round((v *= 1 + 0.03 * (rnd() - 0.5)) * 100) / 100) };
}
export const BARE = "SYQ106";

export async function openPolitical(browser, { world = null, size = "d", hash = "", patch = {}, answer = null, ready = true } = {}) {
  const body = (world || politicalWorld()).body;
  const o = await openBench(browser, { html: HTML, url: "/flows/political/" + hash, size, patch, now: NOW, api(u, requests) {
    if (u.pathname === "/api/flows/closes") { const t = u.searchParams.get("t"); return { names: t === BARE ? {} : { [t]: closesOf(t) } }; }
    if (u.pathname !== "/api/flows/political") return undefined;
    const own = answer ? answer(u, requests) : undefined;
    return own === undefined ? body : own;
  } });
  if (ready) await o.page.waitForFunction(() => { const s = document.getElementById("plStatus"); return s && s.textContent && !/Loading/.test(s.textContent); }, null, { timeout: 15000 });
  await still(o.page);
  return o;
}
