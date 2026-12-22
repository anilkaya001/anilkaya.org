import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRouter } from "../../server/router.js";
import { flowsPageRows } from "../../server/routes/flows-pages.js";
import { universeOf, relationsOf, extrasOf, nightBefore, drawer } from "./screen-world.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const ORIGIN = "https://screen.test";
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h8v8H0z"/></svg>';
const FIRST = ["Harbour", "Cinder", "Marlow", "Quill", "Tamarind", "Osprey", "Larkspur", "Fennel", "Basalt", "Juniper", "Orchard", "Pewter", "Saffron", "Willow", "Zephyr"];
const LAST = ["Systems", "Holdings Inc", "Energy Partners", "Therapeutics", "Semiconductor Corp", "Foods", "Rail & Freight", "Materials Group", "Bancorp", "Property Trust"];

export function worldOf({ seed = 23, n = 260, live = true, ...o } = {}) {
  const u = universeOf(seed, n, o), rel = relationsOf(seed, u), d = drawer(seed ^ 0x77);
  const names = { v: 1, status: "ok", sessionDate: u.sessionDate, t: u.t, nm: u.t.map(() => `${d.pick(FIRST)} ${d.pick(LAST)}`), lg: u.t.map(() => (d.chance(0.6) ? 1 + d.int(9) : 0)), d: u.t.map(() => u.sessionDate) };
  const px = u.cols.px, scale = u.units.px[1], rows = {};
  if (live) u.t.forEach((t, i) => { if (i % 3 === 0) { const chg = Number((0.02 * d.z()).toFixed(5)); rows[t] = [Number(((px[i] / scale) * (1 + chg)).toFixed(2)), chg]; } });
  return { u, rel, names, x: extrasOf(seed, u), prev: nightBefore(seed, u), strips: { v: 1, key: "live:strips", status: "ok", session: "2026-08-25", fields: ["px", "chg"], units: {}, fresh: { readAt: "2026-08-25T18:41:00.000Z", cadenceS: 300 }, rows } };
}

const json = (body, headers = {}) => ({ contentType: "application/json", headers, body: JSON.stringify(body) });

export function freshHeaders(state, now = Date.now()) {
  const at = (ms) => new Date(now + ms).toISOString();
  return { "X-Fresh-State": state, "X-Fresh-Class": "quote", "X-Fresh-Read-At": at(-60000), "X-Fresh-Live-Until": at(state === "live" ? 240000 : -30000), "X-Fresh-Stale-At": at(600000), "X-Fresh-Session": "2026-08-25", "X-Server-Now": String(now) };
}

const drawn = new Map();
export async function pageHTML(env = {}, cookie = "") {
  const key = JSON.stringify([env, cookie]);
  if (!drawn.has(key)) {
    const router = createRouter(flowsPageRows({ currentFlowsUser: async () => ({ username: "test" }), readFlowsSummary: async () => null, isOwner: () => false })), url = new URL("/flows/screen/", ORIGIN);
    drawn.set(key, router.handle({ request: new Request(url, { headers: { Cookie: cookie } }), url, env: { FLOWS_DESIGN: "2", FLOWS_SCREEN: "on", FLOWS_ASSETS: "on", FLOWS_FALL: "on", ...env }, ctx: {} }).then((r) => r.text()));
  }
  return drawn.get(key);
}

export async function openScreen(browser, {
  size = [1440, 900], hash = "", search = "", env = {}, touch = false, motion = false, scheme = {}, files = {}, world = worldOf(), answers = {}, cookie = null, wait = true, late = true, dpr = 1, before = null, context = null,
} = {}) {
  const ctx = context || await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: motion ? "no-preference" : "reduce", hasTouch: touch, ...(browser && browser.browserType().name() === "firefox" ? {} : { isMobile: touch }), deviceScaleFactor: dpr, ...scheme });
  if (cookie !== null) await ctx.addCookies([{ name: "fx_screen", value: cookie, domain: "screen.test", path: "/flows", secure: false }]);
  const page = await ctx.newPage(), errors = [], asked = [], left = [];
  page.setDefaultTimeout(9000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(String(e.stack || e).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error" && !/status of (?:404|50\d)/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  const table = {
    "/api/flows/universe": () => json(world.u),
    "/api/flows/universe-x": () => json(world.x),
    "/api/flows/universe-prev": () => json(world.prev),
    "/api/flows/names": () => json(world.names),
    "/api/flows/relations": () => json(world.rel),
    "/api/flows/lk": () => json(world.strips, freshHeaders("live")),
    "/api/flows/now": () => json({ serverNow: Date.now(), phase: { phase: "closed", endsAt: null }, keys: {} }),
    "/api/flows/meta": () => json({ status: "ok", sessionDate: world.u.sessionDate, generatedAt: world.u.generatedAt }),
  };
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== ORIGIN) return r.abort();
    if (u.pathname === "/flows/logo") return r.fulfill({ contentType: "image/svg+xml", body: LOGO });
    if (u.pathname.startsWith("/api/")) {
      asked.push(u.pathname + u.search);
      const make = answers[u.pathname] || table[u.pathname];
      const got = make ? await make(u, asked.filter((x) => x.startsWith(u.pathname)).length) : null;
      return got ? r.fulfill(got) : r.fulfill({ status: 404, ...json({}) });
    }
    if (Object.hasOwn(files, u.pathname)) return r.fulfill({ contentType: MIME[path.extname(u.pathname)], body: files[u.pathname] });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      return fs.existsSync(f) ? r.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" }) : r.fulfill({ status: 404, body: "" });
    }
    if (u.pathname !== "/flows/screen/") { left.push(u.pathname + u.search); return r.fulfill({ contentType: "text/html; charset=utf-8", body: "<!doctype html><title>left</title>" }); }
    return r.fulfill({ contentType: "text/html; charset=utf-8", body: files.html || (await pageHTML(env, (r.request().headers().cookie || "").split("; ").filter((c) => !c.startsWith("fx_screen=")).join("; "))) });
  });
  if (before) await before(page);
  await page.goto(`${ORIGIN}/flows/screen/${search}${hash ? "#" + hash : ""}`);
  if (wait) {
    await page.waitForFunction(() => { const r = document.getElementById("sc"); return r && r.dataset.state !== "loading"; }, null, { timeout: 15000 });
    if (late) await page.waitForFunction(() => { const r = document.getElementById("sc"), rows = [...document.querySelectorAll(".sc-m[data-late]")]; return r.dataset.state !== "ok" || rows.every((m) => m.dataset.late === "" && !m.hidden) || !rows.some((m) => m.dataset.late === "wait" || (m.dataset.late === "" && !m.hidden && !m.querySelector(".sc-x span"))); }, null, { timeout: 15000 }).catch(() => null);
    await page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))));
  }
  return { ctx, page, errors, asked, left, world };
}
