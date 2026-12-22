import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../../shared/flows-pages.js";
import * as RT from "../../shared/flows-rt.js";
import { createFallBook, fallContextOf, flagged } from "../../shared/flows-fall.js";
import { RELATIONS_VERSION } from "../../shared/flows-relations.js";
import { easternInstant } from "../../shared/flows-freshness.js";
import { shapeFdaCalendar } from "../../shared/flows-catalysts.js";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DAY = "2026-09-30";
export const PREV = "2026-09-29";
export const T0 = easternInstant(DAY, 10 * 60);
export const ORIGIN = "https://example.test";
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain", ".png": "image/png" };
const iso = (ms) => new Date(ms).toISOString();

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const NAMES = Array.from({ length: 30 }, (_, i) => "SY" + String.fromCharCode(65 + (i % 26)) + String(101 + i));

const pad = (n, w) => String(n).padStart(w, "0");
const addDays = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const occ = (t, expiry, right, strike) => t + expiry.slice(2).replaceAll("-", "") + (right === "c" ? "C" : "P") + pad(Math.round(strike * 1000), 8);
const money = (v) => v.toFixed(2);

export function printOf(o) {
  const right = o.right || "c";
  const expiry = o.expiry || addDays(DAY, o.dte === undefined ? 9 : o.dte);
  const size = o.size === undefined ? 500 : o.size;
  const price = o.price === undefined ? 0.8 : o.price;
  return {
    id: o.id, underlying_symbol: o.t, executed_at: o.at, nbbo_bid: money(o.bid === undefined ? price - 0.1 : o.bid), nbbo_ask: money(o.ask === undefined ? price : o.ask),
    size, price: money(price), option_symbol: occ(o.t, expiry, right, o.strike), created_at: o.at + 40,
    report_flags: o.sweep ? ["intermarket_sweep"] : [], tags: o.tags || ["ask_side", right === "c" ? "bullish" : "bearish"],
    expiry, option_type: right === "c" ? "call" : "put", open_interest: o.oi === undefined ? 100 : o.oi, strike: o.strike.toFixed(10),
    premium: (size * price * 100).toFixed(2), volume: o.vol === undefined ? 600 : o.vol, underlying_price: money(o.spot), implied_volatility: String(o.iv === undefined ? 0.6 : o.iv),
    delta: String(o.delta === undefined ? (right === "c" ? 0.2 : -0.2) : o.delta), theta: "-0.05", gamma: "0.03", vega: "0.02", rho: "0.001",
  };
}

export function fdaBlock() {
  const row = (t, target) => ({ ticker: t, drug: "Drug " + t, indication: "Indication", catalyst: "PDUFA", status: "Pending", target_date: target, has_options: true, unique_identifier: t + "|" + target });
  return shapeFdaCalendar([row(NAMES[6], "2026-10-06"), row(NAMES[2], "2026-Q4")], { sessionDate: PREV });
}

export const QUIET_PEERS = Object.freeze(["SYZ901", "SYY902", "SYW903"]);

export function relBlock() {
  const t = NAMES.filter((_, i) => i % 6 !== 5).concat(QUIET_PEERS);
  const at = (name) => t.indexOf(name);
  const p = t.map((name) => {
    const i = NAMES.indexOf(name);
    if (i < 0) return [];
    const peers = i % 3 === 0 ? QUIET_PEERS : [(i + 1) % NAMES.length, (i + 2) % NAMES.length, (i + 7) % NAMES.length].map((j) => NAMES[j]);
    return peers.filter((q) => at(q) >= 0).flatMap((q, k) => [at(q), 60 - k * 5]);
  });
  return [RELATIONS_VERSION, "ok", PREV, t, p];
}

export function context({ fda = null, rel = null } = {}) {
  return fallContextOf({
    fda, fdaSession: fda ? PREV : null, rel,
    session: PREV, t: NAMES, ed: NAMES.map((_, i) => (i % 9 === 4 ? 3 : 30 + i)), mcap: NAMES.map((_, i) => (i % 7 === 6 ? null : (2 + i * 3) * 1e9 * 1e-8)),
    sig: NAMES.map((_, i) => (i % 5 === 2 ? null : 1500 + i * 37)), iv30: NAMES.map((_, i) => (i % 5 === 2 ? null : 350 + i * 11)), ivp: NAMES.map((_, i) => (i % 5 === 2 ? null : (i * 13) % 101)),
    units: { ed: ["sessions", 1], mcap: ["usd", 1e-8], sig: ["fraction", 1e5], iv30: ["vol", 1000], ivp: ["pct100", 1] },
  });
}

export function session({ seed = 7, count = 420, start = T0, stepMs = 2500 } = {}) {
  const r = rng(seed);
  const book = createFallBook();
  book.open(DAY, start);
  book.setContext(context());
  book.hear(start - 3 * 3600000, 1);
  const prints = [];
  const rows = [];
  for (let i = 0; i < count; i++) {
    const t = NAMES[Math.floor(r() * NAMES.length)];
    const spot = 20 + Math.floor(r() * 300);
    const right = r() < 0.62 ? "c" : "p";
    const away = 1 + 0.02 + r() * 0.18;
    const strike = Math.round((right === "c" ? spot * away : spot / away) * 2) / 2;
    const oi = Math.floor(20 + r() * 2500);
    const big = r() < 0.35;
    const size = big ? Math.floor(oi * (0.8 + r() * 6)) + 50 : Math.floor(10 + r() * 400);
    const price = Math.round((0.15 + r() * 6) * 100) / 100;
    const ask = r() < 0.72;
    const p = printOf({
      id: "w-" + i, t, at: start + i * stepMs, right, strike, spot, oi, size, price, vol: oi + size + Math.floor(r() * 3000),
      dte: [2, 5, 9, 16, 30, 45, 90][Math.floor(r() * 7)], delta: (right === "c" ? 1 : -1) * Math.round((0.05 + r() * 0.4) * 100) / 100,
      sweep: r() < 0.3, tags: ask ? ["ask_side", right === "c" ? "bullish" : "bearish"] : ["bid_side"], bid: ask ? price - 0.08 : price, ask: ask ? price : price + 0.08,
      iv: Math.round((0.3 + r() * 0.9) * 100) / 100,
    });
    prints.push(p);
    const out = book.add(p);
    if (out.row && flagged(out.row)) rows.push(out.row);
  }
  book.hear(start + count * stepMs, 1);
  return { book, prints, rows, meta: book.meta() };
}

export function rail(page, s, o = {}) {
  const R = { page, ep: 7100, sq: 0, now: o.now || s.rows.reduce((m, r) => Math.max(m, r.ts), T0) + 400, conns: [], errors: [] };
  R.fresh = (state) => (state === "closed" ? RT.socketOnlyStream("wf", DAY, "closed", "market-closed") : RT.streamEntry({ k: "wf", readAt: R.now, session: DAY, now: R.now, updatedAt: R.now }));
  R.snap = (rows, meta, state) => RT.frame("wf", { ep: R.ep, sq: R.sq, at: R.now, snap: true, fresh: R.fresh(state), meta: { ...meta, via: "socket" }, rows });
  R.hello = (rows, meta, state) => RT.ctlFrame("hello", { ep: R.ep, at: R.now,
    meta: { transport: "ws", upstream: "socket", mode: "on", audience: "members", topics: ["wf"], hbS: 5, cold: false, phase: state === "closed" ? "closed" : "rth", session: DAY, f: null },
    rows: [R.snap(rows, meta, state)] });
  R.send = (f) => {
    const bad = RT.checkFrame(f);
    if (bad.length) throw new Error("the test rail built a frame the contract refuses: " + bad.join(","));
    if (R.conns.length) R.conns[R.conns.length - 1].send(JSON.stringify(f));
  };
  R.delta = (rows, meta) => RT.frame("wf", { ep: R.ep, sq: ++R.sq, at: R.now, fresh: R.fresh("live"), meta: { ...meta, via: "socket" }, rows });
  return R;
}

export async function openWaterfall(browser, { viewport = { width: 1440, height: 820 }, design = true, rows = null, meta = null, state = "live", reduced = false, rail: railOff = false, served = {}, hash = "", push = false, before = null, touch = false } = {}) {
  const s = rows && meta ? { rows, meta } : session();
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, reducedMotion: reduced ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const R = rail(page, s);
  await page.addInitScript(() => {
    const start = document.startViewTransition;
    if (typeof start !== "function") return;
    window.__wfTransitions = [];
    document.startViewTransition = function (...args) {
      const t = start.apply(document, args);
      window.__wfTransitions.push(t.updateCallbackDone.catch(() => {}));
      return t;
    };
  });
  page.on("pageerror", (e) => R.errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|WebSocket/.test(m.text())) R.errors.push(m.text()); });
  let html = PAGES.waterfallPage({ username: "test", push });
  if (design) html = PAGES.designShell(html, true);
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === "/flows/waterfall/") return route.fulfill({ status: 200, contentType: "text/html", body: html });
    if (served[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(u.pathname)] || "text/plain", body: served[u.pathname] });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"rt_off","message":"off"}}' });
    if (u.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "pending" }) });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => {
    if (railOff) { ws.close({ code: 4011, reason: "off" }); return; }
    R.conns.push(ws);
    ws.onMessage(() => {});
    R.send(R.hello(s.rows, s.meta, state));
  });
  const beat = setInterval(() => { if (R.conns.length) R.send(RT.ctlFrame("hb", { ep: R.ep, at: R.now, meta: { phase: state === "closed" ? "closed" : "rth" } })); }, 4000);
  page.once("close", () => clearInterval(beat));
  if (typeof before === "function") await before(page);
  await page.goto(ORIGIN + "/flows/waterfall/" + hash);
  return { ctx, page, R, s };
}

export const settle = (page) => page.evaluate(() => Promise.all((window.__wfTransitions || []).splice(0)).then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))));

export const fixtureDay = { DAY, PREV, iso };
