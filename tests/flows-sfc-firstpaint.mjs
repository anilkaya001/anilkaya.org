import { webkit } from "playwright";
import { startWorker, FLOWS_TEST_USER, SESSION_SECRET } from "./worker-server.mjs";
import { signFlowsSession } from "../shared/flows-auth.js";
const TOKEN = "shot-token-aaaaaaaaaaaaaaaaaaaaaa";
const server = await startWorker({ extraVars: [`FLOWS_INGEST_TOKEN:${TOKEN}`] });
const board = { side: "long", generatedAt: new Date().toISOString(), sessionDate: "2026-08-25", status: "ok", universe: 264, enriched: 60,
  rows: [{ t: "INTC", r: 1, s: 84, cnv: 79, px: 87.26, chg: 0.012, purity: 0.006, gRegime: "short", gFlipDist: -0.1087, netPrem: -1.3e7, fam: { F: -73, P: -78, D: -69, V: 0, O: 53 } },
    { t: "GOOG", r: 2, s: 65, cnv: 79, px: 344.59, chg: -0.004, purity: 0.031, gRegime: "short", gFlipDist: -0.2831, netPrem: 1.1e7, fam: { F: 16, P: 53, D: 35, V: 0, O: -22 } }] };
await fetch(server.baseURL + "/api/flows/ingest?key=board:long", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + TOKEN }, body: JSON.stringify(board) });
const session = await signFlowsSession(FLOWS_TEST_USER, SESSION_SECRET, 3600, "1");
const HOST = "https://flows.test", url = (p) => HOST + p;
const rate = (page, ms = 1500) => page.evaluate((m) => new Promise((done) => { const t = performance.now(); let n = 0; const tick = () => { n++; if (performance.now() - t > m) done(Math.round(n / (performance.now() - t) * 1000)); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); setTimeout(() => done(Math.round(n / m * 1000) + " (silent)"), m + 3000); }), ms).catch((e) => "evaluate " + e.message.slice(0, 80));
const CUTS = {
  "no backdrop-filter": "*, *::before, *::after { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }",
  "no filter": "*, *::before, *::after { filter: none !important; }",
  "no snow or sky": "canvas.fx-snow, canvas.fx-fall, canvas.fx-sky, .fx-sky { display: none !important; }",
  "no ground": "canvas.fx-ground, canvas.fx-eave, canvas.fx-yard { display: none !important; }",
  "no fixed canvases": "body > canvas { display: none !important; }",
  "none of them": "*, *::before, *::after { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; filter: none !important; } body > canvas { display: none !important; }",
};
const SIZES = [["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 }], ["desk", { viewport: { width: 1440, height: 900 } }]];
for (const [size, ctxOpts] of SIZES) {
  const browser = await webkit.launch();
  console.log("== webkit " + browser.version() + " " + size);
  const ctx = await browser.newContext(ctxOpts);
  await ctx.route("**/*", async (route) => {
    const r = route.request(), u = new URL(r.url());
    if (u.origin !== HOST) return route.abort();
    const h = { ...r.headers(), cookie: "flows_session=" + session };
    delete h.host; delete h.origin; delete h.referer; delete h["accept-encoding"];
    try {
      const res = await fetch(server.baseURL + u.pathname + u.search, { method: r.method(), headers: h, body: ["GET", "HEAD"].includes(r.method()) ? undefined : r.postData() || "", redirect: "manual" });
      const headers = {}; for (const [k, v] of res.headers) if (!["content-encoding", "content-length", "transfer-encoding"].includes(k)) headers[k] = v;
      await route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) });
    } catch { await route.abort().catch(() => {}); }
  });
  let page = await ctx.newPage();
  for (const p of ["/flows/", "/flows/long/", "/flows/ticker/?t=INTC", "/flows/market/", "/flows/macro/", "/flows/moves/", "/flows/desk/", "/flows/events/", "/flows/now/", "/flows/network/", "/flows/about/"]) {
    const said = []; let crashed = false;
    page.on("crash", () => { crashed = true; });
    const t = Date.now();
    try { await page.goto(url(p), { waitUntil: "load", timeout: 25000 }); } catch (e) { said.push(e.message.split("\n")[0].slice(0, 90)); }
    const loaded = Date.now() - t;
    await page.waitForTimeout(2500).catch(() => {});
    const base = await rate(page), canv = await page.evaluate(() => [...document.querySelectorAll("canvas")].map((c) => (c.className || c.id || "canvas").toString().split(" ")[0] + ":" + c.width + "x" + c.height).slice(0, 12).join(",")).catch(() => "");
    const cuts = [];
    if (["/flows/", "/flows/market/", "/flows/ticker/?t=INTC"].includes(p) && !crashed) for (const [name, css] of Object.entries(CUTS)) { const s = await page.addStyleTag({ content: css }).catch(() => null); await page.waitForTimeout(300).catch(() => {}); cuts.push(name + " " + await rate(page, 900)); if (s) await s.evaluate((n) => n.remove()).catch(() => {}); }
    console.log("  " + p.padEnd(24) + String(loaded).padStart(6) + " ms   frames a second " + String(base).padEnd(12) + (crashed ? "CRASHED " : "") + said.join(" | ") + (cuts.length ? "\n      " + cuts.join(" · ") : "") + "\n      " + canv);
    if (crashed) { page = await ctx.newPage(); } else page.removeAllListeners("crash");
  }
  await browser.close();
}
await server.stop();
throw new Error("printed");
