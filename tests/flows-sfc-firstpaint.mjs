import { webkit } from "playwright";
import { startWorker, FLOWS_TEST_USER, SESSION_SECRET } from "./worker-server.mjs";
import { signFlowsSession } from "../shared/flows-auth.js";
const TOKEN = "shot-token-aaaaaaaaaaaaaaaaaaaaaa";
const server = await startWorker({ extraVars: [`FLOWS_INGEST_TOKEN:${TOKEN}`] });
const session = await signFlowsSession(FLOWS_TEST_USER, SESSION_SECRET, 3600, "1");
const HOST = "https://flows.test", url = (p) => HOST + p;
const PAGES = ["/flows/", "/flows/long/", "/flows/ticker/?t=INTC", "/flows/market/", "/flows/macro/", "/flows/moves/", "/flows/desk/", "/flows/events/", "/flows/now/", "/flows/network/", "/flows/strategy/", "/flows/positioning/"];
const VARIANTS = [["phone 1", []], ["phone 2", []], ["desk 1", [], { viewport: { width: 1440, height: 900 } }], ["desk 2", [], { viewport: { width: 1440, height: 900 } }], ["phone 3", []], ["desk 3", [], { viewport: { width: 1440, height: 900 } }]];
const run = async ([name, cut, shape]) => {
  const browser = await webkit.launch(), crashes = [], slow = [];
  const ctx = await browser.newContext(shape || { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.route("**/*", async (route) => {
    const r = route.request(), u = new URL(r.url());
    if (u.origin !== HOST || cut.some((c) => c.test(u.pathname))) return route.abort();
    const h = { ...r.headers(), cookie: "flows_session=" + session };
    delete h.host; delete h.origin; delete h.referer; delete h["accept-encoding"];
    try {
      const res = await fetch(server.baseURL + u.pathname + u.search, { method: r.method(), headers: h, body: ["GET", "HEAD"].includes(r.method()) ? undefined : r.postData() || "", redirect: "manual" });
      const headers = {}; for (const [k, v] of res.headers) if (!["content-encoding", "content-length", "transfer-encoding"].includes(k)) headers[k] = v;
      await route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) });
    } catch { await route.abort().catch(() => {}); }
  });
  let page = await ctx.newPage(), dead = false, visits = 0, first = "";
  page.on("crash", () => { dead = true; });
  for (let round = 0; round < 2; round++) for (const p of PAGES) {
    visits++;
    try { await page.goto(url(p), { waitUntil: "load", timeout: 15000 }); await page.waitForTimeout(1200); if (!first) first = await page.evaluate(() => "ground=" + (document.body.dataset.ground || "sheet") + " snow=" + (document.body.dataset.snow || "none")); } catch (e) { if (!dead) slow.push(p + " " + e.message.split("\n")[0].slice(0, 60)); }
    if (dead) { crashes.push(p); page = await ctx.newPage(); dead = false; page.on("crash", () => { dead = true; }); }
  }
  await browser.close();
  return (name + (first ? " " + first : "")).padEnd(40) + crashes.length + " crashes in " + visits + " visits   " + crashes.join(" ") + (slow.length ? "   other: " + slow.join(" | ") : "");
};
for (let i = 0; i < VARIANTS.length; i += 2) for (const line of await Promise.all(VARIANTS.slice(i, i + 2).map((v) => run(v).catch((e) => v[0] + " " + e.message.slice(0, 160))))) console.log(line);
await server.stop();
throw new Error("printed");
