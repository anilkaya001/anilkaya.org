import { launch } from "./lib/browser.mjs";
import { buildWorld, serveWorld, clockScript } from "./perf/world.mjs";
import { PROFILES } from "./perf/measure.mjs";
import { PAGES } from "./perf/pages.mjs";
const [id = "ticker", prof = "phone", span = "2600"] = process.argv.slice(2);
const profile = PROFILES[prof], page = PAGES.find((p) => p.id === id);
const world = await buildWorld({}), server = await serveWorld(world), browser = await launch({ args: server.browserArgs });
const context = await browser.newContext({ viewport: profile.viewport, deviceScaleFactor: 1, hasTouch: profile.coarse, isMobile: profile.coarse });
const [name, ...rest] = world.cookies[page.as].split("=");
await context.addCookies([{ name, value: rest.join("="), url: server.origin, httpOnly: true, sameSite: "Lax", secure: true }]);
await context.addInitScript(clockScript(world.clock));
await context.addInitScript(() => { window.__m = []; const t = () => Math.round(performance.now()); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.push(["lcp", Math.round(e.startTime), (e.element ? e.element.tagName + "." + e.element.className : "") + " " + e.size]); }).observe({ type: "largest-contentful-paint", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.push(["long", Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true }); addEventListener("load", () => window.__m.push(["load", t(), 0]));
  const seen = {}; const mark = (k) => { if (!seen[k]) { seen[k] = 1; window.__m.push([k, t(), 0]); } };
  for (const f of ["fillRect", "stroke", "fill"]) { const was = CanvasRenderingContext2D.prototype[f]; CanvasRenderingContext2D.prototype[f] = function (...a) { if (!seen.candles && this.canvas.classList && this.canvas.classList.contains("fb-canvas")) mark("candles"); return was.apply(this, a); }; }
  let last = 0; const look = () => { if (document.querySelector("#ftHeroT") && /[A-Z]/.test(document.querySelector("#ftHeroT").textContent) && document.querySelector("#ftHero:not(.is-loading)")) mark("hero"); if (document.querySelector(".ln-strip")) mark("strip"); if (document.querySelector(".ftg-card")) mark("cards"); if (document.querySelector("#ftGrid > section, #ftGrid > .ui-mod")) mark("modules"); const st = document.getElementById("ftStatus"); if (st && st.textContent === "" && seen.hero) mark("done"); if (performance.now() < 60000) requestAnimationFrame(look); }; requestAnimationFrame(look);
  let cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { cls += e.value; window.__m.push(["shift", Math.round(e.startTime), Math.round(e.value * 10000) / 10000]); } }).observe({ type: "layout-shift", buffered: true }); });
const tab = await context.newPage(), cdp = await context.newCDPSession(tab);
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: profile.latencyMs, downloadThroughput: (profile.downKbps * 1000) / 8, uploadThroughput: (profile.upKbps * 1000) / 8 });
await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 400 }); await cdp.send("Profiler.start");
await tab.goto(server.origin + page.url, { waitUntil: "commit" });
await tab.waitForTimeout(Number(span) * (Number(process.env.SLOW) || 1));
const { profile: P } = await cdp.send("Profiler.stop");
const m = await tab.evaluate(() => window.__m), res = await tab.evaluate(() => performance.getEntriesByType("resource").filter((r) => /bars|odds|card|summary|hist/.test(r.name)).map((r) => [r.name.replace(/^.*\/(assets\/js|assets\/css|api\/flows)\//, "").replace(/\?v=.*/, ""), Math.round(r.startTime), Math.round(r.responseEnd)]));
await browser.close(); await server.close(); world.close();
const nodes = new Map(P.nodes.map((n) => [n.id, { ...n, self: 0, total: 0 }])), dt = P.timeDeltas;
P.samples.forEach((s, i) => { const n = nodes.get(s); if (n) n.self += dt[i] / 1000; });
const parent = new Map(); for (const n of nodes.values()) for (const c of n.children || []) parent.set(c, n.id);
const sum = (id) => { const n = nodes.get(id); n.total = n.self; for (const c of n.children || []) n.total += sum(c); return n.total; }; sum(P.nodes[0].id);
const label = (n) => { const f = n.callFrame, file = f.url.replace(/^.*\//, "").replace(/\?.*$/, ""); return (f.functionName || "(anon)") + " " + file + ":" + (f.lineNumber + 1); };
const incl = new Map(), self = new Map(), files = new Map();
for (const n of nodes.values()) {
  const k = label(n); self.set(k, (self.get(k) || 0) + n.self);
  let p = parent.get(n.id), dup = false; while (p) { const q = nodes.get(p); if (label(q) === k) { dup = true; break; } p = parent.get(p); }
  if (!dup) incl.set(k, (incl.get(k) || 0) + n.total);
  const file = n.callFrame.url.replace(/^.*\//, "").replace(/\?.*$/, "") || n.callFrame.functionName; files.set(file, (files.get(file) || 0) + n.self);
}
const show = (map, n, re) => [...map].filter(([k]) => !re || re.test(k)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => String(Math.round(v)).padStart(7) + " ms  " + k).join("\n");
console.log("MARKS " + JSON.stringify(m.filter((x) => !["long","lcp","shift"].includes(x[0])).map((x) => x.slice(0, 2))) + " lcp " + Math.max(0, ...m.filter((x) => x[0] === "lcp").map((x) => x[1])) + " long " + m.filter((x) => x[0] === "long").reduce((a, x) => a + x[2] - 50, 0) + " shift " + JSON.stringify(m.filter((x) => x[0] === "shift").map((x) => x.slice(1)))); if (process.env.BRIEF) process.exit(0); console.log("reads", JSON.stringify(res));
console.log("== self by file\n" + show(files, 18)); console.log("== inclusive\n" + show(incl, 60, /flows-/)); console.log("== self\n" + show(self, 24));
