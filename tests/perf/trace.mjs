import { writeFileSync } from "node:fs";
import path from "node:path";
import { launch } from "../lib/browser.mjs";
import { buildWorld, serveWorld, clockScript } from "./world.mjs";
import { PROFILES } from "./measure.mjs";
import { PAGES } from "./pages.mjs";

const args = process.argv.slice(2);
const valueOf = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const wanted = valueOf("--pages", "home").split(",");
const profile = PROFILES[valueOf("--profile", "phone")];
const top = Number(valueOf("--top", "14"));
const out = valueOf("--out", null);
const settleMs = Number(valueOf("--settle", "6000"));
if (!profile) { console.error("trace: no such profile"); process.exit(2); }

export const FORCED = Object.freeze(["Layout", "UpdateLayoutTree", "RecalculateStyles"]);

export function frameOf(event) {
  const data = event.args && (event.args.beginData || event.args.data);
  const stack = data && Array.isArray(data.stackTrace) ? data.stackTrace : null;
  if (!stack || !stack.length) return null;
  const own = stack.find((f) => f.url && /\/assets\/js\//.test(f.url)) || stack[0];
  const file = String(own.url || "").replace(/^.*\/assets\/js\//, "").replace(/\?.*$/, "");
  return { fn: own.functionName || "(anonymous)", file, line: own.lineNumber, column: own.columnNumber };
}

export function reduceInvalidations(events) {
  const why = new Map();
  for (const e of events) {
    if (e.name !== "StyleRecalcInvalidationTracking" && e.name !== "ScheduleStyleInvalidationTracking") continue;
    const d = (e.args && e.args.data) || {};
    const stack = Array.isArray(d.stackTrace) ? d.stackTrace : [];
    const own = stack.find((f) => f.url && /\/assets\/js\//.test(f.url)) || stack[0] || null;
    const site = own ? String(own.url || "").replace(/^.*\/assets\/js\//, "").replace(/\?.*$/, "") + ":" + (own.lineNumber + 1) + " " + (own.functionName || "(anonymous)") : "(no script)";
    const what = [e.name === "StyleRecalcInvalidationTracking" ? "recalc" : "schedule", d.reason || d.invalidationSet || "", d.extraData || "", d.changedClass ? "." + d.changedClass : "", d.changedAttribute ? "[" + d.changedAttribute + "]" : "", d.changedId ? "#" + d.changedId : "", d.changedPseudo ? ":" + d.changedPseudo : ""].filter(Boolean).join(" ");
    const key = what + " | " + (d.nodeName || "?") + " | " + site;
    const row = why.get(key) || { key, n: 0, subtree: 0 };
    row.n++;
    if (d.subtree) row.subtree++;
    why.set(key, row);
  }
  return [...why.values()].sort((x, y) => y.n - x.n);
}

export function reduceTrace(events) {
  const sites = new Map();
  const totals = { forcedMs: 0, forcedN: 0, unforcedMs: 0, unforcedN: 0, scriptMs: 0, byKind: {} };
  for (const e of events) {
    if (e.ph !== "X" || typeof e.dur !== "number") continue;
    if (e.name === "EvaluateScript" || e.name === "FunctionCall" || e.name === "v8.compile") { if (e.name !== "FunctionCall") totals.scriptMs += e.dur / 1000; continue; }
    if (!FORCED.includes(e.name)) continue;
    const frame = frameOf(e);
    const kind = (totals.byKind[e.name] ||= { ms: 0, n: 0, elements: 0 });
    kind.ms += e.dur / 1000;
    kind.n++;
    const count = e.args && (e.args.elementCount ?? (e.args.beginData && e.args.beginData.dirtyObjects));
    if (Number.isFinite(count)) kind.elements += count;
    if (!frame) { totals.unforcedMs += e.dur / 1000; totals.unforcedN++; continue; }
    totals.forcedMs += e.dur / 1000;
    totals.forcedN++;
    const key = frame.file + ":" + (frame.line + 1) + " " + frame.fn;
    const s = sites.get(key) || { key, ms: 0, n: 0, kinds: {}, elements: 0 };
    s.ms += e.dur / 1000;
    s.n++;
    if (Number.isFinite(count)) s.elements += count;
    s.kinds[e.name] = (s.kinds[e.name] || 0) + 1;
    sites.set(key, s);
  }
  return { totals, sites: [...sites.values()].sort((a, b) => b.ms - a.ms) };
}

async function tracePage(browser, server, world, page) {
  const context = await browser.newContext({ viewport: profile.viewport, deviceScaleFactor: 1, hasTouch: profile.coarse, isMobile: profile.coarse });
  const cookie = page.as ? world.cookies[page.as] : null;
  if (cookie) {
    const [name, ...rest] = cookie.split("=");
    await context.addCookies([{ name, value: rest.join("="), url: server.origin, httpOnly: true, sameSite: "Lax", secure: server.origin.startsWith("https:") }]);
  }
  await context.addInitScript(clockScript(world.clock));
  const tab = await context.newPage();
  const cdp = await context.newCDPSession(tab);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: profile.latencyMs, downloadThroughput: (profile.downKbps * 1000) / 8, uploadThroughput: (profile.upKbps * 1000) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  const events = [];
  cdp.on("Tracing.dataCollected", (e) => { for (const v of e.value) events.push(v); });
  const done = new Promise((resolve) => cdp.once("Tracing.tracingComplete", resolve));
  await cdp.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.stack", "disabled-by-default-devtools.timeline.invalidationTracking", "v8.execute"] } });
  await tab.goto(server.origin + page.url, { waitUntil: "load", timeout: 60000 });
  await tab.waitForTimeout(settleMs);
  await cdp.send("Tracing.end");
  await done;
  await context.close();
  return { ...reduceTrace(events), why: reduceInvalidations(events) };
}

const world = await buildWorld({ emitDir: process.env.FLOWS_EMIT_DIR || null });
const server = await serveWorld(world);
const browser = await launch({ args: server.browserArgs });
const result = [];
try {
  for (const page of PAGES.filter((p) => wanted.includes(p.id))) {
    const r = await tracePage(browser, server, world, page);
    result.push({ id: page.id, ...r });
    const t = r.totals;
    console.log(`\n== ${page.id} on ${profile.label}: forced layout and style ${Math.round(t.forcedMs)} ms in ${t.forcedN} passes, unforced ${Math.round(t.unforcedMs)} ms in ${t.unforcedN}`);
    console.log("  by kind: " + Object.entries(t.byKind).map(([k, v]) => `${k} ${Math.round(v.ms)} ms in ${v.n} (${v.elements} elements)`).join("; "));
    for (const s of r.sites.slice(0, top)) console.log(`  ${String(Math.round(s.ms)).padStart(6)} ms ${String(s.n).padStart(5)}x ${String(s.elements).padStart(6)} el  ${s.key}`);
    if (args.includes("--why")) for (const w of r.why.slice(0, top)) console.log(`  ${String(w.n).padStart(6)} invalidations${w.subtree ? " (" + w.subtree + " subtree)" : ""}  ${w.key}`);
  }
} finally {
  await browser.close();
  await server.close();
  world.close();
}
if (out) writeFileSync(path.resolve(out), JSON.stringify(result, null, 1) + "\n");
