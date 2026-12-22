import { positioningPage } from "../../shared/flows-pages.js";
import { SECTOR_ORDER } from "../../shared/flows-pos-13f.js";
import { mulberry32 } from "../../shared/flows-stats.js";
import { openBench, still } from "./bench-rig.mjs";

export const NOW = Date.parse("2026-12-19T09:10:00Z");
export const SESSION = "2026-12-18";
export const QUARTER = Object.freeze({ now: "2026-09-30", prior: "2026-06-30" });
export const SHORT = Object.freeze({ "Basic Materials": "Materials", "Communication Services": "Communication", "Consumer Cyclical": "Cyclical", "Consumer Defensive": "Defensive", "Energy": "Energy", "Financial Services": "Financials", "Healthcare": "Health care", "Industrials": "Industrials", "Real Estate": "Real estate", "Technology": "Technology", "Utilities": "Utilities" });
export const SECTORS = SECTOR_ORDER;
const SIZE = [3, 9, 9, 4, 4, 12, 11, 11, 2.4, 32, 2.6], LEAN = [-0.1, 0.4, -0.5, -0.2, 0.5, -0.4, 0.6, -1.1, -0.2, 1.4, -0.3];

const FILERS = ["ASTERWOOD CAPITAL MANAGEMENT LLC", "BRIGHTWATER GROUP INC", "CALDERA ADVISORS LP", "DUNMORE & CO", "EASTFOLD ASSET MANAGEMENT LTD", "FARNHAM PARTNERS LLP", "GRANTHAM VALE CORP /MD/", "HOLLOWAY INVESTMENT MANAGEMENT INC", "IRONGATE CAPITAL LLC", "JUNIPER HILL LP", "KESTREL FUND ADVISORS", "LOWLAND TRUST CO", "MARLOWE STREET CORP", "NORTHWICK GROUP PLC", "OAKHAVEN ADVISERS INC", "PELLWORTH CAPITAL", "QUARRY BANK N.A", "ROOKWOOD ASSOCIATES LLC", "SILVERTON INVESTORS", "TARNFIELD INVESTMENTS INC", "UMBER POINT LP", "VANTREE GLOBAL INC", "VANTREE CAPITAL INC", "WREN HOUSE LTD", "YARROW & SONS LLC", "ZENNOR ASSET MANAGEMENT"];
const days = (n, end) => { const out = []; for (let at = Date.parse(end + "T00:00:00Z"); out.length < n; at -= 864e5) { const d = new Date(at); if (d.getUTCDay() % 6) out.unshift(d.toISOString().slice(0, 10)); } return out; };
const round = (v, k) => Math.round(v * k) / k;

export function posWorld(seed = 20261218) {
  const rnd = mulberry32(seed), wave = () => rnd() + rnd() + rnd() - 1.5, ledger = {};
  FILERS.forEach((n, f) => {
    const book = 4e10 * (1 + 20 * rnd() ** 2), base = SIZE.map((w) => w * (1 + 0.5 * wave())), rows = [];
    for (const q of [1, 0]) base.forEach((w, i) => { if (f % 9 === 4 && i === 8) return; const v = Math.max(0.05, w + (q ? 0 : LEAN[i] * (0.6 + 0.8 * rnd()) + 0.4 * wave())); rows.push([i, q, Math.round(book * v / 100), 10 + Math.floor(rnd() * 60), Math.floor(rnd() * 20), Math.floor(rnd() * 18), Math.floor(rnd() * 5)]); });
    ledger["c" + (100 + f)] = { n, f: f % 3 ? "2026-11-1" + (f % 5) : "2026-11-25", qs: [QUARTER.now, QUARTER.prior], rows };
  });
  ledger.c900 = { n: "OLD BOOK INC", f: "2026-08-14", qs: ["2026-06-30", "2026-03-31"], rows: [[9, 0, 5e9, 10, 1, 1, 0], [9, 1, 4e9, 10, 1, 1, 0]] };
  const shares = (q) => Object.values(ledger).filter((e) => e.qs[0] === QUARTER.now).map((e) => { const own = SECTORS.map((_, i) => e.rows.filter((r) => r[0] === i && r[1] === q).reduce((a, r) => a + r[2], 0)), all = own.reduce((a, b) => a + b, 0); return own.map((v) => 100 * v / all); });
  const now = shares(0), was = shares(1), mean = (list, i) => list.reduce((a, r) => a + r[i], 0) / list.length;
  const moved = (i, k) => Object.values(ledger).filter((e) => e.qs[0] === QUARTER.now).flatMap((e) => e.rows).filter((r) => r[0] === i && r[1] === 0).reduce((a, r) => a + r[k], 0);
  const rotation = { status: "ok", quarter: QUARTER, filers: { tracked: 27, compared: 26, notFiled: 1, unread: 0 }, sectors: SECTORS.map((s, i) => ({ s, wNow: round(mean(now, i), 100), wPrior: round(mean(was, i), 100), dW: round(mean(now, i) - mean(was, i), 100), inc: moved(i, 4), dec: moved(i, 5), pos: moved(i, 3), breadth: round((moved(i, 4) - moved(i, 5)) / moved(i, 3), 1e4) })) };
  const window = days(58, SESSION);
  const insiders = { status: "ok", window: { from: window[0], to: window[57], sessions: 58 }, sectors: SECTORS.map((s, i) => {
    const own = window.map((d, k) => (i === 10 && k === 5 ? [d, null, null] : [d, Math.floor(rnd() * (i === 4 ? 9 : 3 + SIZE[i] / 3) * (k > 47 && i === 10 ? 4 : 1)), Math.floor(rnd() * (3 + SIZE[i] * 0.9))]));
    const buyers = own.reduce((a, d) => a + (d[1] || 0), 0), sellers = own.reduce((a, d) => a + (d[2] || 0), 0);
    return { s, buyers, sellers, net: round((buyers - sellers) / (buyers + sellers), 1e4), days: own };
  }) };
  const ftd = Array.from({ length: 40 }, (_, k) => { const q = Math.round(4e4 * (1 + 9 * rnd())), px = Math.round(800 + rnd() * 9000), share = round(0.42 / (1 + 0.45 * k) + 0.004 * rnd(), 1e4); return { t: "SYP" + (101 + k), sec: k === 3 ? null : SECTORS[k % 11], date: k % 4 ? "2026-11-13" : "2026-11-30", q, pxC: k === 7 ? null : px, notional: k === 7 ? null : Math.round(q * px / 100), adv: Math.round(q / share), share }; });
  const sold = Array.from({ length: 40 }, (_, k) => ({ t: "SYV" + (201 + k), sec: SECTORS[(k * 3) % 11], ratio: round(0.72 - 0.0045 * k, 1e4), ratio10: k === 5 ? null : round(0.45 + 0.25 * rnd(), 1e4) }));
  const shorts = { status: "ok", ftd: { asOf: "2026-11-30", names: 794, sectors: SECTORS.map((s, i) => ({ s, notional: Math.round(2e8 / (1 + i) * (0.5 + rnd())), heavy: 1 + i % 5, n: 40 + i })), top: ftd }, venues: { asOf: "2026-12-17", names: 640, sectors: SECTORS.filter((_, i) => i !== 6).map((s, i) => ({ s, ratio: round(0.33 + 0.3 * rnd(), 1e4), n: i === 8 ? 2 : 6 + i })), top: sold } };
  return { v: 1, sessionDate: SESSION, generatedAt: "2026-12-18T22:41:00.000Z", rotation, filings: { status: "ok", rows: [] }, insiders, shorts, filerLedger: ledger };
}

export function record(t, seed = 77) {
  const n = Number(t.slice(3)), rnd = mulberry32(seed + n);
  if (/^SYP/.test(t) && n < 104) return { t, sessionDate: SESSION, ps: null, why: "absent" };
  const at = { at: NOW - 3600e3, rv: 1 };
  return { t, sessionDate: SESSION, ps: { v: 1, status: "ok", parts: {
    ftd: { ...at, x: { ok: true, rows: days(20, "2026-11-30").reverse().map((d, i) => [d, Math.round(1e3 + rnd() ** 3 * 2e5), i === 4 ? null : Math.round(4000 + 300 * rnd() - 20 * i)]) } },
    svx: { ...at, x: { ok: true, days: days(10, "2026-12-17").reverse().map((d) => { const all = Math.round(1e6 * (1 + rnd())); return [d, Math.round(all * (0.45 + 0.3 * rnd())), all]; }), last: null } },
    ibs: { ...at, x: { ok: true, rows: days(12, "2026-12-11").reverse().map((d) => [d, Math.floor(rnd() * 3), Math.floor(rnd() * 5)]), notional: { withheld: "unit" } } },
  } } };
}

export const HTML = positioningPage({ username: "t", now: NOW });

export async function openPos(browser, { world = null, size = "d", hash = "", patch = {}, answer = null, touch = null, ready = true } = {}) {
  const body = world || posWorld();
  const o = await openBench(browser, { html: HTML, url: "/flows/positioning/" + hash, size, patch, touch, now: NOW, api(u, requests) {
    if (u.pathname !== "/api/flows/positioning") return undefined;
    const t = u.searchParams.get("t"), own = answer ? answer(t, requests) : undefined;
    return own !== undefined ? own : t ? record(t) : body;
  } });
  if (ready) await o.page.waitForFunction(() => { const s = document.getElementById("poStatus"); return s && s.textContent && !/Loading/.test(s.textContent); }, null, { timeout: 15000 });
  await still(o.page);
  return o;
}
