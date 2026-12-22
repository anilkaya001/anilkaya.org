import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { freshHeaders } from "../../shared/flows-freshness.js";
import { nightlyEmit } from "./nightly-emit.mjs";
import { NOW, answersFrom } from "./page-answers.mjs";
import { ALONE } from "./alone-pages.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
export { NOW };

const answer = answersFrom(nightlyEmit(), "-");

export const SPECS = [
  { id: "login", fn: "loginPage", url: "/flows/login/", dock: false },
  { id: "about", fn: "aboutPage", url: "/flows/about/", dock: false },
  { id: "overview", fn: "overviewPage", url: "/flows/" },
  { id: "long", fn: "sidePage", args: { side: "long" }, url: "/flows/long/" },
  { id: "short", fn: "sidePage", args: { side: "short" }, url: "/flows/short/" },
  { id: "watch", fn: "watchPage", url: "/flows/watch/" },
  { id: "market", fn: "marketPage", args: { voldesk: true, field: true, read: true }, url: "/flows/market/" },
  { id: "network", fn: "networkPage", url: "/flows/network/" },
  { id: "now", fn: "nowPage", url: "/flows/now/" },

  { id: "unusual", fn: "unusualPage", url: "/flows/unusual/" },
  { id: "events", fn: "eventsPage", url: "/flows/events/" },
  { id: "moves", fn: "movesPage", url: "/flows/moves/" },
  { id: "rotation", fn: "rotationPage", url: "/flows/rotation/" },
  ...ALONE.map((p) => ({ id: p.key, fn: p.page, url: p.path })),
  { id: "waterfall", fn: "waterfallPage", url: "/flows/waterfall/" },
  { id: "atlas", fn: "atlasPage", url: "/flows/atlas/" },
  { id: "political", fn: "politicalPage", url: "/flows/political/" },
  { id: "political-layers", fn: "politicalPage", args: { layers: true }, url: "/flows/political/" },
  { id: "positioning", fn: "positioningPage", url: "/flows/positioning/" },
  { id: "strategy", fn: "strategyPage", url: "/flows/strategy/?t=NVDA" },
  { id: "desk", fn: "deskPage", url: "/flows/desk/" },
  { id: "ticker", fn: "tickerPage", url: "/flows/ticker/?t=NVDA" },
  { id: "ledger", fn: "ledgerPage", url: "/flows/ledger/" },
  { id: "flowlab", fn: "flowlabPage", url: "/flows/flowlab/" },
  { id: "macro", fn: "macroPage", url: "/flows/macro/" },
  { id: "status", fn: "statusPage", url: "/flows/status/" },
];


export async function mount(page, html, url, patch = null, api = null, now = NOW) {
  const asked = [];
  let inflight = 0;
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && patch[u.pathname]) {
        let src = readFileSync(f, "utf8");
        for (const [from, to] of patch[u.pathname]) { if (!src.includes(from)) throw new Error("mutant anchor missing: " + from); src = src.replaceAll(from, to); }
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"rt_off"}}' });
    if (u.pathname.startsWith("/api/flows/")) {
      const r = u.pathname.slice("/api/flows/".length);
      asked.push(r);
      const body = (api && api(r, u)) || answer(r, u) || { status: "pending" };
      let headers = { "X-Server-Now": String(now) };
      if (body && body.generatedAt && body.sessionDate) {
        const meta = { readAt: Date.parse(body.generatedAt), session: body.sessionDate, cadenceS: 86400, source: "actions", klass: "nightly" };
        try { headers = { ...headers, ...freshHeaders(meta, now, null).headers, "X-Payload-Updated": String(Date.parse(body.generatedAt)) }; } catch {}
      }
      return route.fulfill({ status: 200, contentType: "application/json", headers, body: JSON.stringify(body) });
    }
    if (u.pathname.startsWith("/api/me/")) {
      const body = api && api(u.pathname.slice("/api/".length), u);
      return route.fulfill(body ? { status: 200, contentType: "application/json", body: JSON.stringify(body) } : { status: 404, contentType: "application/json", body: '{"error":{"code":"not_found"}}' });
    }
    if (u.pathname.startsWith("/flows/") || u.pathname === "/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  const track = (r) => { if (/\/api\/flows\//.test(r.url())) inflight += r._d; };
  page.on("request", (r) => { r._d = 1; track(r); });
  page.on("requestfinished", (r) => { r._d = -1; track(r); });
  page.on("requestfailed", (r) => { r._d = -1; track(r); });
  await page.clock.install({ time: new Date(now) });
  await page.goto("https://example.test" + url, { waitUntil: "load" });
  await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }" });
  await page.waitForTimeout(400);
  let stable = 0;
  let last = -1;
  for (let i = 0; i < 160 && stable < 4; i++) {
    await page.waitForTimeout(100);
    const size = await page.evaluate(() => document.getElementsByTagName("*").length + document.body.innerText.length);
    if (inflight === 0 && size === last) stable++;
    else stable = 0;
    last = size;
  }
  return asked;
}

export const dropEmit = () => {};
