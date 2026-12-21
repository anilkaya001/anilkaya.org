import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FLOWS_PAGES, assetShell, designShell } from "../../shared/flows-pages.js";
import { sliceFromSummary, lawAtSessions } from "../../shared/flows-quant-card.js";
import { sliceCallU } from "../../shared/flows-quant-smile.js";
import { binnedFromLognormal } from "../../shared/flows-quant-density.js";
import { VIEW, marketLaw, marketView, pricesOf, presetView, lawPrices, quoteStrikes, sketchStrikes } from "../../shared/flows-quant-view.js";
import { createSearch } from "../../shared/flows-quant-view-search.js";
import { optionSymbol } from "../../shared/flows-quotes.js";
import { launch } from "./browser.mjs";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const NOW = "2026-12-21T09:00:00Z", SESSION = "2026-12-18", READ_AT = "2026-12-18T20:38:05.000Z", NAME = "SYA101", REPORT_DAY = "2027-02-03";
export const DAYS = Object.freeze({ today: "2026-12-21", week: "2026-12-31", kinked: "2027-01-08", month: "2027-01-15", late: "2027-02-19" });
export const GONE = Object.freeze([DAYS.today, DAYS.kinked]);
const SPOT = 100.4, RATE = 0.041, T0 = 0.0767;
const YEAR = 365 * 864e5, SESSIONS = Object.freeze({ [DAYS.today]: 1, [DAYS.week]: 8, [DAYS.kinked]: 13, [DAYS.month]: 18, [DAYS.late]: 42 });
const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

export function expiryRow(expiry, { kinked = false } = {}) {
  const T = (Date.parse(expiry + "T21:00:00Z") - Date.parse(READ_AT)) / YEAR, k = T / T0, w = Math.sqrt(k), D = Math.exp(-RATE * T);
  const params = { a: 0.00498278 * k, b: 0.047 * w, rho: -0.42, m: 0.0540638 * w, sigma: kinked ? 0.004 : 0.1168196 * w };
  const kq = [round(-0.3 * w, 4), round(0.26 * w, 4)];
  return {
    expiry, dte: Math.round(T * 365), sessions: SESSIONS[expiry] || 20, hSessions: SESSIONS[expiry] || 20, T, forward: { F: SPOT / D, D, r: RATE, qImpl: 0, pairs: 8, method: "fixed-discount" },
    smile: { method: "svi", n: 24, fitInSpread: 0.9, twoSided: 24, rmseIvPts: 0.4, atmIv: 0.397, params, kq, dk: round((kq[1] - kq[0]) / 23, 4), checks: { ok: true, minG: 0.3 }, why: null, cal: 1 },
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
    engine: {
      v: 1, asOf: "2026-12-18T20:38:05.000Z", spot: SPOT, expiries: days.map((d) => expiryRow(d, { kinked: d === DAYS.kinked || Boolean(o.kinked) })), pLaw: o.law === false ? null : pLaw,
      event: { date: REPORT_DAY, confirmed: true, moves: [0.03, -0.05, 0.02], jq: 0.055 }, levels: { callWall: 105, putWall: 95, magnet: 100, flip: 98, maxPain: 100 },
      quotes: { basis: "preclose", at: READ_AT, px: SPOT, before: 22 }, ...(o.engine || {}),
    },
  };
}

export function quoteRows(expiry, { wide = 1, step = expiry === DAYS.week ? 1 : 2.5 } = {}) {
  const row = expiryRow(expiry), slice = sliceFromSummary(row), { F, D } = row.forward, rows = [];
  for (let K = Math.ceil(F * Math.exp(row.smile.kq[0]) / step) * step; K <= F * Math.exp(row.smile.kq[1]); K += step) {
    const call = D * sliceCallU(slice, K), put = Math.max(0, call - D * (F - K));
    for (const [type, v] of [["C", call], ["P", put]]) {
      const half = (0.012 * v + 0.01) * wide, bid = Math.max(0, Math.floor((v - half) * 100) / 100), ask = Math.ceil((v + half) * 100) / 100;
      if (ask > 0) rows.push([K, type, round(bid, 2), round(ask, 2)]);
    }
  }
  return rows;
}
export const quotes = (expiry, o = {}) => ({ v: 1, ticker: o.ticker || NAME, status: "ok", expiry, sessionDate: SESSION, generatedAt: READ_AT, px: SPOT, rows: quoteRows(expiry, o), expiries: [], other: 0, why: null, ...(o.body || {}) });

export function truth(expiry, view = "site", { rows = quoteRows(expiry), sketch = false } = {}) {
  const row = expiryRow(expiry), law = marketLaw(sliceFromSummary(row), row.smile.kq), S = SPOT;
  const site = lawPrices(lawAtSessions(pLaw, { sessions: row.sessions, hSessions: row.hSessions, forwardOverSpot: row.forward.F / S, S }));
  const v = typeof view === "object" ? view : presetView(law, view, { jump: 0.055, prices: site });
  const strikes = sketch ? sketchStrikes(law) : quoteStrikes(law, rows.map(([K, type, bid, ask]) => ({ K, type, bid, ask, sym: optionSymbol(NAME, expiry, type, K) })));
  const search = createSearch(law, strikes), out = search.read(v, VIEW.REST), cards = out.best ? [out.best, ...out.others].map((m) => search.describe(m, v, out.kl)) : [];
  return { row, law, site, view: v, market: pricesOf(law, marketView(law)), prices: pricesOf(law, v), kl: out.kl, why: out.why, cards, strikes };
}

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
export const pageHTML = ({ design = true, ...o } = {}) => assetShell(designShell(FLOWS_PAGES.viewPage({ username: "test", ...o }), design), true);
export const NAMES = Object.freeze({ v: 1, t: [NAME, "SYB202"], nm: ["<img src=x onerror=alert(1)> Ayla Works", "Birch Tools"], lg: [0, 0], fr: [0, 0], d: ["2026-12-01", "2026-12-01"] });

export async function world() {
  const browser = await launch();
  async function open(o = {}) {
    const { width = 1440, height = 900, touch = false, motion = "reduce", search = "?t=" + NAME, files = {}, api = {}, html = pageHTML(o.page), forced = "none", dpr = 1 } = o;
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
        if (api[what]) { const got = await api[what](u, asked); if (got !== undefined) return got === null ? r.abort() : json(Number.isInteger(got.status) ? got.body : got, Number.isInteger(got.status) ? got.status : 200); }
        if (what === "card") return json(t === NAME ? card() : { ticker: t, status: "absent", why: "not-covered" });
        if (what === "quotes") return json(quotes(u.searchParams.get("exp"), { ticker: t }));
        if (what === "names") return json(NAMES);
        if (what === "universe") return json({ t: [NAME, "SYB202"] });
        if (what === "ideas") return json({ rows: [{ t: "SYB202", id: "x", grade: 2 }, { t: NAME, id: "y", grade: 3 }] });
        if (what === "board") return json({ rows: [{ t: NAME, cnv: 70 }] });
        return json({}, 404);
      }
      return r.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    });
    await page.goto("https://example.test/flows/strategy/" + search);
    if (o.settle !== false) await settled(page);
    return { ctx, page, errors, asked };
  }
  return { browser, open };
}

export const settled = (page) => page.waitForFunction(() => { const r = document.getElementById("vwMain"), s = window.FlowsUI && window.FlowsUI.view && window.FlowsUI.view.state(); return r && s && (r.dataset.state === "off" || (s.ready && s.rest > 0 && !s.busy)); }, null, { timeout: 20000 });
export async function after(page, act) {
  const was = await page.evaluate(() => window.FlowsUI.view.state().rest);
  await act();
  await page.waitForFunction((n) => { const s = window.FlowsUI.view.state(); return document.getElementById("vwMain").dataset.state === "off" || (s.rest > n && !s.busy); }, was, { timeout: 20000 });
}
export const state = (page) => page.evaluate(() => window.FlowsUI.view.state());
