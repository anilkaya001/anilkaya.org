import { clockScript } from "./world.mjs";

export const PROFILES = Object.freeze({
  desk: Object.freeze({ label: "desk on cable", latencyMs: 20, downKbps: 60000, upKbps: 15000, cpu: 1, viewport: Object.freeze({ width: 1440, height: 900 }), coarse: false }),
  phone: Object.freeze({ label: "phone on 4G", latencyMs: 60, downKbps: 12000, upKbps: 3000, cpu: 4, viewport: Object.freeze({ width: 390, height: 844 }), coarse: true }),
});

export const SETTLE = Object.freeze({ quietMs: 600, pollMs: 100, capMs: 20000, answeredMs: 1500 });
export const LONG_TASK_MS = 50;

export const kindOf = (pathname, type = "") => {
  if (pathname.startsWith("/api/")) return "api";
  if (/^\/assets\/js\//.test(pathname)) return "js";
  if (/^\/assets\/css\//.test(pathname)) return "css";
  if (/^\/assets\/fonts\//.test(pathname)) return "font";
  if (/^\/assets\/(img|data)\//.test(pathname)) return "asset";
  if (type === "Document") return "html";
  return "other";
};

const OBSERVERS = `(() => {
  const m = (window.__lab = { lcp: 0, cls: 0, long: [], muts: 0, lastMut: 0 });
  const watch = (type, take) => { try { new PerformanceObserver((list) => { for (const e of list.getEntries()) take(e); }).observe({ type, buffered: true }); } catch (e) {} };
  watch("largest-contentful-paint", (e) => { m.lcp = e.startTime; });
  watch("layout-shift", (e) => { if (!e.hadRecentInput) m.cls += e.value; });
  watch("longtask", (e) => { m.long.push([e.startTime, e.duration]); });
  try { new MutationObserver((list) => { m.muts += list.length; m.lastMut = performance.now(); }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true }); } catch (e) {}
})();`;

const REFERENCE = `(() => {
  const t0 = performance.now();
  let x = 0;
  const a = new Float64Array(20000);
  for (let r = 0; r < 12; r++) {
    for (let i = 0; i < a.length; i++) { a[i] = Math.sin(i * 0.37 + r) * Math.cos(i * 0.11); x += a[i]; }
    a.sort();
  }
  return { ms: performance.now() - t0, x };
})()`;

export function tbtOf(long, from, to) {
  let sum = 0;
  for (const [start, duration] of long) {
    if (start + duration <= from || start >= to) continue;
    sum += Math.max(0, duration - LONG_TASK_MS);
  }
  return sum;
}

export function reduceRequests(requests) {
  const out = { requests: 0, cached: 0, bytes: 0, byKind: {}, api: [], wire: [], failed: 0 };
  for (const r of requests) {
    if (r.failed) { out.failed++; continue; }
    if (r.cached) { out.cached++; continue; }
    out.requests++;
    out.bytes += r.bytes;
    const k = (out.byKind[r.kind] ||= { n: 0, bytes: 0 });
    k.n++;
    k.bytes += r.bytes;
    if (r.kind === "api") out.api.push({ path: r.path, start: r.start, end: r.end, bytes: r.bytes, status: r.status });
    out.wire.push({ path: r.path, kind: r.kind, start: r.start, end: r.end, bytes: r.bytes });
  }
  out.api.sort((a, b) => a.start - b.start);
  out.wire.sort((a, b) => a.start - b.start);
  return out;
}

async function throttle(cdp, profile) {
  await cdp.send("Network.enable");
  await cdp.send("Performance.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false, latency: profile.latencyMs,
    downloadThroughput: (profile.downKbps * 1000) / 8, uploadThroughput: (profile.upKbps * 1000) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
}

export const openOf = (requests, now) => {
  let n = 0;
  for (const r of requests.values()) if (r.end === null && !(r.answered && now - r.answered >= SETTLE.answeredMs)) n++;
  return n;
};

async function settle(page, requests) {
  const started = Date.now();
  let quietSince = null;
  let last = -1;
  while (Date.now() - started < SETTLE.capMs) {
    await page.waitForTimeout(SETTLE.pollMs);
    let muts = last;
    try { muts = await page.evaluate(() => window.__lab.muts); } catch {}
    const quiet = openOf(requests, Date.now()) === 0 && muts === last;
    last = muts;
    if (!quiet) { quietSince = null; continue; }
    quietSince ??= Date.now();
    if (Date.now() - quietSince >= SETTLE.quietMs) return true;
  }
  return false;
}

async function visit(context, origin, url, profile, { measure, onMark }) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await throttle(cdp, profile);
  const requests = new Map();
  let navStart = null;
  cdp.on("Network.requestWillBeSent", (e) => {
    if (!e.request.url.startsWith(origin)) return;
    const u = new URL(e.request.url);
    if (navStart === null && e.type === "Document") navStart = e.timestamp;
    requests.set(e.requestId, { path: u.pathname + u.search, kind: kindOf(u.pathname, e.type), start: e.timestamp, end: null, bytes: 0, cached: false, failed: false, status: null, answered: null });
  });
  cdp.on("Network.requestServedFromCache", (e) => { const r = requests.get(e.requestId); if (r) r.cached = true; });
  cdp.on("Network.responseReceived", (e) => {
    const r = requests.get(e.requestId);
    if (!r) return;
    r.status = e.response.status;
    r.answered = Date.now();
    if (e.response.fromDiskCache || e.response.fromPrefetchCache) r.cached = true;
  });
  const done = (e, failed) => {
    const r = requests.get(e.requestId);
    if (!r || r.end !== null) return;
    r.end = e.timestamp;
    r.bytes = failed ? 0 : e.encodedDataLength || 0;
    r.failed = failed && !r.cached;
  };
  cdp.on("Network.loadingFinished", (e) => done(e, false));
  cdp.on("Network.loadingFailed", (e) => done(e, true));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
  const mark = onMark ? onMark() : null;
  const response = await page.goto(origin + url, { waitUntil: "load", timeout: 60000 });
  const settled = await settle(page, requests);
  if (!measure) { await page.close(); return null; }
  const inPage = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const paint = Object.fromEntries(performance.getEntriesByType("paint").map((p) => [p.name, p.startTime]));
    return {
      ttfb: nav ? nav.responseStart : null, dcl: nav ? nav.domContentLoadedEventEnd : null, load: nav ? nav.loadEventEnd : null,
      fcp: paint["first-contentful-paint"] ?? null, lcp: window.__lab.lcp || null, cls: window.__lab.cls, long: window.__lab.long, lastMut: window.__lab.lastMut,
      nodes: document.getElementsByTagName("*").length,
    };
  });
  const metrics = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const rel = (t) => (t === null || navStart === null ? null : (t - navStart) * 1000);
  const rows = [...requests.values()].map((r) => ({ ...r, start: rel(r.start), end: rel(r.end) }));
  const net = reduceRequests(rows);
  const lastEnd = rows.reduce((m, r) => (r.end !== null && !r.cached ? Math.max(m, r.end) : m), 0);
  const apiDone = net.api.reduce((m, r) => Math.max(m, r.end ?? 0), 0) || null;
  const out = {
    status: response ? response.status() : null,
    settled,
    ttfb: inPage.ttfb, fcp: inPage.fcp, lcp: inPage.lcp, dcl: inPage.dcl, load: inPage.load,
    apiDone, domQuiet: inPage.lastMut || null, netDone: lastEnd || null,
    tbt: tbtOf(inPage.long, inPage.fcp ?? 0, (inPage.lastMut || lastEnd || 0) + 1), longTasks: inPage.long.length, cls: inPage.cls,
    scriptMs: (metrics.ScriptDuration || 0) * 1000, layoutMs: ((metrics.LayoutDuration || 0) + (metrics.RecalcStyleDuration || 0)) * 1000, taskMs: (metrics.TaskDuration || 0) * 1000,
    heapMB: (metrics.JSHeapUsedSize || 0) / 1048576, nodes: inPage.nodes,
    requests: net.requests, cached: net.cached, failed: net.failed, bytes: net.bytes, byKind: net.byKind, api: net.api, wire: net.wire,
    errors, server: mark ? mark.read() : null,
  };
  await page.close();
  return out;
}

export async function referenceMs(browser, profile) {
  const context = await browser.newContext({ viewport: profile.viewport });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  await page.goto("about:blank");
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push((await page.evaluate(REFERENCE)).ms);
  await context.close();
  runs.sort((a, b) => a - b);
  return runs[2];
}

export async function measurePage(browser, { origin, url, cookie, profile, mode, clock, onMark = null }) {
  const context = await browser.newContext({ viewport: profile.viewport, deviceScaleFactor: 1, hasTouch: profile.coarse, isMobile: profile.coarse });
  if (cookie) {
    const [name, ...rest] = cookie.split("=");
    await context.addCookies([{ name, value: rest.join("="), url: origin, httpOnly: true, sameSite: "Lax", secure: origin.startsWith("https:") }]);
  }
  await context.addInitScript(clockScript(clock));
  await context.addInitScript(OBSERVERS);
  try {
    if (mode === "warm") await visit(context, origin, url, profile, { measure: false, onMark: null });
    return await visit(context, origin, url, profile, { measure: true, onMark });
  } finally {
    await context.close();
  }
}
