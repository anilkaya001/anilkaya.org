import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FLOWS_PAGES, assetShell, designShell } from "../../shared/flows-pages.js";
import { sliceFromSummary, lawAtSessions } from "../../shared/flows-quant-card.js";
import { sliceCallU } from "../../shared/flows-quant-smile.js";
import { binnedFromLognormal } from "../../shared/flows-quant-density.js";
import { VIEW, marketLaw, marketView, pricesOf, presetView, lawPrices, quoteStrikes, viewCdf, viewPdf } from "../../shared/flows-quant-view.js";
import { createSearch } from "../../shared/flows-quant-view-search.js";
import { optionSymbol } from "../../shared/flows-quotes.js";
import { launch } from "./browser.mjs";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const NOW = "2026-12-21T15:10:00Z", SESSION = "2026-12-18", READ_AT = "2026-12-18T20:38:05.000Z", NAME = "SYA101", OTHER = "SYB202", REPORT_DAY = "2027-02-03", SPOT = 100.4, JUMP = 0.055;
export const DAYS = Object.freeze({ today: "2026-12-21", week: "2026-12-31", kinked: "2027-01-08", month: "2027-01-15", late: "2027-02-19" });
export const GONE = Object.freeze([DAYS.today, DAYS.kinked]);
export const WALLS = Object.freeze({ call: 110, put: 92.5 });
export const LIVE = Object.freeze({ px: 103.15, at: "2026-12-21T15:05:00.000Z", session: "2026-12-21" });
const RATE = 0.041, T0 = 0.0767, YEAR = 365 * 864e5, SESSIONS = Object.freeze({ [DAYS.today]: 1, [DAYS.week]: 8, [DAYS.kinked]: 13, [DAYS.month]: 18, [DAYS.late]: 42 });
const CURVE = Object.freeze({ method: "curve", base: "svi", knots: [-10, 60, 40, 10, -30, -70, -100, -110, -90, -50, 0, 50, 90, 110, 100, 70, 30, 0, -20, -30] });
const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

export function expiryRow(expiry, { kinked = false, reach = null, bent = null } = {}) {
  const T = (Date.parse(expiry + "T21:00:00Z") - Date.parse(READ_AT)) / YEAR, k = T / T0, w = Math.sqrt(k), D = Math.exp(-RATE * T);
  const params = bent || { a: 0.00498278 * k, b: 0.047 * w, rho: -0.42, m: 0.0540638 * w, sigma: kinked ? 0.004 : 0.1168196 * w };
  const kq = reach || [round(-0.3 * w, 4), round(0.26 * w, 4)];
  return {
    expiry, dte: Math.round((Date.parse(expiry) - Date.parse(SESSION)) / 864e5), sessions: SESSIONS[expiry] || 20, hSessions: SESSIONS[expiry] || 20, T, forward: { F: SPOT / D, D, r: RATE, qImpl: 0, pairs: 8, method: "fixed-discount" },
    smile: { method: "svi", n: 24, fitInSpread: 0.9, twoSided: 24, rmseIvPts: 0.4, atmIv: 0.397, params, kq, dk: round((kq[1] - kq[0]) / 23, 4), checks: { ok: true, minG: 0.3 }, why: null, cal: 1, ...(expiry === DAYS.late && !kinked ? CURVE : {}) },
  };
}

export const pLaw = Object.freeze({
  model: "garch", drift: "forward", grade: 2, why: [], params: { alpha: 0.05, beta: 0.9, gamma: 0, lambda: -0.08, nu: 6, omega: 0.00003, sigma2Next: 0.0007 },
  knots: [1, 10, 21, 42].map((h) => ({ h, ...binnedFromLognormal({ s: 0.47 * Math.sqrt(h / 252), sigma: 0, T: 0 }) })),
});

export function card(o = {}) {
  const days = o.days || Object.values(DAYS);
  return {
    v: 3, ticker: o.ticker || NAME, depth: "focus", generatedAt: "2026-12-18T22:32:24.000Z", sessionDate: SESSION, score: 12, conviction: 60,
    panels: { levels: { levels: [{ kind: "call_wall", px: WALLS.call }, { kind: "put_wall", px: WALLS.put }, { kind: "zero_gamma", px: 98 }] } },
    engine: {
      v: 1, asOf: READ_AT, spot: SPOT, expiries: days.map((d) => expiryRow(d, { kinked: d === DAYS.kinked || Boolean(o.kinked), ...(d === DAYS.month ? { reach: o.reach, bent: o.bent } : {}) })), pLaw: o.law === false ? null : pLaw,
      event: { date: REPORT_DAY, confirmed: true, moves: [0.03, -0.05, 0.02], jq: JUMP }, levels: { callWall: 105, putWall: 95, magnet: 100, flip: 98, maxPain: 100 },
      quotes: { basis: "preclose", at: READ_AT, px: SPOT, before: 22 }, ...(o.engine || {}),
    },
  };
}

export function quoteRows(expiry, { off = -0.04, wide = 1, step = expiry === DAYS.week ? 1 : 2.5, only = null } = {}) {
  const row = expiryRow(expiry), slice = sliceFromSummary(row), { F, D } = row.forward, rows = [];
  for (let K = Math.ceil(F * Math.exp(row.smile.kq[0]) / step) * step; K <= F * Math.exp(row.smile.kq[1]); K += step) {
    const call = D * sliceCallU(slice, K), put = Math.max(0, call - D * (F - K));
    for (const [type, fair] of [["C", call], ["P", put]]) {
      const v = fair * (1 + off), half = (0.012 * v + 0.01) * wide, bid = Math.max(0, Math.floor((v - half) * 100) / 100), ask = Math.ceil((v + half) * 100) / 100;
      if (ask > 0) rows.push([K, type, round(bid, 2), round(ask, 2)]);
    }
  }
  return only ? rows.filter(([K]) => only.includes(K)) : rows;
}
export const quotes = (expiry, o = {}) => ({ v: 1, ticker: o.ticker || NAME, status: "ok", expiry, sessionDate: SESSION, generatedAt: READ_AT, px: SPOT, rows: quoteRows(expiry, o), expiries: [], other: 0, why: null, ...(o.body || {}) });
export const strips = (o = {}) => ({ status: "ok", session: o.session || LIVE.session, fields: ["o", "px", "v"], rows: { [NAME]: [100, o.px || LIVE.px, 5] }, fresh: { readAt: o.at || LIVE.at } });

export const payOf = (legs, S) => legs.reduce((v, l) => v + l.qty * (l.type === "C" ? Math.max(S - l.K, 0) : Math.max(l.K - S, 0)), 0);
export const crossed = (legs) => legs.reduce((v, l) => v + l.qty * (l.qty > 0 ? l.ask : l.bid), 0);

export function worth(law, view, legs, price = crossed(legs)) {
  const N = 30000, a = law.at(1e-9), b = law.at(1 - 1e-9), h = (b - a) / N, own = legs || [], ks = [0, ...own.map((l) => l.K), 1e7], low = Math.min(...ks.map((k) => payOf(own, k))), A = price / law.D, risk = A - low;
  const under = viewCdf(law, view, law.lo) / law.left, over = (1 - viewCdf(law, view, law.hi)) / law.right, P = new Float64Array(N), Q = new Float64Array(N), R = new Float64Array(N);
  let kl = 0, mean = 0;
  for (let i = 0; i < N; i++) {
    const x = a + (i + 0.5) * h, q = law.pdf(x) * h, p = x < law.lo ? q * under : x > law.hi ? q * over : viewPdf(law, view, x) * h;
    P[i] = p; Q[i] = q; R[i] = own.length ? (payOf(own, law.F * Math.exp(x)) - A) / risk : 0;
    if (p > 0 && q > 0) kl += p * Math.log(p / q);
    mean += p * R[i];
  }
  const grow = (w, u) => { let g = 0; for (let i = 0; i < N; i++) g += w[i] * Math.log1p(u * R[i]); return g; };
  const top = (cap) => { let lo = 0, hi = cap; for (let k = 0; k < 60; k++) { const u = lo + (hi - lo) / 3, v = hi - (hi - lo) / 3; if (grow(P, u) < grow(P, v)) lo = u; else hi = v; } return (lo + hi) / 2; };
  if (!own.length) return { kl };
  const full = mean > 0 ? top(1 - 1e-6) : 0, share = Math.min(full, VIEW.SHARE_CAP);
  return { kl, full, share, growth: grow(P, share), peak: grow(P, full), against: grow(Q, share), risk: risk * 100 * law.D, low: low * 100, fit: grow(P, share) / kl };
}
export const curveOf = (law, legs) => legs.reduce((v, l) => { const c = sliceCallU(law.slice, l.K); return v + l.qty * law.D * (l.type === "C" ? c : c - law.F + l.K); }, 0);

export function truth(expiry, view = "site", { rows = quoteRows(expiry) } = {}) {
  const row = expiryRow(expiry), law = marketLaw(sliceFromSummary(row), row.smile.kq);
  const site = lawPrices(lawAtSessions(pLaw, { sessions: row.sessions, hSessions: row.hSessions, forwardOverSpot: row.forward.F / SPOT, S: SPOT }));
  const v = typeof view === "object" ? view : presetView(law, view, { jump: JUMP, prices: site });
  const strikes = quoteStrikes(law, rows.map(([K, type, bid, ask]) => ({ K, type, bid, ask, sym: optionSymbol(NAME, expiry, type, K) })));
  const search = createSearch(law, strikes), out = search.read(v, VIEW.REST), cards = (out.best ? [out.best, ...out.others] : []).map((m) => search.describe(m, v, out.kl)).map(({ name, shape, legs }) => ({ name, shape, legs }));
  return { row, law, site, view: v, market: pricesOf(law, marketView(law)), prices: pricesOf(law, v), why: out.why, cards };
}

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
export const THIN = (() => { const law = truth(DAYS.month).law; return Object.freeze([round(law.at(0.1775), 4), round(law.at(0.884), 4)]); })();
export const thinLaw = () => { const row = expiryRow(DAYS.month, { reach: THIN }); return marketLaw(sliceFromSummary(row), row.smile.kq); };
export const thin = () => ({ card: () => card({ reach: THIN }), quotes: () => ({ status: "absent", ticker: NAME, rows: [], expiries: [] }) });
export const HEAVY = Object.freeze({ reach: Object.freeze([-0.05, 0.05]), bent: Object.freeze({ a: 0.0006, b: 0.12, rho: -0.1, m: 0, sigma: 0.04 }) });
export const pageHTML = (o = {}) => assetShell(designShell(FLOWS_PAGES.drawPage({ username: "test", ...o }), true), true);
export const NAMES = Object.freeze({ v: 1, t: [NAME, OTHER], nm: ["<img src=x onerror=alert(1)> Ayla Works", "Birch Tools"], lg: [0, 0], fr: [0, 0], d: ["2026-12-01", "2026-12-01"] });

export async function world() {
  const browser = await launch();
  async function open(o = {}) {
    const { width = 1440, height = 900, touch = false, motion = "reduce", search = "?t=" + NAME, at = "/flows/draw/", files = {}, api = {}, html = pageHTML(o.page), forced = "none", dpr = 1 } = o;
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: motion, forcedColors: forced, hasTouch: touch, isMobile: touch, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage(), errors = [], asked = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.clock.setFixedTime(new Date(o.now || NOW));
    await page.route("**/*", async (r) => {
      const u = new URL(r.request().url()), json = (body, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      if (files[u.pathname] !== undefined) return r.fulfill({ contentType: MIME[path.extname(u.pathname)], body: files[u.pathname] });
      if (u.pathname.startsWith("/assets/")) {
        const f = path.join(ROOT, u.pathname);
        return fs.existsSync(f) ? r.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" }) : r.fulfill({ status: 404, body: "" });
      }
      if (u.pathname.startsWith("/api/")) {
        const what = u.pathname.replace("/api/flows/", ""), t = u.searchParams.get("t");
        asked.push(what + u.search);
        const got = api[what] ? await api[what](u, asked) : undefined;
        if (got === null) return r.abort();
        if (got !== undefined) return json(Number.isInteger(got.status) ? got.body : got, Number.isInteger(got.status) ? got.status : 200);
        if (what === "card") return json(t === NAME || t === OTHER ? card({ ticker: t }) : { ticker: t, status: "absent", why: "not-covered" });
        if (what === "quotes") return json(quotes(u.searchParams.get("exp"), { ticker: t }));
        if (what === "lk") return json({ status: "pending" });
        if (what === "names") return json(NAMES);
        if (what === "universe") return json({ status: "ok", sessionDate: SESSION, t: [NAME, OTHER], units: { chg: ["fraction", 1e4], mcap: ["usd", 1e-8] }, cols: { chg: [-41, 275], mcap: [120, 900] } });
        if (what === "ideas") return json({ rows: [{ t: OTHER, id: "x", grade: 2 }, { t: NAME, id: "y", grade: 3 }] });
        if (what === "board") return json({ rows: [{ t: NAME, cnv: 70 }] });
        return json({}, 404);
      }
      return r.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    });
    await page.goto("https://example.test" + at + search);
    if (o.settle !== false) await settled(page);
    return { ctx, page, errors, asked };
  }
  return { browser, open };
}

export const settled = (page) => page.waitForFunction(() => { const r = document.getElementById("vwMain"), c = document.getElementById("vwCard"), s = window.FlowsUI && window.FlowsUI.view && window.FlowsUI.view.state(); return r && s && (r.dataset.state === "off" || (s.ready && s.rest > 0 && !s.busy && c.getAttribute("aria-busy") === "false")); }, null, { timeout: 20000 });
export async function after(page, act) {
  const was = await page.evaluate(() => window.FlowsUI.view.state().rest);
  await act();
  await page.waitForFunction((n) => { const s = window.FlowsUI.view.state(); return document.getElementById("vwMain").dataset.state === "off" || (s.rest > n && !s.busy && document.getElementById("vwCard").getAttribute("aria-busy") === "false"); }, was, { timeout: 20000 });
}
export const state = (page) => page.evaluate(() => window.FlowsUI.view.state());
