import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assetShell, designShell } from "../../shared/flows-pages.js";
import { DASH, MINUS, fixedUnitDp, formatFixed, formatScaled } from "../../shared/flows-display-round.js";
import { audit, focusAudit } from "./design2-audit.mjs";
import { luxFaults, luxRead, readWith, SIZES } from "./lux-audit.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const ORIGIN = "https://example.test";
const MIME = Object.freeze({ ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" });
const PENDING = Object.freeze({ status: "pending", rows: [] });

export const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

export function patched(file, list) {
  let text = read(file.replace(/^\//, ""));
  for (const [from, to] of list) {
    const n = text.split(from).length - 1;
    if (n !== 1) throw new Error(`a planted build must apply once; this one applies ${n} times in ${file}: ${from.slice(0, 90)}`);
    text = text.replace(from, () => to);
  }
  return text;
}

export async function openBench(browser, { html, url, api = () => undefined, size = "d", now = null, patch = {}, reduced = true, touch = null, assets = false, inert = [], stubs = {} }) {
  const [width, height] = Array.isArray(size) ? size : SIZES[size], coarse = touch === null ? width < 700 : touch;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: coarse, isMobile: coarse, reducedMotion: reduced ? "reduce" : "no-preference" });
  const page = await context.newPage(), errors = [], requests = [];
  const files = new Map([...Object.entries(patch).map(([file, list]) => [file, patched(file, list)]), ...inert.map((file) => [file, "void 0;"]), ...Object.entries(stubs)]);
  const served = designShell(assets ? assetShell(html, true) : html, true);
  page.on("pageerror", (e) => errors.push(String(e)));
  if (now !== null) await page.clock.install({ time: now });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    requests.push(u.pathname + u.search);
    if (u.pathname.startsWith("/assets/")) {
      const file = path.join(ROOT, u.pathname), type = MIME[path.extname(file)] || "application/octet-stream";
      if (files.has(u.pathname)) return route.fulfill({ body: files.get(u.pathname), contentType: type });
      return fs.existsSync(file) ? route.fulfill({ path: file, contentType: type }) : route.fulfill({ status: 404, body: "" });
    }
    if (u.pathname.startsWith("/api/")) {
      const got = await api(u, requests);
      if (got === "abort") return route.abort();
      const whole = got && Object.hasOwn(got, "httpStatus");
      const status = whole ? got.httpStatus : u.pathname.startsWith("/api/rt/") && got === undefined ? 404 : 200, body = whole ? got.body : got === undefined ? PENDING : got;
      return route.fulfill({ status, contentType: "application/json", body: typeof body === "string" ? body : JSON.stringify(body) });
    }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: served });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto(ORIGIN + url);
  return { page, context, errors, requests, close: () => context.close() };
}

export async function still(page, tries = 40) {
  let last = "", same = 0;
  for (let i = 0; i < tries && same < 3; i++) {
    await page.waitForTimeout(90);
    const now = await page.evaluate(() => [document.querySelectorAll("body *").length, document.body.innerText.length, document.querySelectorAll("svg path").length].join(":"));
    same = now === last ? same + 1 : 0;
    last = now;
  }
}

export async function layoutFaults(page, { scrolls = false, focus = 14 } = {}) {
  await still(page);
  const base = await page.evaluate(audit), seen = await page.evaluate(luxRead, readWith()), ring = await page.evaluate(focusAudit, focus);
  const bad = [...luxFaults(seen, base), ...ring.bad.map((b) => "NO FOCUS RING: " + b)];
  if (!scrolls && base.sh > base.ih + 1) bad.push(`THE PAGE SCROLLS ${base.sh - base.ih}px`);
  if (base.design !== "2") bad.push("THE DESIGN IS NOT ON");
  return bad;
}

export async function crowdFaults(page) {
  const bad = (await layoutFaults(page, { scrolls: true })).filter((b) => !b.startsWith("AN EMPTY PANE"));
  return bad.concat(await page.evaluate(() => [...document.querySelectorAll(".lx-tb > .lx-tr")].filter((r) => r.checkVisibility()).flatMap((r) => {
    const box = r.getBoundingClientRect();
    return [...r.querySelectorAll(".is-two > *")].filter((e) => { const q = e.getBoundingClientRect(); return q.height > 0 && (q.top < box.top - 0.5 || q.bottom > box.bottom + 0.5); }).map((e) => "A LINE OUTSIDE ITS ROW: " + e.textContent.slice(0, 40));
  }).slice(0, 12)));
}

export const tableOf = (page, selector) => page.evaluate((q) => {
  const root = document.querySelector(q);
  if (!root) return null;
  const cell = (n) => ({ text: (n.querySelector(".lx-tv") || n).textContent.trim(), tone: n.dataset.tone || null, title: n.title || null, marks: n.querySelectorAll(".lx-mk").length, parts: [...n.children].map((x) => x.textContent) });
  return [...root.querySelectorAll(".lx-tb > *")].map((r) => (r.classList.contains("lx-band") ? { band: r.querySelector("b").textContent, note: r.querySelector("b + span").textContent.trim() } : Object.fromEntries([...r.querySelectorAll(":scope > .lx-tc")].map((n) => [n.dataset.k, cell(n)]))));
}, selector);

const BRAND = /\b(vendor|tape)\b/i, ZONE = /\b(ET|EST|EDT|UTC|GMT|CET)\b/, WALLET = /0x[0-9a-f]{12,}/i, BROKEN = /\bNaN\b|\bundefined\b|\bnull\b|\[object|Infinity/;

export async function wordFaults(page, { most = 14, never = null } = {}) {
  const text = await page.evaluate(() => {
    const shown = (e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest("[inert], [hidden], script, style, template, title");
    const own = [...document.querySelectorAll("#flowsMain *, dialog[open] *")].filter((e) => shown(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
    return own.map((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("").trim()).concat([...document.querySelectorAll("#flowsMain [title], dialog[open] [title]")].map((e) => e.title)).filter(Boolean);
  });
  const bad = [];
  for (const t of new Set(text)) {
    if (BRAND.test(t)) bad.push("A WORD THE SITE NEVER USES: " + t.slice(0, 80));
    if (ZONE.test(t)) bad.push("A TIME ZONE OTHER THAN TRT: " + t.slice(0, 80));
    if (WALLET.test(t)) bad.push("AN ADDRESS: " + t.slice(0, 60));
    if (BROKEN.test(t)) bad.push("A BROKEN VALUE: " + t.slice(0, 60));
    if (never && never.test(t)) bad.push("A CLAIM THE DATA DOES NOT MAKE: " + t.slice(0, 80));
    for (const line of t.split(/(?<=[.!?])\s+/)) if (/[.!?]$/.test(line) && line.split(/\s+/).length > most) bad.push(`A SENTENCE OF ${line.split(/\s+/).length} WORDS: ` + line.slice(0, 120));
  }
  return bad;
}

export const pct = (v, dp = 1, plus = false) => formatFixed(v, { dp, shift: 2, suffix: "%", plus });
export const px = (v, dp = 2) => formatFixed(v, { dp, group: true });
export const signed = (v, dp = 0) => formatFixed(v, { dp, plus: true });
export const num = (v) => formatScaled(v, fixedUnitDp(undefined));
export const money = (v, plus = false) => formatScaled(v, fixedUnitDp(undefined), "$", plus);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const day = (iso) => MONTHS[Number(iso.slice(5, 7)) - 1] + " " + Number(iso.slice(8, 10));
export const trt = (at) => new Date(Date.parse(at) + 3 * 3600000).toISOString();
export const clock = (at) => trt(at).slice(11, 16);
export { DASH, MINUS };
