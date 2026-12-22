import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { nightlyEmit, emitRead } from "./lib/nightly-emit.mjs";
import { launch } from "./lib/browser.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://example.test";
const NOW = Date.parse("2026-08-24T22:25:00.000Z");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
const EARLY = "/assets/js/flows-early.js", KERNEL = "/assets/js/flows-ui.js";
const FIRST = PAGES.FIRST_READS;
const P = PAGES.FLOWS_PAGES;
const DIR = nightlyEmit();

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const KINDS = {
  home: { url: "/flows/", html: () => P.overviewPage({ username: "test", net: true }), reads: FIRST.overview },
  long: { url: "/flows/long/", html: () => P.sidePage({ username: "test", side: "long" }), reads: FIRST.long },
  short: { url: "/flows/short/", html: () => P.sidePage({ username: "test", side: "short" }), reads: FIRST.short },
  watch: { url: "/flows/watch/", html: () => P.watchPage({ username: "test" }), reads: FIRST.watch },
  market: { url: "/flows/market/", html: () => P.marketPage({ username: "test", scenes: true }), reads: FIRST.market },
  moves: { url: "/flows/moves/", html: () => P.movesPage({ username: "test" }), reads: FIRST.moves },
  ticker: { url: "/flows/ticker/?t=AAPL", html: () => P.tickerPage({ username: "test" }), reads: FIRST.ticker.map((u) => u.replace("{t}", "AAPL")) },
  draw: { url: "/flows/strategy/?t=AAPL", html: () => P.viewPage({ username: "test" }), reads: FIRST.draw.map((u) => u.replace("{t}", "AAPL")) },
  kept: { url: "/flows/strategy/", html: () => P.viewPage({ username: "test", name: "AAPL" }), reads: ["/api/flows/card?t=AAPL"] },
};
const ONLY = process.env.EARLY_ONLY ? new RegExp(process.env.EARLY_ONLY) : null;
if (ONLY) for (const name of Object.keys(KINDS)) if (!ONLY.test(name)) delete KINDS[name];

const SUMMARY = { status: "ok", scope: "AAPL", summary: null, ideas: [], tier: "family", code: null, why: "x", read: { version: 1, status: "fallback", ticker: "AAPL", generated: false, label: "Deterministic reading", sections: {}, tags: [], refused: [], coverage: { ok: 0, partial: 0, withheld: 0, pending: 0 } } };
function answer(u) {
  const route = u.pathname.slice("/api/flows/".length), q = u.searchParams;
  switch (route) {
    case "board": return emitRead(DIR, "board:" + (q.get("side") || "long"));
    case "card": case "card-x": case "hist": return emitRead(DIR, route + ":" + q.get("t")) || { status: "pending" };
    case "summary": return SUMMARY;
    case "lk": case "now": return { serverNow: NOW, keys: {} };
    default: return emitRead(DIR, route) || { status: "pending" };
  }
}

const browser = await launch();

const QUIET_MS = 1800, SETTLE_CAP_MS = 12000;
async function open({ html, url, hold = {}, hang = [], patch = null, clock = false, settleMs = 0, init = null, origin = ORIGIN }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const log = [], errors = [], failed = [];
  let n = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("requestfailed", (r) => failed.push(new URL(r.url()).pathname + new URL(r.url()).search));
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.route("**/*", async (route) => {
    const req = route.request(), u = new URL(req.url()), full = u.pathname + u.search;
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (hold[u.pathname] === "missing" || !fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (hold[u.pathname]) await new Promise((r) => setTimeout(r, hold[u.pathname]));
      log.push({ at: n++, kind: "served", path: u.pathname });
      if (patch && patch[u.pathname]) {
        let src = fs.readFileSync(f, "utf8");
        for (const [from, to] of patch[u.pathname]) { if (src.split(from).length !== 2) throw new Error("planted build no longer applies: " + from); src = src.replace(from, to); }
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/")) {
      log.push({ at: n++, kind: "asked", path: full, method: req.method() });
      if (hang.includes(full) && req.method() === "GET") return;
      if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "rt_off", message: "off" } }) });
      if (u.pathname.startsWith("/api/flows/")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(answer(u) || { status: "pending" }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  if (init) await page.addInitScript(init);
  if (clock) await page.clock.install({ time: NOW });
  await page.goto(origin + url, { waitUntil: "load" });
  if (!clock && settleMs) await page.waitForTimeout(settleMs);
  if (!clock && !settleMs) {
    for (let quiet = 0, seen = -1, spent = 0; quiet < QUIET_MS && spent < SETTLE_CAP_MS; spent += 150) {
      await page.waitForTimeout(150);
      quiet = log.length === seen ? quiet + 150 : 0;
      seen = log.length;
    }
  }
  const asked = (p) => log.filter((e) => e.kind === "asked" && e.path === p);
  const flows = () => log.filter((e) => e.kind === "asked" && e.path.startsWith("/api/flows/")).map((e) => e.path).sort();
  const left = () => page.evaluate(() => { const el = document.getElementById("fxEarly"); return el && el.reads instanceof Map ? [...el.reads.keys()] : null; });
  return { page, context, log, errors, failed, asked, flows, left };
}

const CONTROL = {};
for (const [name, k] of Object.entries(KINDS)) {
  const html = k.html();
  ok(new RegExp('<script id="fxEarly" src="/assets/js/flows-early\\.js\\?v=\\d+" data-reads="[^"]+"></script>').test(html) && html.split('id="fxEarly"').length === 2, name + ": the page declares its first reads on one script that runs where it stands, never async or deferred");
  ok(html.indexOf('id="fxEarly"') < html.indexOf('rel="stylesheet"') && html.indexOf('id="fxEarly"') < html.indexOf("</head>"), name + ": in the head, ahead of the stylesheets, so it is the first thing asked for");
  const plain = await open({ html, url: k.url, hold: { [EARLY]: "missing" } });
  CONTROL[name] = plain.flows();
  eq(await plain.left(), null, name + ": with no early script the page reads as it always did");
  ok(k.reads.every((u) => plain.asked(u).length === 1), name + ": every declared read is one the page makes by itself: " + k.reads.filter((u) => plain.asked(u).length !== 1).join(" "));
  await plain.context.close();
}

async function judgePages(opts = {}) {
  const out = [];
  const only = opts.only || Object.keys(KINDS);
  for (const name of only) {
    const k = KINDS[name];
    const html = opts.html ? opts.html(k.html()) : k.html();
    const m = await open({ html, url: k.url, hold: { [KERNEL]: 350 }, patch: opts.patch || null });
    const twice = k.reads.filter((u) => m.asked(u).length !== 1);
    if (twice.length) out.push(name + ": a declared read is not asked for exactly once: " + twice.map((u) => u + " x" + m.asked(u).length).join(", "));
    const kernelAt = (m.log.find((e) => e.kind === "served" && e.path === KERNEL) || { at: -1 }).at;
    const late = k.reads.filter((u) => !(m.asked(u)[0] && m.asked(u)[0].at < kernelAt));
    if (late.length) out.push(name + ": a declared read left after the kernel had loaded: " + late.join(", "));
    const left = await m.left();
    if (!left || left.length) out.push(name + ": the page did not take every early read: " + JSON.stringify(left));
    if (JSON.stringify(m.flows()) !== JSON.stringify(CONTROL[name])) {
      const extra = m.flows().filter((u) => !CONTROL[name].includes(u)), gone = CONTROL[name].filter((u) => !m.flows().includes(u));
      out.push(name + ": the page's reads differ from the page without early reads (" + m.flows().length + " against " + CONTROL[name].length + "; extra " + extra.join(" ") + "; missing " + gone.join(" ") + ")");
    }
    if (m.errors.length) out.push(name + ": page error " + m.errors[0]);
    await m.context.close();
  }
  return out;
}

const TAG = /<script id="fxEarly"[^>]*><\/script>\n/;
const moved = (html) => html.replace(TAG, "").replace("</body>", html.match(TAG)[0].replace("<script id=", "<script defer id=") + "</body>");
async function judgeLate(opts = {}) {
  const out = [];
  for (const name of ["long", "ticker"]) {
    const k = KINDS[name];
    const html = moved(k.html());
    if (html.indexOf('id="fxEarly"') < html.indexOf("flows-ui.js")) out.push(name + ": the test did not move the early script behind the kernel");
    const m = await open({ html, url: k.url, patch: opts.patch || null });
    const twice = k.reads.filter((u) => m.asked(u).length !== 1);
    if (twice.length) out.push(name + ": an early script that runs after the kernel asks again for " + twice.join(", "));
    if (JSON.stringify(m.flows()) !== JSON.stringify(CONTROL[name])) out.push(name + ": a late early script changes what the page reads");
    await m.context.close();
  }
  return out;
}

async function judgeNames(opts = {}) {
  const out = [];
  const html = KINDS.ticker.html();
  for (const [query, want] of [["?t=aapl", "AAPL"], ["?t=%20AAPL%20", "AAPL"], ["?t=brk.b", "BRK.B"], ["", null], ["?t=", null], ["?t=%3Cscript%3E", null], ["?t=TOOLONGTICKER", null], ["?t=1ABC", null], ["?t=SYN001", null], ["?t=GONE1", null]]) {
    const m = await open({ html, url: "/flows/ticker/" + query, hold: { [KERNEL]: 350 }, patch: opts.patch || null, settleMs: 1200 });
    const kernelAt = (m.log.find((e) => e.kind === "served" && e.path === KERNEL) || { at: -1 }).at;
    const early = m.log.filter((e) => e.kind === "asked" && e.at < kernelAt && e.path.startsWith("/api/flows/")).map((e) => e.path).sort();
    const expect = want ? FIRST.ticker.map((u) => u.replace("{t}", want)).sort() : [];
    if (JSON.stringify(early) !== JSON.stringify(expect)) out.push("ticker" + (query || " with no name") + ": early reads " + JSON.stringify(early) + ", wanted " + JSON.stringify(expect));
    if (m.log.some((e) => e.kind === "asked" && /%7Bt%7D|\{t\}|[?&]t=(&|$)/.test(e.path))) out.push("ticker" + query + ": a read left with no name in it");
    if (want === null && /SYN001|GONE1/.test(query) && !m.log.some((e) => e.kind === "asked" && e.at > kernelAt && /[?&]t=(SYN001|GONE1)/.test(e.path))) out.push("ticker" + query + ": on a test host the page itself still reads a fixture name, after its kernel");
    await m.context.close();
  }
  return out;
}

const RIG = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>rig</title>
<script id="fxEarly" src="${EARLY}?v=1" data-reads="/api/flows/a /api/flows/b /api/flows/c /api/flows/d /api/flows/a"></script></head>
<body class="flows-body"><main id="flowsMain"></main><script src="${KERNEL}?v=1"></script></body></html>`;

async function judgeRig(opts = {}) {
  const out = [];
  const say = (c, m) => { if (!c) out.push(m); };
  const m = await open({ html: RIG, url: "/flows/rig/", hold: { [KERNEL]: 250 }, hang: ["/api/flows/b", "/api/flows/c", "/api/flows/d"], patch: opts.patch || null, settleMs: 500 });
  say(["a", "b", "c", "d"].every((x) => m.asked("/api/flows/" + x).length === 1), "the rig's four reads leave once each, a repeated address included");
  const grab = (url) => m.page.evaluate(async (u) => { try { const r = await fetch(u); return { status: r.status, body: await r.text() }; } catch (e) { return { status: 0, body: "", error: String((e && e.message) || e) }; } }, url);
  const first = await grab("/api/flows/a");
  say(first.status === 200 && first.body.length > 0 && m.asked("/api/flows/a").length === 1, "the first fetch of a declared address is answered by the early read, with its body unread");
  const second = await grab("/api/flows/a");
  say(second.status === 200 && second.body.length > 0 && m.asked("/api/flows/a").length === 2, "A SECOND FETCH OF THE SAME ADDRESS GOES TO THE NETWORK: an early read is taken once (" + m.asked("/api/flows/a").length + " requests" + (second.error ? ", " + second.error : "") + ")");
  await grab("/api/flows/e");
  say(m.asked("/api/flows/e").length === 1, "an address the page did not declare is fetched as before");
  const post = await m.page.evaluate(() => Promise.race([fetch("/api/flows/b", { method: "POST", body: "{}" }).then((r) => r.status, (e) => e.name), new Promise((r) => setTimeout(() => r("still pending"), 1500))]));
  say(post === 200 && m.log.some((e) => e.path === "/api/flows/b" && e.method === "POST"), "a POST to a declared address is its own request and takes no early read (" + post + ")");
  const aborted = await m.page.evaluate(async () => {
    const c = new AbortController();
    const p = fetch("/api/flows/c", { signal: c.signal });
    c.abort();
    return Promise.race([p.then(() => "resolved", (e) => e.name), new Promise((r) => setTimeout(() => r("still pending"), 1500))]);
  });
  await m.page.waitForTimeout(150);
  say(aborted === "AbortError" && m.failed.includes("/api/flows/c") && m.asked("/api/flows/c").length === 1, "A CALLER'S SIGNAL ABORTS THE EARLY READ IT WAS HANDED (" + aborted + ", cancelled on the wire: " + m.failed.includes("/api/flows/c") + ")");
  const timed = await m.page.evaluate(async () => {
    const t0 = performance.now();
    const name = await Promise.race([fetch("/api/flows/d", { deadlineMs: 300 }).then(() => "resolved", (e) => e.name), new Promise((r) => setTimeout(() => r("still pending"), 2500))]);
    return { name, ms: performance.now() - t0 };
  });
  await m.page.waitForTimeout(150);
  say(timed.name === "AbortError" && timed.ms >= 250 && timed.ms < 2400 && m.failed.includes("/api/flows/d") && m.asked("/api/flows/d").length === 1, "THE DEADLINE BOUNDS AN EARLY READ AS IT BOUNDS A FETCH (" + JSON.stringify(timed) + ", cancelled on the wire: " + m.failed.includes("/api/flows/d") + ")");
  say(JSON.stringify(await m.left()) === JSON.stringify(["/api/flows/b"]), "what was never asked for stays held, and nothing else: " + JSON.stringify(await m.left()));
  say(m.errors.length === 0, "no page error on the rig: " + m.errors[0]);
  await m.context.close();
  return out;
}

const OLD_WIRE = () => {
  const own = performance.getEntriesByType.bind(performance);
  performance.getEntriesByType = (type) => (type === "navigation" ? [{ nextHopProtocol: "http/1.1" }] : own(type));
};
async function judgeOldWire(opts = {}) {
  const out = [];
  for (const [name, how] of [["home", { init: OLD_WIRE }], ["ticker", { init: OLD_WIRE }], ["long", { origin: "http://example.test" }]]) {
    const k = KINDS[name];
    const m = await open({ html: k.html(), url: k.url, hold: { [KERNEL]: 350 }, patch: opts.patch || null, ...how });
    const kernelAt = (m.log.find((e) => e.kind === "served" && e.path === KERNEL) || { at: -1 }).at;
    const early = m.log.filter((e) => e.kind === "asked" && e.at < kernelAt && e.path.startsWith("/api/flows/"));
    if (early.length) out.push(name + (how.origin ? " over plain http" : " with the navigation reporting HTTP/1.1") + ": on a connection that carries six requests at a time, " + early.length + " read(s) left before the page's own scripts");
    if (JSON.stringify(m.flows()) !== JSON.stringify(CONTROL[name])) out.push(name + ": on the old wire the page does not read what it read before");
    await m.context.close();
  }
  return out;
}

async function judgeGiveUp(opts = {}) {
  const out = [];
  const m = await open({ html: RIG, url: "/flows/rig/", hang: ["/api/flows/b", "/api/flows/c", "/api/flows/d"], clock: true, patch: opts.patch || null });
  const before = await m.left();
  if (!before || before.length !== 4) out.push("the rig holds its four reads before anyone asks: " + JSON.stringify(before));
  await m.page.clock.runFor(7900);
  if (((await m.left()) || []).length !== 4) out.push("a read nobody has taken is still held just under eight seconds in");
  await m.page.clock.runFor(200);
  await m.page.waitForTimeout(200);
  const after = await m.left();
  if (!after || after.length) out.push("A READ NOBODY TOOK IS GIVEN UP AFTER EIGHT SECONDS, so it cannot hold a connection the page needs: still held " + JSON.stringify(after));
  const cut = ["/api/flows/b", "/api/flows/c", "/api/flows/d"].filter((u) => !m.failed.includes(u));
  if (cut.length) out.push("and its request is cancelled on the wire: not cancelled " + cut.join(" "));
  await m.context.close();
  return out;
}

async function judgeStall(opts = {}) {
  const out = [];
  const k = KINDS.long;
  const m = await open({ html: k.html(), url: k.url, hang: ["/api/flows/board?side=long"], clock: true, patch: opts.patch || null });
  for (let i = 0; i < 3; i++) await m.page.clock.runFor(10000);
  await m.page.waitForTimeout(200);
  if (!m.failed.includes("/api/flows/board?side=long")) out.push("a board read that never answers is not cancelled at the page's deadline");
  if (m.asked("/api/flows/board?side=long").length !== 1) out.push("the stalled board read was asked " + m.asked("/api/flows/board?side=long").length + " times");
  await m.context.close();
  return out;
}

eq(await judgePages(), [], "every page asks for each declared read once, before its kernel has loaded, takes them all, and reads exactly what it read before");
if (ONLY) { await browser.close(); console.log(`flows-early-render, only ${Object.keys(KINDS).join(", ")}: ${checks} checks passed`); process.exit(0); }
eq(await judgeLate(), [], "an early script that runs after the kernel starts nothing");
eq(await judgeNames(), [], "the ticker's reads carry the page's own name, and none leaves without one");
eq(await judgeRig(), [], "an early read is taken once, obeys the caller's signal and the deadline, and leaves other requests alone");
eq(await judgeStall(), [], "a stalled early read ends at the page's deadline");
eq(await judgeOldWire(), [], "on HTTP/1.1, known from the navigation or from a plain http address, no read leaves early, and the page reads as it did");
eq(await judgeGiveUp(), [], "a read nobody takes is given up after eight seconds");

for (const [key, list] of Object.entries(FIRST)) {
  ok(Object.isFrozen(FIRST) && list.length > 0 && list.every((u) => /^\/api\/flows\/[a-z0-9\-]+(\?[A-Za-z0-9=,:{}_\-]+)?$/.test(u)), key + ": each read is a Flows route with no character an attribute would need escaped: " + list.join(" "));
  ok(new Set(list).size === list.length, key + ": no read is declared twice");
  ok(!list.some((u) => /\/api\/flows\/(chain|strategy|live|tape|dossier|now|ask|ingest)\b/.test(u)), key + ": no read that spends a member's or the feed's allowance is started before the page asks");
}
for (const name of ["eventsPage", "politicalPage", "aboutPage", "loginPage", "statusPage", "deskPage", "strategyPage"]) {
  ok(!/fxEarly|flows-early\.js/.test(P[name]({ username: "test" })), name + ": a page that declares no first read carries no early script");
}
ok(/data-reads="\/api\/flows\/card\?t=AAPL"/.test(P.viewPage({ username: "test", name: "AAPL" })) && /data-reads="\/api\/flows\/card\?t=\{t\}"/.test(P.viewPage({ username: "test", name: "SYA101" })) && /data-reads="\/api\/flows\/card\?t=\{t\}"/.test(P.viewPage({ username: "test", name: '"><b>' })), "draw: the server writes the name it knows into the read, and never a fixture's or one that is no symbol");
{
  const src = fs.readFileSync(path.join(ROOT, EARLY.slice(1)), "utf8");
  ok(/^\(\(\) => \{\n  "use strict";/.test(src) && !/window\.[A-Za-z_$]+\s*=|globalThis\.|localStorage|sessionStorage|innerHTML/.test(src), "the early script is a strict closure that adds no global, stores nothing and writes no markup");
  ok(Buffer.byteLength(src) <= 1300, "and stays under 1,300 bytes (" + Buffer.byteLength(src) + ")");
  ok(!/SY\[A-Z\]|GONE/.test(src), "it carries no copy of the fixture rule: a name with a digit is simply not read early");
}

const UI = KERNEL, EJ = EARLY;
const PLANTS = [
  ["the kernel never looks for an early read", judgePages, { only: ["long"], patch: { [UI]: [["    const early = earlyOf(input, method);\n", "    const early = null;\n"]] } }],
  ["an early read is handed out twice", judgeRig, { patch: { [UI]: [["    if (e) held.delete(input);\n", ""]] } }],
  ["the deadline is armed on a controller the early read does not hear", judgeRig, { patch: { [UI]: [["    const ctl = early ? early.c : new AbortController();", "    const ctl = new AbortController();"]] } }],
  ["a stalled early read outlives the page's deadline", judgeStall, { patch: { [UI]: [["    const ctl = early ? early.c : new AbortController();", "    const ctl = new AbortController();"]] } }],
  ["a caller's signal is not passed to the early read", judgeRig, { patch: { [UI]: [["      else if (o.signal) o.signal.addEventListener(\"abort\", () => early.c.abort(o.signal.reason), { once: true });\n", ""]] } }],
  ["a POST takes the early read", judgeRig, { patch: { [UI]: [["    if (method !== \"GET\" || typeof input !== \"string\") return null;\n", "    if (typeof input !== \"string\") return null;\n"]] } }],
  ["the early script starts after the kernel is up", judgeLate, { patch: { [EJ]: [["  if (!me || window.FlowsUI || location.protocol", "  if (!me || location.protocol"]] } }],
  ["a name is not checked before it is put in a read", judgeNames, { patch: { [EJ]: [["  if (!/^[A-Z][A-Z.\\-]{0,9}$/.test(name || \"\")) name = null;\n", ""]] } }],
  ["a name with a digit, which only a fixture carries, is read early", judgeNames, { patch: { [EJ]: [["/^[A-Z][A-Z.\\-]{0,9}$/", "/^[A-Z][A-Z0-9.\\-]{0,9}$/"]] } }],
  ["reads leave early from a plain http address, which no browser serves over one shared connection", judgeOldWire, { patch: { [EJ]: [["window.FlowsUI || location.protocol !== \"https:\" || typeof fetch", "window.FlowsUI || typeof fetch"]] } }],
  ["reads leave early on HTTP/1.1", judgeOldWire, { patch: { [EJ]: [["  if (nav && /^http\\/1/.test(nav.nextHopProtocol || \"\")) return;\n", ""]] } }],
  ["a read nobody takes is held for ever", judgeGiveUp, { patch: { [EJ]: [["  setTimeout(() => { for (const e of held.values()) e.c.abort(); held.clear(); }, 8000);\n", ""]] } }],
  ["a read nobody takes is given up but left on the wire", judgeGiveUp, { patch: { [EJ]: [["for (const e of held.values()) e.c.abort(); held.clear();", "held.clear();"]] } }],
  ["a read with a name leaves when the page has none", judgeNames, { patch: { [EJ]: [["    if (!raw || (raw.indexOf(\"{t}\") >= 0 && !name)) continue;", "    if (!raw) continue;"]] } }],
  ["the name is not upper-cased as the page upper-cases it", judgeNames, { patch: { [EJ]: [[".trim().toUpperCase(); } catch { name = null; }", ".trim(); } catch { name = null; }"]] } }],
  ["a repeated address is fetched twice", judgeRig, { patch: { [EJ]: [["    if (held.has(url)) continue;\n", ""]] } }],
  ["a page declares a read its controller never makes", judgePages, { only: ["watch"], html: (h) => h.replace('data-reads="', 'data-reads="/api/flows/regime ') }],
  ["a page declares a read under another address than its controller's", judgePages, { only: ["long"], html: (h) => h.replace("/api/flows/board?side=long", "/api/flows/board?side=long&x=1") }],
];
for (const [name, judge, opts] of PLANTS) {
  if (opts.html) ok(opts.html(KINDS[opts.only[0]].html()) !== KINDS[opts.only[0]].html(), `planted wrong build "${name}" changes the page`);
  const failures = await judge(opts);
  ok(failures.length > 0, `planted wrong build "${name}" is caught (${failures[0] || "NOT CAUGHT"})`);
}

await browser.close();
console.log(`flows-early-render: ${checks} checks passed - ${Object.keys(KINDS).length} page kinds ask for their first reads once and before the kernel loads, read exactly what they read without them, and ${PLANTS.length} planted wrong builds`);
