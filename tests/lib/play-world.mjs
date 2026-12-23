import { readFileSync } from "node:fs";
import { isSession } from "../../shared/flows-quant-time.js";

export const NAME = "SYA101", DAY = "2026-12-18", LIVE = "2026-12-21";
export const DONE = Date.parse(DAY + "T21:40:00Z"), AT = Date.parse(LIVE + "T19:30:00Z");
const FIX = JSON.parse(readFileSync(new URL("../fixtures-odds.json", import.meta.url), "utf8"));
const copy = (v) => JSON.parse(JSON.stringify(v));
const step = (iso, k) => new Date(Date.parse(iso + "T00:00:00Z") + k * 864e5).toISOString().slice(0, 10);

export function sessions(from, n) {
  const out = [];
  for (let d = from; out.length < n; d = step(d, 1)) if (isSession(d)) out.push(d);
  return out;
}
export function back(to, n) {
  const out = [];
  for (let d = to; out.length < n; d = step(d, -1)) if (isSession(d)) out.unshift(d);
  return out;
}
export const DAYS = back(DAY, 60).concat(sessions(step(DAY, 1), 60));

export const closesOf = (n, was, last) => back(DAY, n).map((d, i) => { const c = i === n - 1 ? last : i === n - 2 ? was : Math.round((was * (1 + 0.06 * Math.sin(i / 9)) + 0.4 * ((i * 7) % 5) - 0.8) * 100) / 100; return [d, c, Math.round((c + 1) * 100) / 100, Math.round((c - 1) * 100) / 100, c, 1e6 + 1000 * i]; });
export const volsOf = (n, before, last, rank) => back(DAY, n).map((date, i) => ({ date, vol: i === n - 1 ? last : i === n - 2 ? before : Math.round((0.32 + 0.05 * Math.sin(i / 7)) * 1e4) / 1e4, rank1y: i === n - 1 ? rank : 50 }));

export function card(o = {}) {
  const engine = copy(FIX.worlds.find((w) => w.name === (o.odds || "flat")).card.engine), px = o.px || 100;
  engine.expiries.forEach((e) => { e.forward.F *= px / engine.spot; e.forward.D = Math.exp(-0.045 * e.sessions / 252); });
  engine.spot = px;
  const x = [80, 85, 90, 95, 100, 105, 110, 115, 120], g = x.map((v) => (v - 95) * 1e6);
  return {
    ticker: o.t || NAME, sessionDate: DAY, generatedAt: new Date(DONE).toISOString(), engine: o.engine === null ? null : engine,
    panels: {
      context: { status: "ok", changePct: px / (o.was || 94) - 1, candleKeys: ["date", "open", "high", "low", "close", "volume"], candles: closesOf(o.bars || 260, o.was || 94, px) },
      volContext: { status: "ok", ivRank: { status: "ok", rows: volsOf(80, 0.32, 0.4, 37) } },
      levels: { status: "ok", zeroGamma: { px: 95, count: 1, profile: { x, g } }, levels: [{ kind: "call_wall", px: 110 }, { kind: "put_wall", px: 90 }] },
      surface: { status: "ok", strikes: [85, 90, 95, 100, 105, 110], oi: { gamma: [[-2e6, null], [-5e6, -1e6], [null, null], [3e6, 1e6], [4e6, 2e6], [9e6, 3e6]] } },
    },
  };
}

export const dots = () => [
  { p: 4e6, cp: "C", k: 110, e: "2027-01-15", a: 0.75, b: 0.25, m: 130 }, { p: 2e6, cp: "P", k: 90, e: "2027-01-15", a: 0.5, b: 0.25, m: 210 }, { p: 1e6, cp: "C", k: 105, e: "2026-12-24", a: 1, b: 0, m: 260 },
  { p: 5e5, cp: "P", k: 100, e: "2026-12-24", a: null, b: null, m: 380 },
];
export const reports = () => back(DAY, 500).filter((_, i) => i % 62 === 10).slice(-8).map((d, i) => [d, "postmarket", 0.06, [0.04, -0.06, 0.05, -0.05, 0.08, -0.02, 0.07, -0.03][i]]);

export function cardX(o = {}) {
  return {
    v: 2, ticker: o.t || NAME, status: "ok", sessionDate: DAY,
    alerts: { status: "ok", asOf: DAY, n: 40, prem: 3e7, complete: false, coverFromM: 120, dots: dots() },
    earnings: { status: "ok", next: { d: "2026-12-23", sessions: 3, when: "postmarket", confirmed: true }, events: reports(), impliedNext: { em: 0.07 } },
    term: null, vrp: null, rv: null, ...(o.x || {}),
  };
}

export const live = (o = {}) => ({ session: LIVE, at: AT, px: 103, prev: 100, chg: 0.03, net: 1e6, iv: 0.42, ivp: 0.4, rank: 41, going: true, was: null, ...o });

const row = (t, cp, k, exp, prem, askPrem, bidPrem) => ({ t, cp, k, exp, prem, askPrem, bidPrem });
export const feed = (rows, session = LIVE) => ({ v: 2, session, sessionDate: session, rows });
export const windows = () => [row(NAME, "P", 95, "2027-01-15", 3e6, 1e6, 2e6), row(NAME, "C", 110, "2027-01-15", 1e6, 1e6, 0), row(NAME, "C", 110, "2027-01-15", 2.5e6, 5e5, 1e6), row("SYB202", "C", 50, "2027-01-15", 9e6, 9e6, 0)];

const WEEKS = ["2026-12-24", "2026-12-31", "2027-01-08", "2027-01-15", "2027-01-22", "2027-02-19", "2027-03-19", "2027-06-18", "2027-12-17", "2028-01-21"];
export const crowd = (px = 103) => Array.from({ length: 26 }, (_, i) => { const prem = Math.round(4.2e6 / (1 + i / 3)), k = Math.round(px * (0.9 + 0.026 * ((i * 5) % 11)) * (i % 9 === 4 ? 1.6 : i % 11 === 6 ? 0.55 : 1)), a = ((i * 7) % 10) / 10; return row(NAME, i % 3 ? "C" : "P", k, WEEKS[(i * 3) % WEEKS.length], prem, Math.round(prem * a), Math.round(prem * (i % 4 ? 1 - a : 0.4 * (1 - a)))); });
export const strips = () => { const f = ["px", "prev", "chg", "net", "iv30", "iv30p", "ivRank", "pcr", "cv", "pv"]; return { v: 1, status: "ok", session: LIVE, fields: f, rows: { [NAME]: [103, 100, 0.03, 1e6, 0.42, 0.4, 41, 0.8, 1000, 800] }, fresh: { state: "live", readAt: new Date(AT).toISOString(), liveUntil: new Date(AT + 3e5).toISOString(), staleAt: new Date(AT + 9e5).toISOString() } }; };

export const LIST = [
  { t: "SYB202", px: 50, chg: -0.081, z: -3.2, ahead: 2, report: "2026-12-23", lit: true }, { t: "SYA101", px: 103, chg: 0.03, z: 1.19, ahead: 40, report: "2027-02-18", lit: true },
  { t: "SYC303", px: 20, chg: 0.09, z: null, ahead: null, report: null, lit: true }, { t: "SYD404", px: 10, chg: 0.001, z: 0.02, ahead: 0, report: "2026-12-21", lit: true }, { t: "SYE505", px: null, chg: null, z: null, ahead: 3, report: null, lit: false },
];
export function pathsOf(list = LIST, open = 1050) {
  const mins = Array.from({ length: 40 }, (_, i) => open + 5 * i + 5), own = new Map(list.filter((r) => r.z !== null && r.t !== "SYD404").map((r) => [r.t, { im: 0.02, z: mins.map((_, i) => (i === 7 ? null : r.z * (0.2 + 0.8 * i / 39))), move: mins.map((_, i) => (i === 7 ? null : r.chg * (0.2 + 0.8 * i / 39))) }]));
  return { day: LIVE, open, mins, at: (t) => own.get(t) || null };
}
