import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as SPLIT from "../../shared/flows-attrib.js";
import { phaseAt } from "../../shared/flows-freshness.js";
import { STRIP_FIELDS } from "../../shared/flows-live.js";
import { phaseView } from "../../shared/flows-live-worker.js";
import * as PAGES from "../../shared/flows-pages.js";
import { relationsOf } from "../../shared/flows-relations.js";
import { nightlyEmit } from "./nightly-emit.mjs";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const T = "AAPL", DAY0 = "2026-08-24", DAY = "2026-08-25";
export const CLOSED = Date.parse("2026-08-24T22:00:00Z"), OPEN = Date.parse("2026-08-25T15:30:00Z");
export const SIZE = Object.freeze({ desk: [1440, 900], wide: [2560, 1440], tablet: [1024, 768], phone: [390, 844] });
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
export const file = (p) => readFileSync(path.join(ROOT, p.replace(/^\//, "")), "utf8");

export const PAGE = PAGES.designShell(PAGES.tickerPage({ username: "test", scenes: true, privateLens: true, research: true, design: true, bars: true, now: CLOSED }), true);

let held = null;
export function emitted(key) {
  if (!held) held = nightlyEmit();
  const f = path.join(held, "-" + key + ".json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
}

const FIX = JSON.parse(readFileSync(new URL("../fixtures-attrib.json", import.meta.url), "utf8"));
const bars = (closes) => closes.map((c, i) => ({ d: FIX.days[i], c }));
const built = SPLIT.buildSplit({
  payload: FIX.payload, market: { t: "SPY", bars: bars(FIX.market), breaks: [] }, reacts: (t, j) => (FIX.reacts[j] || []).includes(t),
  names: FIX.names.map((x) => ({ t: x.t, industry: x.industry, bars: bars(x.closes), breaks: x.breaks })), funds: FIX.funds.map((x) => ({ t: x.t, set: x.set, holds: x.holds, bars: bars(x.closes), breaks: x.breaks })),
});
export const NIGHT = JSON.parse(JSON.stringify({ ...FIX.payload, split: built }).replaceAll(FIX.days[FIX.days.length - 1], DAY0));
const INDEX = SPLIT.changesIndex(NIGHT);
export const changes = (moves, market, readAt, fill = 0.004) => ({ v: 1, key: "live:changes", session: DAY, status: "ok", fresh: { readAt }, of: INDEX.of, m: SPLIT.bpOf(market), c: INDEX.names.map((t, i) => (Object.hasOwn(moves, t) ? (moves[t] === null ? null : SPLIT.bpOf(moves[t])) : SPLIT.bpOf(fill * ((i % 5) - 2)))) });
export const answerFor = (t, live = null, over = {}) => ({ ...relationsOf(NIGHT, t), split: SPLIT.splitNow(NIGHT, t, live, live ? 1 : null), days: { day: DAY0, q: 0.1, names: 82, read: 76, chance: 5, named: 0, mine: null }, ...over });

export const strips = (rows, readAt, session = DAY) => ({
  v: 1, key: "live:strips", session, status: "ok", fields: STRIP_FIELDS.map(([n]) => n), fresh: { readAt, vendorAt: readAt },
  rows: Object.fromEntries(Object.entries(rows).map(([t, [px, prev]]) => [t, STRIP_FIELDS.map(([n]) => (n === "px" ? px : n === "prev" ? prev : n === "chg" ? px / prev - 1 : null))])),
});

export async function openName(browser, { size = "desk", now = CLOSED, api = () => null, patch = {}, gone = [], ticker = T, hash = "", html = PAGE, media = {}, hold = {}, init = null } = {}) {
  const [width, height] = SIZE[size] || size, touch = size === "phone";
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: "reduce", ...media }), page = await ctx.newPage();
  const W = { page, errors: [], asked: [], now: () => now + (W.gone || 0), close: () => ctx.close() };
  page.setDefaultTimeout(30000);
  if (init) await page.addInitScript(init);
  page.on("pageerror", (e) => W.errors.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|WebSocket connection/.test(m.text())) W.errors.push(m.text()); });
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url()), q = u.searchParams, json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "X-Server-Now": String(W.now()) }, body: JSON.stringify(body) });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (hold[u.pathname]) await hold[u.pathname];
      if (!existsSync(f) || gone.includes(u.pathname)) return route.fulfill({ status: 404, body: "" });
      if (patch[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: patch[u.pathname](readFileSync(f, "utf8")) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/rt/")) return json({ error: { code: "rt_off" } }, 404);
    if (!u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    const r = u.pathname.replace("/api/flows/", ""), own = await api(r, q, W);
    if (r === "relations" || r === "hist") W.asked.push(r);
    if (own) return json(own.body, own.status || 200);
    if (["card", "card-x", "hist"].includes(r)) return json(emitted(r + "-" + q.get("t")) || { status: "absent" });
    if (r === "relations") return json(answerFor("SYA101"));
    if (["universe", "roster", "focus", "meta", "regime", "events"].includes(r)) return json(emitted(r) || { status: "pending" });
    if (r === "now") return json({ status: "ok", serverNow: W.now(), phase: phaseView(phaseAt(W.now())), keys: {} });
    if (r === "bars") return json({ error: { code: "chain_upstream" } }, 502);
    return json({ status: "pending" });
  });
  await page.clock.install({ time: new Date(now) });
  await page.goto("https://example.test/flows/ticker/?t=" + ticker + hash, { waitUntil: "load" });
  W.run = async (ms, step = 500) => { for (let t = 0; t < ms; t += step) { W.gone = (W.gone || 0) + step; await page.clock.runFor(step); if (step < 5000) await page.waitForTimeout(8); } await page.waitForTimeout(25); };
  W.until = async (test, arg, most = 160) => { for (let i = 0; i < most; i++) { if (await page.evaluate(test, arg)) return true; W.gone = (W.gone || 0) + 100; await page.clock.runFor(100); await page.waitForTimeout(35); } return false; };
  return W;
}

export const colour = `(v, on) => { const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); for (const f of ["#000", on, v]) if (f) { c.fillStyle = f; c.fillRect(0, 0, 1, 1); } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }`;
