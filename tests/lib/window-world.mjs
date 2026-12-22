import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { designShell } from "../../shared/flows-pages.js";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };

export const DAY = "2026-10-12";
export const NOW = Date.parse(DAY + "T18:41:07Z");
export const TOKEN = "0123456789abcdef";
const OPEN = Date.parse(DAY + "T13:30:00Z");

const SECTORS = ["Technology", "Financials", "Energy", "Healthcare", "Industrials", "Utilities"];
export const NAMES = Array.from({ length: 26 }, (_, i) => ["SYA" + String(101 + i), SECTORS[(i * 5 + (i >> 2)) % SECTORS.length]]);
export const UNIVERSE = { status: "ok", sessionDate: "2026-10-09", n: NAMES.length, sectors: SECTORS, t: NAMES.map((n) => n[0]), sec: NAMES.map((n) => SECTORS.indexOf(n[1])) };

const dice = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function windowsOf(n = 120, seed = 7) {
  const next = dice(seed), out = [];
  for (let i = 0; i < n; i++) {
    const [t] = NAMES[Math.floor(next() ** 1.7 * NAMES.length)], cp = next() > 0.42 ? "C" : "P", k = 40 + 5 * Math.floor(next() * 60), exp = ["2026-10-16", "2026-11-20", "2026-12-18", "2027-01-15", "2028-01-21"][Math.floor(next() * 5)];
    const prem = Math.round(40000 * Math.exp(next() * 5.2)) + i, kind = next(), start = OPEN + Math.floor(next() * 18300) * 1000 + i;
    const ask = kind < 0.4 ? 0.97 : kind < 0.75 ? 0.06 : kind < 0.85 ? 0.52 : 0.2, bid = kind < 0.4 ? 0.01 : kind < 0.75 ? 0.9 : kind < 0.85 ? 0.44 : 0.12;
    const r = { t, cp, k, exp, oc: t + "|" + exp + cp + k, spanStart: new Date(start).toISOString(), spanEnd: new Date(start + 9e4).toISOString(), prem, askPrem: Math.round(prem * ask), bidPrem: Math.round(prem * bid), size: 50 + Math.floor(next() * 9000), oi: Math.floor(next() * 12000), px: k * (0.8 + 0.4 * next()), ivStart: 0.4, ivEnd: 0.42 };
    if (kind > 0.95) { delete r.askPrem; delete r.bidPrem; }
    if (i % 4 === 1) r.sweep = true; else if (i % 5 === 2) r.floor = true;
    out.push(r);
  }
  return out;
}

export const alertsOf = (rows, over = {}) => ({ status: "ok", sessionDate: DAY, generatedAt: new Date(NOW - 5e4).toISOString(), readAt: new Date(NOW - 6e4).toISOString(), rows, seen: rows.length + 300, vendorTruncated: true, ...over });

export function split(r) {
  const a = r.askPrem, b = r.bidPrem, stated = typeof a === "number" && typeof b === "number" && a >= 0 && b >= 0 && r.prem > 0 && (r.cp === "C" || r.cp === "P");
  const over = stated && a + b > r.prem ? r.prem / (a + b) : 1, ask = stated ? a * over : 0, bid = stated ? b * over : 0;
  return { stated, ask, bid, up: r.cp === "C" ? ask : bid, down: r.cp === "C" ? bid : ask, none: Math.max(0, r.prem - ask - bid) };
}

export const trt = (ms) => new Date(ms + 108e5).toISOString().slice(11, 16);

export function money(v) {
  const unit = [[1e9, "B"], [1e6, "M"], [1e3, "K"]];
  let k = unit.findIndex(([u]) => v >= u);
  if (k < 0) return "$" + Math.round(v);
  const say = (i) => { const u = unit[i][0], x = v / u, ten = x >= 100 ? 1 : x >= 10 || i === 2 ? 10 : 100; return Math.round(v / (u / ten)) / ten; };
  if (say(k) >= 1000 && k > 0) k--;
  const x = say(k);
  return "$" + (x >= 100 ? x.toFixed(0) : x >= 10 || k === 2 ? x.toFixed(1) : x.toFixed(2)) + unit[k][1];
}

export function plant(edits) {
  const out = {};
  for (const [file, from, to] of edits) {
    const src = out[file] || fs.readFileSync(path.join(ROOT, file), "utf8");
    if (src.split(from).length !== 2) throw new Error("a planted build's anchor must occur once in " + file + ": " + from.slice(0, 80));
    out[file] = src.replace(from, () => to);
  }
  return out;
}

export async function openWindow(browser, slug, html, { size = [1440, 900], coarse = false, alerts = alertsOf(windowsOf()), status = 200, universe = UNIVERSE, files = {}, hash = "", rail = null, motion = "reduce", colours = "none", clock = NOW } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: coarse, isMobile: coarse, deviceScaleFactor: 1, reducedMotion: motion, forcedColors: colours, colorScheme: "dark" });
  const asked = [], errors = [], world = { alerts, status };
  if (clock) await context.addInitScript(`(() => { const R = Date, base = ${clock}, at = R.now(); const now = () => base + (R.now() - at); globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } }; })();`);
  let socket = null;
  await context.routeWebSocket(/\/api\/rt\/ws/, (ws) => { if (!rail) { ws.close({ code: 4011, reason: "off" }); return; } socket = ws; rail(ws); });
  const page0 = designShell(html, true);
  await context.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const name = u.pathname.slice(1), f = path.join(ROOT, name);
      if (files[name]) return route.fulfill({ body: files[name], contentType: MIME[path.extname(f)] });
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/")) asked.push(u.pathname + u.search);
    const json = (body, code = 200) => route.fulfill({ status: code, contentType: "application/json", headers: { "X-Server-Now": String(NOW) }, body: JSON.stringify(body) });
    if (u.pathname.startsWith("/api/rt/")) return json({ error: { code: "rt_off", message: "off" } }, 404);
    if (u.pathname === "/api/flows/flowalerts") return world.status === 200 ? json(world.alerts) : json({}, world.status);
    if (u.pathname === "/api/flows/universe") return json(universe);
    if (u.pathname.startsWith("/api/flows/")) return json({ status: "pending", rows: [] });
    if (u.pathname === "/peer.html") return route.fulfill({ contentType: "text/html; charset=utf-8", body: '<!doctype html><html lang="en"><title>peer</title></html>' });
    if (u.pathname === "/flows/" + slug + "/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: page0 });
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: '<!doctype html><html lang="en"><title>left</title></html>' });
    return route.fulfill({ status: 404, body: "" });
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e.message || e).slice(0, 200)));
  await page.goto("https://example.test/flows/" + slug + "/" + hash);
  return { context, page, errors, asked, world, socket: () => socket };
}

export async function peerOf(context) {
  const peer = await context.newPage();
  await peer.goto("https://example.test/peer.html");
  await peer.evaluate((token) => { window.got = []; window.bc = new BroadcastChannel("flows-link:" + token); window.bc.onmessage = (e) => window.got.push(e.data); }, TOKEN);
  return { page: peer, got: () => peer.evaluate(() => window.got), send: (slot, sel) => peer.evaluate(([k, v]) => window.bc.postMessage({ v: 1, id: "peer0001", s: { [k]: v } }), [slot, sel]) };
}

export const cutText = (scope) => {
  const out = [];
  for (const el of document.querySelectorAll(scope + " *")) {
    if (el.children.length || !el.textContent.trim() || !el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || el.closest(".visually-hidden, [inert], svg")) continue;
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 1 && cs.overflowX !== "visible" && cs.textOverflow !== "ellipsis") out.push(el.textContent.trim().slice(0, 40));
  }
  return out;
};
