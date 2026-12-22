import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRouter } from "../../server/router.js";
import { flowsPageRows, FLOWS_GONE, FLOWS_PAGE_SLUGS, FLOWS_PUBLIC_SLUGS } from "../../server/routes/flows-pages.js";
import { skyCookie, skyOf } from "../../shared/flows-sky.js";
import { NOW, answersFrom } from "./page-answers.mjs";
import { nightlyEmit } from "./nightly-emit.mjs";
import { fakeMe, handleMe } from "./member-render-world.mjs";
import * as OF from "./oracle-fixtures.mjs";

export { NOW };
const answer = answersFrom(nightlyEmit(), "-");
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ORIGIN = "https://example.test";
export const SIZES = Object.freeze({ d: [1440, 900], w: [2560, 1440], t: [1024, 768], m: [390, 844], n: [1200, 800], k: [320, 640] });
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webp": "image/webp", ".txt": "text/plain" };

const vars = Object.fromEntries([...readFileSync(path.join(ROOT, "wrangler.toml"), "utf8").matchAll(/^(FLOWS_[A-Z0-9_]+)\s*=\s*"([^"]*)"/gm)].map((m) => [m[1], m[2]]));
export const ENV = Object.freeze({ ...vars, FLOWS_DESIGN: "2", FLOWS_SNOW: "off", FLOWS_FALL: "on", FLOWS_SHEETS: "" });

const dayBack = (n) => new Date(Date.parse("2026-08-21T00:00:00Z") - n * 86400000).toISOString().slice(0, 10);
const year = Array.from({ length: 200 }, (_, i) => [dayBack(199 - i), Math.round(4e8 * Math.sin(i * 1.7) + 9e7 * Math.cos(i * 0.31))]);
const strips = Object.fromEntries(Array.from({ length: 60 }, (_, i) => ["SYA" + String(100 + i), [100, i < 33 ? -1e5 - i : 1e5 + i, 20 + (i % 20)]]));
export const SKY = skyOf({
  "tide-daily": { status: "ok", sessionDate: "2026-08-21", generatedAt: "2026-08-21T22:30:00Z", cols: ["d", "net"], days: year },
  market: { sessionDate: "2026-08-21", breadth: { bull: 300, bear: 400, flat: 3 }, vol: { ivRankMedian: 0.31, ivRankQuoted: 700 } },
  "live:market": { session: "2026-08-24", tide: { status: "ok", t: ["2026-08-24T14:30:00Z", "2026-08-24T15:20:00Z"], net: [5e6, -2.5e8] } },
  "live:strips": { session: "2026-08-24", fields: ["px", "net", "ivRank"], rows: strips },
});
export const SKY_COOKIE = "fx_sky=" + skyCookie(SKY);
export const NO_SKY = skyOf({});

const table = createRouter(flowsPageRows({
  currentFlowsUser: async (request) => { const who = request.headers.get("X-Test-User"); return who ? { username: who } : null; },
  readFlowsSummary: async () => null, isOwner: (env, username) => username === "anilkaya",
  scenesOn: () => true, voldeskOn: () => true, macroOn: () => true, macroLiveOn: () => true, now: () => NOW,
}));

export async function pageOf(pathname, { user = "member.alpha", cookie = "", env = {} } = {}) {
  const url = new URL(pathname, ORIGIN), headers = {};
  if (user) headers["X-Test-User"] = user;
  if (cookie) headers.Cookie = cookie;
  const res = await table.handle({ request: new Request(url, { headers }), url, env: { ...ENV, ...env }, ctx: {} });
  return { status: res.status, body: await res.text(), location: res.headers.get("Location") };
}

const QUERY = { ticker: "?t=NVDA", strategy: "?t=NVDA" };
const kept = (slug) => !(slug in FLOWS_GONE);
export const ROUTES = Object.freeze([
  { id: "login", url: "/flows/login/", open: true },
  ...FLOWS_PUBLIC_SLUGS.filter(kept).map((slug) => ({ id: slug, url: `/flows/${slug}/`, open: true })),
  ...FLOWS_PAGE_SLUGS.filter(kept).map((slug) => ({ id: slug === "" ? "overview" : slug, url: `/flows/${slug ? slug + "/" : ""}${QUERY[slug] || ""}`, open: false })),
]);

const NAMES = { v: 1, sessionDate: "2026-08-24", t: ["AAPL", "AMD", "MSFT", "NVDA", "SPY"], nm: ["Apple", "Advanced Micro Devices", "Microsoft", "NVIDIA", "SPDR S&P 500"], lg: [null, null, null, null, null], d: ["2026-08-24", "2026-08-24", "2026-08-24", "2026-08-24", "2026-08-24"] };

export async function openShell(browser, pathname, { size = "d", patch = null, api = null, me = {}, motion = false, sky = true, user = "member.alpha", forced = false, wait = true, touch = null, mobile = null, own = false } = {}) {
  const [width, height] = Array.isArray(size) ? size : SIZES[size], phone = width < 600, coarse = touch === null ? phone || size === "t" : touch;
  const ctx = await browser.newContext({ ...(own ? { viewport: null } : { viewport: { width, height }, deviceScaleFactor: 1, isMobile: mobile === null ? phone : mobile }), hasTouch: coarse, reducedMotion: motion ? "no-preference" : "reduce", forcedColors: forced ? "active" : "none" });
  if (sky) await ctx.addCookies([{ name: "fx_sky", value: SKY_COOKIE.slice(7), url: ORIGIN + "/flows/" }]);
  const page = await ctx.newPage(), asked = [], errors = [], state = fakeMe({ member: user, names: ["AAPL", "NVDA"], universe: NAMES.t, ...me });
  page.on("pageerror", (e) => errors.push(String(e.message)));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!existsSync(f)) return route.fulfill({ status: 404, body: "" });
      const type = MIME[path.extname(f)] || "application/octet-stream";
      if (patch && patch[u.pathname]) {
        let src = readFileSync(f, "utf8");
        for (const [from, to] of patch[u.pathname]) { if (!src.includes(from)) throw new Error("mutant anchor missing: " + from.slice(0, 80)); src = src.replaceAll(from, to); }
        return route.fulfill({ body: src, contentType: type });
      }
      return route.fulfill({ path: f, contentType: type });
    }
    if (u.pathname.startsWith("/api/me/")) return handleMe(route, state);
    if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"rt_off"}}' });
    if (u.pathname.startsWith("/api/flows/")) {
      const r = u.pathname.slice("/api/flows/".length);
      asked.push(r + u.search);
      const own = api ? await api(r, u, route) : undefined;
      if (own === true) return undefined;
      const body = own || (r === "sky" ? SKY : r === "names" ? NAMES : r === "oracle" ? (u.searchParams.get("top") ? OF.top() : u.searchParams.get("ts") ? { v: 1, names: {} } : OF.record({ ticker: u.searchParams.get("t") || "NVDA" })) : answer(r, u)) || { status: "pending" };
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "X-Server-Now": String(NOW) }, body: JSON.stringify(body) });
    }
    if (u.pathname.startsWith("/flows/")) {
      const cookie = (await route.request().allHeaders()).cookie || "";
      const got = await pageOf(u.pathname + u.search, { user, cookie }).catch(() => null);
      if (!got || got.status !== 200) return route.fulfill({ status: got ? got.status : 404, headers: got && got.location ? { Location: got.location } : {}, contentType: "text/html", body: got ? got.body : "" });
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: patch && patch.html ? patch.html.reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error("mutant anchor missing in the page: " + a.slice(0, 80)); return s.replaceAll(a, b); }, got.body) : got.body });
    }
    return route.fulfill({ status: 404, body: "" });
  });
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(ORIGIN + pathname, { waitUntil: "load" });
  if (wait) await quiet(page);
  return { ctx, page, asked, errors, me: state };
}

export async function carriesPages(browser) {
  const page = await browser.newPage(), style = "<!doctype html><style>@view-transition { navigation: auto }</style>";
  try {
    await page.route("**/*", (route) => route.fulfill({ contentType: "text/html", body: style + (route.request().url().endsWith("/two") ? "<h1>two</h1>" : '<a href="/two">one</a>') }));
    await page.addInitScript(() => addEventListener("pagereveal", (e) => { window.__carried = e.viewTransition ? "carried" : "plain"; }));
    await page.goto("https://moves.test/one", { waitUntil: "load" });
    await page.click("a");
    await page.waitForURL("**/two");
    return await page.waitForFunction(() => window.__carried, null, { polling: 100, timeout: 4000 }).then((h) => h.jsonValue(), () => "no frame");
  } finally { await page.close(); }
}

export async function quiet(page, { tries = 60, gap = 150, same = 5 } = {}) {
  let last = "", held = 0;
  for (let i = 0; i < tries && held < same; i++) {
    await page.waitForTimeout(gap);
    const now = await page.evaluate(() => document.getElementsByTagName("*").length + ":" + document.body.innerText.length + ":" + Boolean(window.FlowsUI && window.FlowsUI.sky)).catch(() => "");
    held = now === last && now ? held + 1 : 0;
    last = now;
  }
}
