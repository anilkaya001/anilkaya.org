import { eventsPage, sessionCalendar, pastSessions } from "../../shared/flows-pages.js";
import { mulberry32 } from "../../shared/flows-stats.js";
import { scoreEvents } from "../../shared/flows-er-score.js";
import { openBench, still } from "./bench-world.mjs";

export const NOW = Date.parse("2026-11-09T19:10:00Z");
export const SESSION = "2026-11-06";
export const AHEAD = Object.freeze(sessionCalendar(NOW).filter((d) => d >= "2026-11-09" && d <= "2026-12-08"));
export const PAST = Object.freeze(pastSessions(NOW));

const at = (day, time) => `2026-${day}T${time}:00.000Z`;
const release = (day, time, event, prevRaw, tag = null) => ({ at: at(day, time), day: "2026-" + day, sd: 1, event, type: "report", tag, prevRaw, forecastRaw: null, period: "October" });
export const RELEASES = Object.freeze([
  release("11-10", "15:00", "Conference Bd - Consumer Confidence", "101.4"),
  release("11-12", "13:30", "Consumer Price Index, Y/Y%", "3.1%", "cpi"),
  release("11-12", "13:30", "Consumer Price Index, M/M%", "-0.2%", "cpi"),
  release("11-12", "13:30", "Weekly Jobless Claims", null),
  release("11-13", "13:30", "Retail Sales", "0.4%", "retail"),
  release("11-18", "19:00", "FOMC Minutes", null, "fomc"),
  release("11-25", "13:30", "Personal Income", "0.7%"),
]);

const PLAN = Object.freeze([
  ["SYE101", 1, "postmarket", 12], ["SYE102", 1, "premarket", 12], ["SYE103", 1, null, 12], ["SYE104", 3, "premarket", 9], ["SYE105", 3, null, 12], ["SYE106", 4, null, 12],
  ["SYE107", 6, null, 12], ["SYE108", 6, null, 12], ["SYE109", 6, null, 1], ["SYE110", 6, null, 12], ["SYE111", 8, null, 12], ["SYE112", 8, null, 12], ["SYE113", 9, null, 3],
  ["SYE114", 11, null, 12], ["SYE115", 11, null, 12], ["SYE116", 14, null, 12], ["SYE117", 14, null, 12], ["SYE118", 16, null, 12], ["SYE119", 16, null, 12], ["SYE120", 17, null, 12],
  ["SYE121", 17, null, 12], ["SYE122", 19, null, 12], ["SYE123", 19, null, 12], ["SYE124", 20, null, 12], ["SYE125", 20, null, 12], ["SYE126", 20, null, 12],
  ...[2, 2, 3, 4, 5, 5, 8, 9, 12, 13, 15, 18].map((i, k) => ["SYE" + (127 + k), i, null, 12]),
]);
export const OWN = Object.freeze({ SYE101: 0.0912, SYE107: 0.0641, SYE111: 0.0355, SYE122: 0.0483 });
export const EXPECTED = Object.freeze({ SYE101: 0.1042, SYE102: 0.0665 });

const round = (v, k = 1e6) => Math.round(v * k) / k;
function pastOf(rnd, n, size) {
  const out = [];
  let y = 2026, m = 8;
  for (let i = 0; i < n; i++) {
    const im = round(size * (0.75 + 0.5 * rnd())), z = (rnd() + rnd() + rnd() - 1.5) * 1.5, d = `${y}-${String(m).padStart(2, "0")}-${String(5 + Math.floor(rnd() * 20)).padStart(2, "0")}`;
    out.push([d, im, round(z * im * 0.75), i % 5 === 3 ? null : round((rnd() - 0.35) * 0.4)]);
    m -= 3;
    if (m < 1) { m += 12; y--; }
  }
  return out;
}

export function eventsWorld() {
  const rnd = mulberry32(20261109), rows = [], risk = [], history = {};
  for (const [t, i, when, n] of PLAN) {
    const d = AHEAD[i], ev = pastOf(rnd, n, 0.03 + rnd() * 0.09), { hist } = scoreEvents(ev.map(([date, em, m, sur]) => [date, null, em, m, null, null, sur]));
    rows.push({ t, d, dte: i + 1, sdte: i + 1, when, px: round(20 + rnd() * 300, 100), im: 0.1, iv: 0.5, ivr: t === "SYE106" ? null : round(rnd(), 1e4), pt: round(rnd() * 2 - 1, 1e4), sector: "Technology", st: "eligible", s: i % 4 === 0 ? Math.round(rnd() * 160 - 80) : null });
    risk.push({ t, sec: "Technology", d, when: null, ed: i + 2, at: null, emNow: 0.09, hist, todayR: 1.4, sur: { n: 10, with: 6, against: 3, flat: 1, last: [] }, ev });
    if (n === 12) history[t] = { status: "ok", n, r: 0.8, beat: hist.beat, hit: null, drift: 0, mv: hist.mv, em: null };
  }
  const lg = risk.filter((r) => r.hist.n >= 6).map((r) => r.hist.meanLog), mean = lg.reduce((a, v) => a + v, 0) / lg.length;
  const cal = AHEAD.slice(0, 5).map((date, i) => ({ date, premarket: { rows: i === 1 ? [{ t: "SYE102", d: date, when: "premarket", em: EXPECTED.SYE102 }] : [], seen: 0, shed: 0 }, afterhours: { rows: i === 1 ? [{ t: "SYE101", d: date, when: "postmarket", em: EXPECTED.SYE101 }] : [], seen: 0, shed: 0 } }));
  const reaction = [["SYR201", 0.0651, 0.0488], ["SYR202", 0.0599, 0.0369], ["SYR203", -0.06, 0.0906], ["SYR204", -0.0622, 0.0591], ["SYR205", 0.0264, 0.1032], ["SYR206", -0.0916, 0.0734], ["SYR207", 0.0113, null],
    ...[[0.031, 0.052], [-0.018, 0.047], [0.074, 0.061], [0.009, 0.038], [-0.043, 0.057], [0.121, 0.083], [-0.027, 0.064], [0.052, 0.071], [-0.082, 0.066], [0.016, 0.055], [0.038, 0.043]].map(([v, im], i) => ["SYR" + (221 + i), v, im])].map(([t, v, im]) => [t, v, im, im === null ? null : round(Math.abs(v) / im, 1e3)]);
  const fda = [
    ["SYF301", "zalotinib", "PDUFA Date", "day", "2026-11-19", "2026-11-19", 4.69e9], ["SYF302", "ORB-22", "PDUFA Date", "day", "2027-01-28", "2027-01-28", 1.92e9], ["SYF303", "ORB-22", "Top-line data", "quarter", "2026-10-01", "2026-12-31", 5.1e8],
    ["SYF303", "ORB-22", "Top-line data", "quarter", "2026-10-01", "2026-12-31", 5.1e8], ["SYF304", "virulizumab", "Provided Update", "half", "2026-07-01", "2026-12-31", 1.79e10], ["SYF305", "MK-11", "NDA  submission", "quarter", "2027-01-01", "2027-03-31", null],
    ["SYF306", "PB-9", "Enrollment Update", "quarter", "2027-01-01", "2027-03-31", 2.4e7],
    ...Array.from({ length: 24 }, (_, i) => ["SYF" + (320 + i), "SMP-" + (10 + i), i % 3 ? "Top-line results" : "NDA Filing", i % 4 ? "quarter" : "half", i % 4 ? (i % 2 ? "2026-10-01" : "2027-01-01") : "2026-07-01", i % 4 && !(i % 2) ? "2027-03-31" : "2026-12-31", round((24 - i) * 1.7e8, 1)]),
  ].map(([t, drug, cat, p, from, to, mcap]) => ({ t, drug, ind: "In adults", cat, st: "Phase 3", tgt: { from, to, p, raw: from }, mcap, carded: false }));
  const events = {
    v: 2, generatedAt: "2026-11-06T22:32:24.372Z", sessionDate: SESSION, gateOrigin: AHEAD[0], gateDays: 12, status: "ok", rows, shown: rows.length, inWindow: rows.length, windowSessions: 21, through: AHEAD[AHEAD.length - 1],
    recent: { status: "ok", asOf: SESSION, within: 5, hz: 21, n: 5, counts: [3, 1], rows: [["SYR202", 0.0599, 3.36], ["SYR201", 0.0651, 2.27], ["SYR204", -0.0622, -1.23]], laterRows: [["SYR211", 2, 0], ["SYR212", 5, 0]] },
    macro: { status: "ok", rows: RELEASES.map((r) => ({ ...r })) }, fda: { status: "ok", rows: fda, kept: fda.length, inWindow: fda.length, noOptions: 4, horizonDays: 120 },
    earningsCalendar: { status: "ok", tonight: { rows: [] }, sessions: cal, reaction: { status: "ok", n: reaction.length, medianRatio: 1.052, beat: 0.5, rows: reaction } }, history,
  };
  const listed = Array.from({ length: 60 }, (_, i) => ({ t: "SYL" + (400 + i), name: i % 3 ? "Sampler " + i + " Growth ETF" : "Sampler " + i + " Holdings Inc", ex: "NYSE", kind: i % 3 ? "etf" : "stock", d: "2026-11-05" }));
  const eventrisk = {
    v: 1, sessionDate: SESSION, generatedAt: "2026-11-06T22:32:24.372Z", basis: { calls: 50 },
    risk: { status: "ok", window: { sessions: 21, through: events.through, names: rows.length }, pooled: { n: lg.length, rich: 9, cheap: 1, inline: 14, few: 2, meanLog: round(mean, 1e4), lo: round(mean - 0.11, 1e4), hi: round(mean + 0.11, 1e4) }, rows: risk },
    issues: { status: "ok", ipos: { asOf: SESSION, rows: [{ t: "SYL390", name: "Sampler Robotics Inc", ex: "NYSE", d: "2026-11-12", lo: 14, hi: 16, cur: "USD", s: 4 }, { t: "SYL391", name: "Sampler Trust", ex: "NYSE", d: "2026-11-10", lo: 0, hi: 0, cur: "USD", s: 1 }], total: 2, dropped: 0 }, listed: { asOf: "2026-11-05", rows: listed, total: 97 }, delisted: { asOf: SESSION, days: PAST.slice(-10), rows: [{ t: "SYL490", name: "Sampler Gone Corp", ex: "NASDAQ", kind: "stock", d: "2026-11-04", u: 0 }] } },
    policy: { status: "ok", schedule: { dates: [SESSION], rows: ["A policy meeting on shipping", "Executive Time", "A working lunch", "Remarks to the press", "A signing", "In-House Pool Call Time", "A call with a head of state"].map((text, i) => ({ d: SESSION, at: at("11-06", String(15 + i) + ":00"), type: "president schedule", text, where: "Washington", cov: "Closed Press", phase: "rth" })) }, posts: { from: at("11-02", "14:30"), rows: [{ at: at("11-06", "12:44"), phase: "pre", text: "A sample statement on tariffs, shipping and the supply of critical minerals for batteries. It continues past the column this page draws for it.", tags: ["trade"], tickers: [], cut: 0 }, ...Array.from({ length: 11 }, (_, i) => ({ at: at("11-05", String(10 + i) + ":20"), phase: "pre", text: "Sample statement number " + (i + 2) + " on a subject the page only quotes.", tags: [], tickers: [], cut: 0 }))], dropped: 0 } },
    halts14: { status: "quiet", configured: false, rows: [] },
  };
  const step = (list) => { let from = 0; return list.map(([i, move]) => { const q = [from, i + 1, AHEAD[i], move]; from = i + 1; return q; }); };
  const ahead = {
    v: 1, status: "ok", session: SESSION, priced: Object.keys(OWN).length, of: rows.length, reports: { ...OWN },
    funds: {
      SPY: { session: SESSION, days: step([[0, 0.00802], [1, 0.00961], [2, 0.0071], [3, 0.01187], [4, 0.0088], [9, 0.00843], [13, 0.00731], [14, null], [18, 0.0091]]) },
      QQQ: { session: SESSION, days: step([[0, 0.01104], [1, 0.0131], [2, 0.0102], [3, 0.01655], [4, 0.0119], [9, 0.0114], [13, 0.0102], [18, 0.0126]]) },
      IWM: { session: SESSION, days: step([[0, 0.0091], [1, 0.0099], [2, 0.0083], [3, 0.0128], [4, 0.01], [9, 0.0097], [18, 0.0104]]) },
    },
  };
  const odds = { status: "ok", odds: { status: "ok", events: [
    { at: RELEASES[1].at, event: RELEASES[1].event, tag: "cpi", markets: [{ question: "Will consumer prices rise by more than 3% over the year?", outcome: "Yes", price: 0.62, thin: false }] },
    { at: RELEASES[5].at, event: RELEASES[5].event, tag: "fomc", markets: [{ question: "Will the minutes mention a cut?", outcome: "Yes", price: 0.4, thin: true }] },
    { at: RELEASES[4].at, event: RELEASES[4].event, tag: "retail", markets: [] },
  ] } };
  const closes = { v: 1, bars: 50, session: SESSION, names: {}, absent: {} };
  for (const [t, v] of reaction.concat([["SYR211"], ["SYR212"]])) {
    if (t === "SYR203" || t === "SYR212") { closes.absent[t] = "no_card"; continue; }
    let p = 50 + rnd() * 100;
    const c = Array.from({ length: 50 }, () => round((p *= 1 + (rnd() - 0.5) * 0.04), 1e4));
    if (v) c[49] = round(c[48] * (1 + v), 1e4);
    closes.names[t] = { d: SESSION, first: PAST[PAST.length - 50], cut: 0, c };
  }
  return { events, eventrisk, ahead, closes, odds };
}

export const ROUTES = Object.freeze({ events: "/api/flows/events", eventrisk: "/api/flows/eventrisk", ahead: "/api/flows/ahead", closes: "/api/flows/closes", odds: "/api/flows/macro" });
export function openEvents(browser, { world = eventsWorld(), eventrisk = true, halts = false, odds = false, hash = "", answer = null, ...o } = {}) {
  const api = async (u, requests) => {
    const own = Object.keys(ROUTES).find((k) => ROUTES[k] === u.pathname);
    if (!own) return undefined;
    const said = answer ? await answer(own, requests, world) : undefined;
    return said === undefined ? world[own] : said;
  };
  return openBench(browser, { html: eventsPage({ username: "test", eventrisk, halts, odds, now: NOW }), url: "/flows/events/" + hash, now: NOW, api, ...o });
}

export async function loadedEvents(page, view = "ahead") {
  await page.waitForFunction(() => { const m = window.FlowsUI && window.FlowsUI.events; return Boolean(m && !m.state().pending); }, null, { timeout: 15000 });
  if (view !== "ahead") await page.waitForFunction(() => window.FlowsUI.events.state().extra, null, { timeout: 15000 });
  await still(page);
}
