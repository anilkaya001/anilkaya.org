import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as MEMBER from "../../server/member-store.js";
import * as STORE from "../../server/store.js";
import * as BOOKS from "../../server/books.js";
import * as ROUTE from "../../server/routes/flows-book.js";
import * as ME from "../../server/routes/flows-me.js";
import { FLOWS_PAGES, assetShell, bookNav, designShell } from "../../shared/flows-pages.js";
import { createDesk } from "../../shared/flows-book-engine.js";
import { openBooks, packBooks } from "../../shared/flows-book-doc.js";
import { STRIP_FIELDS } from "../../shared/flows-live.js";
import { RT_ROW_FIELDS, checkFrame, ctlFrame, frame, streamEntry } from "../../shared/flows-rt.js";
import { launch } from "./browser.mjs";
import { ALICE, KEY, memberSchemaSql } from "./member-world.mjs";
import { buildBook } from "./book-server.mjs";
import { records } from "./book-face.mjs";
import { storedWorld } from "./book-stored.mjs";
import { AT, option, recordOf, shares, surface, tied, gaussPool, flatLaw } from "./book-world.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const M = { member: MEMBER, store: STORE, books: BOOKS, route: ROUTE, me: ME }, schemaSql = memberSchemaSql();

export const NOW = Date.parse("2026-12-21T20:18:00Z"), X = "2027-01-15", FAR = "2027-02-19", PATHS = 3000, MIN = 60000;
export const ORIGIN = "https://book.test";
const LOGO = "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA";

const leg = (side, type, k, mid, expiry = X) => ({ sym: "x", side, qty: 1, type, k, mid, expiry });
const CARDS = {
  SYB201: { ideas: ["S1"], structures: [{ id: "S1", family: "put-debit-spread", expiry: X, legs: [leg(1, "P", 140, 6.2), leg(-1, "P", 130, 2.15)] }] },
  SYC302: { ideas: ["S1"], structures: [{ id: "S1", family: "long-straddle", expiry: X, legs: [leg(1, "C", 60, 3.1), leg(1, "P", 60, 2.9)] }] },
  SYD403: { ideas: ["S1"], structures: [{ id: "S1", family: "single-call", expiry: FAR, legs: [leg(1, "C", 250, 11.5, FAR)] }] },
};
export const IDEAS = [{ t: "SYB201", id: "put-debit-spread" }, { t: "SYC302", id: "long-straddle" }, { t: "SYD403", id: "single-call" }];

const onDay = (r, at) => (at === r.at ? r : { ...r, at, s: at, px: r.px * 1.012, c: r.c.map((c) => c * 1.012), ex: r.ex.map((e) => [e[0], e[1], e[2] * 1.012, ...e.slice(3)]) });
export function docs(more = {}, at = AT) {
  const m = gaussPool(260, "face"), flat = recordOf({ t: "SYE504", px: 90, b: 1.2, r2: 0.3, r: tied(m, 0.5, "flat").map((z) => 0.025 * z), g: flatLaw(0.025), v: null, ex: surface(90, 0.55).map((e) => [...e.slice(0, 4), "flat", e[5], e[6], null]) });
  return { ...storedWorld([...records(), flat].map((r) => onDay(r, at)), { ideas: IDEAS, covered: ["SYF605"], logos: { SYB201: LOGO }, cards: CARDS }), ...QUOTED, ...more };
}
const quoted = (t, px, q) => ({ ["quotes:" + t]: { v: 1, ticker: t, sessionDate: "2026-12-18", generatedAt: "2026-12-18T20:41:00Z", px, n: q.length, twoSided: q.length, q } });
export const QUOTED = { ...quoted("SYB201", 139.9, [["SYB201270115C00145000", 5.05, 5.35], ["SYB201270115C00150000", 3.2, 3.4]]), ...quoted("SYC302", 60.1, [["SYC302270108P00055000", 0.6, 0.7], ["SYC302270108P00060000", 2.1, 2.3]]) };

export const HELD = () => [option("SYB201", 10, "C", 145, X, 5.2), { t: "SYC302", f: "vertical", n: -5, e: 1.2, legs: [{ q: 1, y: "P", k: 60, x: "2027-01-08" }, { q: -1, y: "P", k: 55, x: "2027-01-08" }] }, shares("SYD403", 100, 230), option("SYD403", 2, "C", 250, FAR)];
export const bookOf = (positions, n = "Main") => packBooks({ at: 0, books: [{ n, p: positions }] });
const NAMES = { v: 1, status: "ok", t: ["SPY", "SYB201", "SYC302", "SYD403", "SYE504", "SYF605"], nm: ["The market fund", "Beta Systems", "Cedar Foods", "Delta Rail", "Ember Labs", "Fern Bank"], lg: [0, 1, 0, 0, 0, 0] };
export const STRIPS = { status: "ok", session: "2026-12-21", fields: ["px", "prev", "chg"], rows: { SPY: [704, 700, 0.0057], SYB201: [143, 140, 0.0214], SYC302: [60.5, 60, 0.0083] }, fresh: { readAt: "2026-12-21T20:16:00Z", session: "2026-12-21", cadenceS: 300, source: "worker" } };
export const freshHead = ({ state = "live", readAt = "2026-12-21T20:16:00Z", session = "2026-12-21", liveUntil = NOW + 3 * MIN, staleAt = NOW + 40 * MIN } = {}) => ({ "X-Fresh-State": state, "X-Fresh-Read-At": readAt, "X-Fresh-Session": session, "X-Fresh-Live-Until": new Date(liveUntil).toISOString(), "X-Fresh-Stale-At": new Date(staleAt).toISOString() });

export const html = (paths) => bookNav(assetShell(designShell(FLOWS_PAGES.bookPage({ username: ALICE }), true), true), true, "book").replace('id="bkWorker"', () => `id="bkWorker" data-paths="${paths}"`);

export const browserFor = async (name = process.env.BOOK_ENGINES || "") => (/^(webkit|firefox)$/.test(name) ? (await import("playwright"))[name].launch() : launch());

const clockAt = (at) => `(() => { const R = Date; globalThis.__bookAt = ${at}; const D = class extends R { constructor(...a) { if (a.length) super(...a); else super(globalThis.__bookAt); } static now() { return globalThis.__bookAt; } }; globalThis.Date = D; })();`;

export async function open(browser, { size = [1440, 900], touch = false, key = true, member = null, device = null, stored = docs(), strips = STRIPS, hash = "", mutate = {}, motion = false, block = {}, hold = {}, paths = PATHS, noWorker = null, server = null, limit = {}, now = NOW, path: where = "/flows/book/", page: markup = null, api = null, spoil = false, rail = false, head = freshHead(), beat = {} } = {}) {
  const world = server || buildBook(M, { schemaSql, docs: stored, env: { MEMBER_STATE_KEY: key ? KEY : "" }, ...limit });
  if (member) await world.send("PUT", "/api/me/books", { tag: '"b0"', body: { books: member } });
  if (spoil) { const { ct } = world.rowOf(ALICE), i = ct.length >> 1; world.f.db.prepare("UPDATE member_books SET ct = ? WHERE member_id = ?").run(ct.slice(0, i) + (ct[i] === "A" ? "B" : "A") + ct.slice(i + 1), ALICE); }
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch && browser.browserType().name() !== "firefox", deviceScaleFactor: 1, reducedMotion: motion ? "no-preference" : "reduce" });
  await ctx.addInitScript(clockAt(now));
  await ctx.addInitScript(() => { globalThis.__tall = []; globalThis.__cut = []; addEventListener("DOMContentLoaded", () => { const risk = document.getElementById("bkRisk"); if (risk) new MutationObserver(() => { const n = risk.querySelector(".bk-slice svg"), t = n && n.getAttribute("height"); if (t && !document.getElementById("bk").dataset.busy && globalThis.__cut.at(-1) !== t) globalThis.__cut.push(t); }).observe(risk, { childList: true, subtree: true }); const p = document.getElementById("bkPlot"), note = () => { if (p.querySelector("canvas") && globalThis.__tall.at(-1) !== p.clientHeight) globalThis.__tall.push(p.clientHeight); }; if (p) { new MutationObserver(note).observe(p, { childList: true }); new ResizeObserver(note).observe(p); } }); });
  if (noWorker === "refused") await ctx.addInitScript(() => { const Own = window.Worker; window.Worker = class extends Own { constructor(src, o) { if (String(src).includes("flows-book-worker")) throw new Error("no worker"); super(src, o); } }; });
  if (block.storage) await ctx.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } }); });
  let lost = noWorker === "lost";
  const x = { world, ctx, errors: [], logs: [], calls: [], fail: { ...(block.fail || {}) }, hold: { ...hold }, strips, head, beat };
  const answer = async (route) => {
    const r = route.request(), u = new URL(r.url()), json = (status, body, headers = {}) => route.fulfill({ status, contentType: "application/json", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
    if (u.origin !== ORIGIN) { x.calls.push({ m: r.method(), url: r.url(), body: r.postData(), out: true }); return route.abort(); }
    if (x.hold[u.pathname]) await x.hold[u.pathname];
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (lost && u.pathname.includes("flows-book-worker")) { lost = false; return route.fulfill({ status: 404, body: "" }); }
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      const edit = mutate[u.pathname], body = fs.readFileSync(f, edit ? "utf8" : null);
      return route.fulfill({ contentType: MIME[path.extname(f)] || "application/octet-stream", body: edit ? edit(body) : body });
    }
    if (u.pathname === "/flows/book/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: html(paths) });
    if (markup && u.pathname === where.split("?")[0]) return route.fulfill({ contentType: "text/html; charset=utf-8", body: markup });
    x.calls.push({ m: r.method(), url: u.pathname + u.search, body: r.postData() });
    if (x.fail[u.pathname]) return json(x.fail[u.pathname], { error: { code: "x", message: "x" } });
    if (world.rows.some((row) => row.path === u.pathname)) {
      const out = await world.send(r.method(), u.pathname, { raw: r.postData() || undefined, tag: r.headers()["if-match"] });
      return json(out.status, out.text);
    }
    const own = api && api(u.pathname.replace("/api/flows/", ""), u);
    if (own) return json(200, own);
    if (u.pathname === "/api/flows/names") return json(200, NAMES);
    if (u.pathname === "/api/flows/lk") return x.strips ? json(200, x.strips, x.head) : json(404, {});
    if (u.pathname === "/api/flows/now") return json(200, { serverNow: new Date(now).toISOString(), phase: { phase: "closed", session: "2026-12-21", endsAt: "2026-12-22T09:00:00Z" }, keys: {}, ...x.beat });
    return json(404, {});
  };
  x.visit = async (at = hash, to = where) => {
    const page = await ctx.newPage();
    page.on("pageerror", (e) => x.errors.push(String(e)));
    page.on("console", (m) => x.logs.push(m.text()));
    await page.route("**/*", answer);
    await page.routeWebSocket(/\/api\/rt\//, (ws) => {
      const u = new URL(ws.url());
      x.calls.push({ m: "WS", url: u.pathname + u.search, body: null });
      if (!rail) { ws.close({ code: 4011 }); return; }
      ws.onMessage((m) => { x.calls.push({ m: "WS", url: u.pathname, body: String(m) }); });
      x.rail = railOf(ws);
    });
    if (device) { await page.goto(`${ORIGIN}/assets/version.txt`); await page.evaluate(([k, v]) => localStorage.setItem(k, v), device); device = null; }
    await page.goto(`${ORIGIN}${to}${at}`, { waitUntil: "load" });
    return page;
  };
  x.page = await x.visit();
  x.settled = (page = x.page, ms = 45000) => page.waitForFunction((n) => { const b = document.getElementById("bk"), law = document.getElementById("bkLaw"); return b && b.dataset.busy === "" && ["book", "example"].includes(b.dataset.state) && law.textContent.endsWith(" paths") && !law.textContent.includes(" of ") && document.querySelector("#bkAnswer b, #bkAnswer span:not(.bk-wait)") && n; }, true, { timeout: ms });
  x.close = () => ctx.close();
  return x;
}

const FIELDS = STRIP_FIELDS.map(([name]) => name);
function railOf(ws) {
  let sq = 0;
  const send = (f) => { const bad = checkFrame(f); if (bad.length) throw new Error("a frame the contract refuses: " + bad.join()); ws.send(JSON.stringify(f)); };
  const row = (t, px, at) => [t, at - 800, ...FIELDS.map((f) => (f === "px" ? px : f === "qa" ? 1 : null))];
  const px = (prices, at, more) => frame("px", { ep: 9100, sq, at, fresh: streamEntry({ k: "px", readAt: at, vendorAt: at - 800, session: "2026-12-21", now: at, updatedAt: at }), ...more, meta: { status: "ok", reason: null, rowDate: "2026-12-21", asked: 9, returned: 9, ahead: { n: 0, maxS: 0 }, off: 0, ...(more.snap ? { cols: RT_ROW_FIELDS.px, missing: [], prevFill: null } : {}) }, rows: Object.entries(prices).map(([t, v]) => row(t, v, at)) });
  return {
    hello: (prices, at) => send(ctlFrame("hello", { ep: 9100, at, meta: { transport: "ws", upstream: "rest", mode: "on", audience: "members", topics: ["px"], hbS: 5, cold: false, phase: "rth", session: "2026-12-21", f: null }, rows: [px(prices, at, { snap: true })] })),
    tick(prices, at) { sq++; send(px(prices, at, {})); },
    beat: (at) => send(ctlFrame("hb", { ep: 9100, at, meta: { upstream: "rest", topics: {} } })),
  };
}

export async function reference(world, positions, { prices = {}, measure = "history", horizon = 21, paths = PATHS, now = NOW, more = true } = {}) {
  const names = [...new Set(positions.map((p) => p.t))], pack = (await world.send("POST", "/api/flows/book/pack", { body: { t: names } })).json, out = {}, queue = [];
  const d = createDesk((m) => { if (m.kind === "more") { const { kind, id, ...rest } = m; out.more = { ...out.more, ...rest }; return; } out[m.kind] = m[m.kind]; if (m.grid) out.grid = m.grid; }, (f) => queue.push(f));
  d.handle({ kind: "run", id: 1, pack, positions, now, prices, measure, horizon, paths, more });
  while (queue.length) queue.shift()();
  return { ...out, more: out.more || {}, pack, positions };
}

export const livePrices = (positions, strips = STRIPS) => Object.fromEntries([...new Set([...positions.map((p) => p.t), "SPY"])].filter((t) => strips && strips.rows[t]).map((t) => [t, strips.rows[t][0]]));
export { AT, openBooks, packBooks, option, shares };
