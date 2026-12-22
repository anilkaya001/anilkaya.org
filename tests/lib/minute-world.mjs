export const DAY = "2026-03-18", OPEN = 990;
const two = (n) => String(n).padStart(2, "0");
export const stampOf = (m, day = DAY) => { const t = new Date(Date.parse(day + "T00:00:00Z") + (m - 180) * 6e4); return t.toISOString().slice(0, 19) + "Z"; };

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export function sessionsBack(day, n) {
  const out = [];
  for (let t = Date.parse(day + "T12:00:00Z"); out.length < n; t -= 864e5) { const d = new Date(t); if (d.getUTCDay() % 6) out.push(d.toISOString().slice(0, 10)); }
  return out.reverse();
}

export function world(o = {}) {
  const r = rng(o.seed || 7), day = o.day || DAY, n = o.names || 420, last = o.last === undefined ? OPEN + 390 : o.last;
  const t = [], ncp = [], npp = [];
  let c = 0, p = 0;
  for (let m = OPEN; m <= last; m += 5) { c += 4e6 * gauss(r) + 3e5; p += 3e6 * gauss(r) - 2e5; t.push(stampOf(m, day)); ncp.push(Math.round(c)); npp.push(Math.round(p)); }
  const live = { v: 1, session: day, tide: { status: "ok", t, ncp, npp } };
  const ledger = { v: 1, status: "ok", cols: ["d", "netCall", "netPut", "net", "close", "open"], days: sessionsBack(day, 252).slice(0, -1).map((d) => { const a = Math.round(1.6e8 * gauss(r)), b = Math.round(1.2e8 * gauss(r)); return [d, a, b, a - b, 500, 499]; }) };
  const names = Array.from({ length: n }, (_, i) => "SY" + "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(i / 1000)] + String(i % 1000).padStart(3, "0"));
  const iv = names.map(() => 0.2 + 0.7 * r()), z = names.map((_, i) => gauss(r) * (i % 40 === 0 ? 2.6 : i % 4 === 1 ? 0 : 0.62)).map((v, i) => ({ 2: 8.02, 42: 8.05, 82: 8.08 })[i] || v);
  const universe = { v: 1, sessionDate: day, t: names, units: { chg: ["fraction", 10000], iv30p: ["vol", 1000], rd: ["sessions", 1] }, cols: { chg: names.map((_, i) => Math.round(1e4 * z[i] * iv[i] / Math.sqrt(252))), iv30p: iv.map((v) => Math.round(v * 1000)), rd: names.map((_, i) => (i % 80 === 0 ? 0 : i % 9 === 0 ? null : 5 + (i % 40))) } };
  const roots = ["SPXW", "SPX", "SPY", "QQQ", ...names.filter((_, i) => i % 40 === 0)], rows = [];
  for (let i = 0; i < 180; i++) { const prem = Math.round(2e5 + 9e6 * r() ** 3), k = r(), ask = Math.round(prem * k), stated = r() > 0.12; rows.push({ t: roots[Math.floor(roots.length * r() ** 1.7)], cp: r() > 0.42 ? "C" : "P", prem, askPrem: stated ? ask : 0, bidPrem: stated ? prem - ask : 0 }); }
  const alerts = { v: 2, session: day, sessionDate: day, rows, seen: 611 };
  const fields = ["px", "chg", "iv30p"], strips = { v: 1, session: day, fields, rows: Object.fromEntries(names.slice(0, 126).map((q, i) => [q, [100, z[i] * iv[i] / Math.sqrt(252), iv[i]]])) };
  const vol = { v: 1, session: day, index: { SPY: { status: "ok", v1: 0.15, v5: 0.12, v7: 0.115, v14: 0.125, v30: 0.142, v60: 0.155, v90: 0.163, v180: 0.178, v365: 0.193, iv30: 0.142, ivRank: 21.4, rv: 0.188 } } };
  const ahead = []; for (let u = Date.parse(day + "T12:00:00Z") + 864e5; ahead.length < 16; u += 864e5) { const d = new Date(u); if (d.getUTCDay() % 6) ahead.push(d.toISOString().slice(0, 10)); }
  const expiries = [1, 2, 3, 4, 5, 6, 8, 13].map((k) => ({ expiry: ahead[k - 1], dte: Math.round((Date.parse(ahead[k - 1]) - Date.parse(day)) / 864e5), sessions: k, T: k / 252, smile: { atmIv: 0.12 + 0.004 * k + (k === 5 ? 0.012 : 0) } }));
  const bars = (seed) => { const q = rng(seed); let px = 100; return sessionsBack(day, 252).map((d) => { const o0 = px; px *= Math.exp(0.02 * gauss(q)); return [d, o0, Math.max(o0, px) * 1.006, Math.min(o0, px) * 0.994, px, Math.round(1e6 * (0.5 + q()))]; }); };
  const spy = { v: 3, ticker: "SPY", sessionDate: day, panels: { context: { candles: bars(3) }, volContext: { ivRank: { rows: sessionsBack(day, 60).reverse().map((d, i) => ({ date: d, vol: 0.142 + 0.06 * Math.abs(Math.sin(i * 1.7)) * (i ? 1 : 0), rank1y: 20 + i })) } } }, engine: { asOf: day, expiries }, x: { vol: { rv21: 0.19 } } };
  const events = { v: 2, sessionDate: day, rows: [{ t: names[3], d: ahead[1] }, { t: names[4], d: ahead[1] }, { t: names[5], d: ahead[6] }, { t: names[6], d: ahead[15] }], macro: { status: "ok", rows: [{ day: ahead[0], event: "Retail Sales, M/M%" }, { day: ahead[1], event: "Conference Bd - Consumer Confidence" }, { day: ahead[2], event: "CPI, Y/Y%" }, { day: ahead[2], event: "CPI, M/M%" }, { day: ahead[4], event: "FOMC Rate Decision" }, { day: ahead[4], event: "Import prices" }] } };
  const cardOf = (q) => ({ v: 3, ticker: q, sessionDate: day, panels: { context: { candles: bars(q.length * 31 + Number(q.slice(3)) || 5) } } });
  return { day, names, ahead, live, pulse: null, ledger, universe, alerts, strips, vol, spy, events, cardOf, card: null, list: [], now: Date.parse(day + "T00:00:00Z") + (OPEN + 390 + 45 - 180) * 6e4 };
}
