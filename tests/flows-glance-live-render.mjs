import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as PAGES from "../shared/flows-pages.js";
import * as RT from "../shared/flows-rt.js";
import { STRIP_FIELDS } from "../shared/flows-live.js";
import { easternInstant } from "../shared/flows-freshness.js";
import { projectUniverse, projectionColumns } from "../shared/flows-cross.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = process.env.LIVE_SHOTS || "";
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
const EMIT = nightlyEmit();
const rd = (f) => JSON.parse(fs.readFileSync(path.join(EMIT, f), "utf8"));
const T = "AAPL";
const card = rd(`-card-${T}.json`);
const cardX = rd(`-card-x-${T}.json`);
const hist = fs.existsSync(path.join(EMIT, `-hist-${T}.json`)) ? rd(`-hist-${T}.json`) : { status: "absent" };
const universe = rd("-universe.json");
const meta = rd("-meta.json");
const S0 = card.panels.pricedMove.spot;
const PREV = card.sessionDate;
const DAY = "2026-08-25";
const T0 = easternInstant(DAY, 10 * 60 + 30);
const iso = (ms) => new Date(ms).toISOString();
const RTH = { phase: "rth", session: DAY, trading: true, lastClosed: PREV, endsAt: iso(easternInstant(DAY, 16 * 60)) };
const CLOSED = { phase: "closed", session: PREV, trading: true, lastClosed: PREV, endsAt: iso(easternInstant(DAY, 9 * 60 + 30)) };
const POST = { phase: "post", session: DAY, trading: true, lastClosed: PREV, endsAt: iso(easternInstant(DAY, 20 * 60)) };
const T_CLOSED = Date.parse("2026-08-25T06:00:00Z");
const MINUS = "\u2212";
const FIELDS = STRIP_FIELDS.map(([n]) => n);
const px2 = (v) => v.toFixed(2);

const SUMMARY = { status: "ok", scope: T, summary: `The greeks imply a ${card.engine.state.state} state for ${T}.`, ideas: [], tier: "priced", code: null, why: null,
  context: { state: { state: card.engine.state.state, word: "Transitional", confidence: card.engine.state.confidence } }, generatedAt: card.generatedAt };

const SRC = {
  glance: fs.readFileSync(path.join(ROOT, "assets/js/flows-ticker-glance.js"), "utf8"),
  ticker: fs.readFileSync(path.join(ROOT, "assets/js/flows-ticker.js"), "utf8"),
  live: fs.readFileSync(path.join(ROOT, "assets/js/flows-ticker-live.js"), "utf8"),
  lux: fs.readFileSync(path.join(ROOT, "assets/js/flows-lux.js"), "utf8"),
};
const SERVED = { "/assets/js/flows-ticker-glance.js": "glance", "/assets/js/flows-ticker.js": "ticker", "/assets/js/flows-ticker-live.js": "live", "/assets/js/flows-lux.js": "lux" };
const HTML = PAGES.tickerPage({ username: "test" });
const DESIGN = PAGES.railNav(PAGES.designShell(PAGES.tickerPage({ username: "test", scenes: true, privateLens: true, research: true, design: true, bars: true }), true), { draw: true }, "ticker");

const pxRow = (t, qt, v) => [t, qt, ...FIELDS.map((f) => (f in v ? v[f] : null))];

function makeRail(page) {
  const R = { page, ep: 9100, now: T0, lag: 800, sq: { px: 0, fl: 0, gx: 0, tr: 0, nf: 0, gs: 0 }, conns: [], px: S0 * 1.004, phase: RTH, tape: 8, tapeCalls: 0, quoteAge: 3000, errors: [], requests: [] };
  R.fresh = (k, lagMs) => RT.streamEntry({ k, readAt: R.now, vendorAt: R.now - lagMs, session: DAY, now: R.now, updatedAt: R.now });
  R.snapshot = (k, rows) => RT.frame(k, { ep: R.ep, sq: R.sq[k], at: R.now, snap: true, fresh: R.fresh(k, 800),
    meta: k === "px" ? { status: "ok", reason: null, rowDate: DAY, asked: rows.length, returned: rows.length, ahead: { n: 0, maxS: 0 }, off: 0, cols: RT.RT_ROW_FIELDS.px, missing: [], prevFill: null } : k === "gx" ? { cols: RT.RT_ROW_FIELDS.gx } : k === "tr" ? { cols: RT.RT_ROW_FIELDS.tr } : k === "nf" ? { cols: RT.RT_ROW_FIELDS.nf } : k === "gs" ? { cols: RT.RT_ROW_FIELDS.gs } : {}, rows });
  R.hello = (snaps) => RT.ctlFrame("hello", { ep: R.ep, at: R.now,
    meta: { transport: "ws", upstream: "rest", mode: "on", audience: "members", topics: ["px", "fl", "gx", "tr", "nf", "gs"], hbS: 5, cold: false, phase: "rth", session: DAY, f: T },
    rows: ["px", "fl", "gx", "tr", "nf", "gs"].map((k) => R.snapshot(k, snaps[k] || [])) });
  R.greet = (snaps) => { R.send(R.hello(snaps)); R.alive = true; R.keep = true; };
  R.delta = (k, rows, extra = {}, lagMs = 800) => RT.frame(k, { ep: R.ep, sq: ++R.sq[k], at: R.now, fresh: R.fresh(k, lagMs),
    meta: k === "px" ? { status: "ok", reason: null, rowDate: DAY, asked: rows.length, returned: rows.length, ahead: { n: 0, maxS: 0 }, off: 0 } : extra, rows });
  R.send = (f) => {
    const bad = RT.checkFrame(f);
    if (bad.length) throw new Error("the test rail built a frame the contract refuses: " + bad.join(","));
    R.conns[R.conns.length - 1].send(JSON.stringify(f));
  };
  R.quoteRow = (price, lagMs = 800) => pxRow(T, R.now - lagMs, { px: price, prev: S0, chg: price / S0 - 1, net: 1e6, lean: 0.2, iv30: 0.3, qa: 1 });
  R.tick = (price, lagMs = 800) => { R.px = price; R.lag = lagMs; R.send(R.delta("px", [R.quoteRow(price, lagMs)], {}, lagMs)); };
  R.tapeBody = () => {
    const t0 = easternInstant(DAY, 9 * 60 + 30), n = R.tape;
    const t = [], net = [], nd = [];
    for (let i = 0; i < n; i++) { t.push(iso(t0 + i * 300000)); net.push(Math.round(1e6 * Math.sin(i / 3) + i * 3e5)); nd.push(Math.round(4e4 * Math.cos(i / 4))); }
    return { ticker: T, session: DAY, prem: { status: "ok", t, net, nd, ncp: net.map((v) => v * 0.6), npp: net.map((v) => v * -0.4), readAt: iso(R.now) }, units: {} };
  };
  R.adv = async (ms, step = 5000) => {
    let left = ms;
    while (left > 0) {
      const d = Math.min(step, left);
      R.now += d;
      await page.clock.runFor(d);
      R.now = await page.evaluate(() => Date.now());
      if (R.alive && R.conns.length) R.send(RT.ctlFrame("hb", { ep: R.ep, at: R.now, meta: { upstream: "rest", topics: {} } }));
      if (R.alive && R.keep && R.conns.length) R.send(R.delta("px", [], {}, R.lag));
      await page.waitForTimeout(40);
      left -= d;
    }
    await page.waitForTimeout(60);
    R.now = await page.evaluate(() => Date.now());
  };
  R.until = async (fn, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (fn()) return true; await page.waitForTimeout(20); }
    return fn();
  };
  return R;
}

async function open(browser, vp, o = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: !!o.touch, isMobile: !!o.touch, reducedMotion: o.reduced ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const R = makeRail(page);
  R.phase = o.closed ? CLOSED : RTH;
  if (o.closed) R.now = T_CLOSED;
  page.on("pageerror", (e) => R.errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|WebSocket/.test(m.text())) R.errors.push(m.text()); });
  page.on("request", (q) => { const u = new URL(q.url()); R.requests.push(u.pathname); });
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    const which = SERVED[u.pathname];
    if (which) return route.fulfill({ contentType: "text/javascript", body: o[which] ? o[which](SRC[which]) : SRC[which] });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/now") {
      const quote = { status: "ok", ticker: T, price: R.px, prevClose: S0, open: S0, high: R.px + 0.5, low: S0 - 0.5, readAt: iso(R.now - R.quoteAge), tapeTime: iso(R.now - R.quoteAge - 800) };
      return route.fulfill({ contentType: "application/json", headers: { "X-Server-Now": String(R.now) }, body: JSON.stringify({ serverNow: R.now, expected: PREV, phase: R.phase,
        keys: { ["card:" + T]: { status: "ok", updatedAt: Date.parse((R.card || card).generatedAt), fresh: { readAt: card.generatedAt, class: "nightly" } } }, quote }) });
    }
    if (u.pathname.startsWith("/api/flows/")) {
      const key = u.pathname.slice("/api/flows/".length);
      let body = { status: "pending" };
      if (key === "card") body = R.card || card;
      else if (key === "card-x") body = cardX;
      else if (key === "hist") body = hist;
      else if (key === "summary") body = SUMMARY;
      else if (key === "meta") body = meta;
      else if (key === "tape") { R.tapeCalls++; body = o.closed ? { status: "pending" } : R.tapeBody(); }
      else if (key === "universe") body = u.searchParams.has("cols") ? projectUniverse(universe, projectionColumns(u.searchParams.get("cols"))) : universe;
      return route.fulfill({ contentType: "application/json", headers: { "X-Server-Now": String(R.now) }, body: JSON.stringify(body) });
    }
    if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "rt_off" } }) });
    if (u.pathname.startsWith("/flows/ticker")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: o.design ? DESIGN : HTML });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => {
    R.conns.push({ send: (m) => ws.send(m), url: ws.url() });
    if (o.closed || o.railOff) ws.close({ code: 4011, reason: "off" });
  });
  await page.clock.install({ time: new Date(R.now) });
  await page.goto("https://example.test/flows/ticker/?t=" + T);
  await page.waitForFunction(() => { const s = document.getElementById("ftStatus"); return s && s.textContent !== "Loading the name\u2026"; }, null, { timeout: 25000 });
  await page.waitForTimeout(200);
  return { ctx, page, R };
}

const PROBE = `(() => {
  window.__mut = { removed: 0, added: 0, attrs: 0, text: 0 };
  const host = document.getElementById("ftGlanceChart");
  const count = (ms) => { for (const m of ms) { if (m.type === "attributes") { window.__mut.attrs++; continue; } if (m.type === "characterData") { window.__mut.text++; continue; } for (const n of m.removedNodes) if (n.nodeType === 1) window.__mut.removed++; for (const n of m.addedNodes) if (n.nodeType === 1) window.__mut.added++; } };
  new MutationObserver(count).observe(host, { childList: true, subtree: true, attributes: true, characterData: true });
  window.__cardMut = { removed: 0, all: 0 };
  new MutationObserver((ms) => { for (const m of ms) { window.__cardMut.all++; for (const n of m.removedNodes) if (n.nodeType === 1) window.__cardMut.removed++; } }).observe(document.getElementById("ftGlanceCards"), { childList: true, subtree: true, attributes: true, characterData: true });
  window.__ls = 0;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__ls += e.value; }).observe({ type: "layout-shift", buffered: false }); } catch (e) { window.__ls = -1; }
  window.__ref = { svg: document.querySelector("#ftGlanceChart svg"), px: document.querySelector("#ftGlanceChart svg .ftg-px"), live: document.querySelector("#ftGlanceChart [data-live] .ftg-live-p"),
    cards: [...document.querySelectorAll(".ftg-card")], flowSvg: document.querySelector('.ftg-card[data-card="flow"] .ftg-cb svg'), flowLine: document.querySelector('.ftg-card[data-card="flow"] .ftg-fl.ftg-up') };
})()`;

const SNAP = `(() => {
  const q = (s) => document.querySelector(s);
  const dot = q("#ftGlanceChart .ftg-live-d");
  const svg = q("#ftGlanceChart svg");
  const lab = q("#ftGlanceChart .ftg-lv-spot.ftg-lt");
  const R = window.__ref || {};
  const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
  const shown = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
  const desc = svg && svg.getAttribute("aria-describedby") ? (document.getElementById(svg.getAttribute("aria-describedby")) || {}).textContent || "" : "";
  return {
    cx: dot ? +dot.getAttribute("cx") : null, cy: dot ? +dot.getAttribute("cy") : null,
    label: lab ? lab.textContent : null, today: (q("#ftGlanceChart .ftg-today-tx") || {}).textContent || null,
    todayX: q("#ftGlanceChart line.ftg-today") ? +q("#ftGlanceChart line.ftg-today").getAttribute("x1") : null,
    gx: shown(q("#ftGlanceChart .ftg-gx")) ? q("#ftGlanceChart .ftg-gx").textContent : null, gxSide: q("#ftGlanceChart .ftg-gx") ? q("#ftGlanceChart .ftg-gx").getAttribute("data-side") : null,
    gxTitle: q("#ftGlanceChart .ftg-gx") ? q("#ftGlanceChart .ftg-gx").getAttribute("title") : null,
    stamp: shown(q("#ftGlanceChart .ftg-live")) ? q("#ftGlanceChart .ftg-live").textContent : null,
    path: (q("#ftGlanceChart .ftg-live-p") || { getAttribute: () => null }).getAttribute("d"),
    anchor: !!q("#ftGlanceChart circle.ftg-dot.is-anchor"),
    desc,
    hero: q("#ftPxV") ? q("#ftPxV").dataset.value : null,
    pill: (() => { const b = document.getElementById("fxFresh"); return b ? { state: b.dataset.state, label: b.textContent.replace(/\\s+/g, " ").trim(), w: Math.round(b.getBoundingClientRect().width) } : null; })(),
    flowFig: (q('.ftg-card[data-card="flow"] .ftg-f') || {}).textContent || null,
    flowFoot: (q('.ftg-card[data-card="flow"] .ftg-foot') || {}).textContent || null,
    flowTitle: (q('.ftg-card[data-card="flow"] .ftg-foot') || { getAttribute: () => null }).getAttribute("title"),
    flowHidden: (q('.ftg-card[data-card="flow"] .visually-hidden') || {}).textContent || null,
    flowFig: (q('.ftg-card[data-card="flow"] .ftg-f') || {}).textContent || null,
    flowUnit: (q('.ftg-card[data-card="flow"] .ftg-u') || {}).textContent || null,
    flowPts: (q('.ftg-card[data-card="flow"] .ftg-fl.ftg-up') || { getAttribute: () => null }).getAttribute("points"),
    sameSvg: svg === R.svg, samePx: q("#ftGlanceChart svg .ftg-px") === R.px, sameLive: !!R.live && q("#ftGlanceChart [data-live] .ftg-live-p") === R.live,
    sameCards: R.cards ? [...document.querySelectorAll(".ftg-card")].length === R.cards.length && [...document.querySelectorAll(".ftg-card")].every((c, i) => c === R.cards[i]) : null,
    sameFlowSvg: R.flowSvg ? q('.ftg-card[data-card="flow"] .ftg-cb svg') === R.flowSvg : null,
    sameFlowLine: R.flowLine ? q('.ftg-card[data-card="flow"] .ftg-fl.ftg-up') === R.flowLine : null,
    mut: window.__mut ? { ...window.__mut } : null, cardMut: window.__cardMut ? window.__cardMut.removed : null, cardAll: window.__cardMut ? window.__cardMut.all : null, ls: window.__ls,
    boxes: { host: box(q("#ftGlanceChart")), svg: box(svg), cards: box(q("#ftGlanceCards")), rail: box(q("#ftReadRail")) },
    svgWH: svg ? [+svg.getAttribute("width"), +svg.getAttribute("height")] : null,
    hasLive: !!q("#ftGlanceChart [data-live]"),
    anims: document.getAnimations().length,
    sw: document.documentElement.scrollWidth, iw: innerWidth,
  };
})()`;

const snap = (page) => page.evaluate(SNAP);
const expectY = (page, price, wh) => page.evaluate(({ card, cardX, price, wh }) => {
  const G = window.FlowsUI.tickerGlance;
  const m = G.model(card, "1M", { cardX, last: price });
  return G.model.layout(m, wh[0], wh[1]).y(price);
}, { card, cardX, price, wh });
const resetMut = (page) => page.evaluate(() => { window.__mut = { removed: 0, added: 0, attrs: 0, text: 0 }; window.__cardMut = { removed: 0, all: 0 }; });

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: page.viewportSize().width < 600 });
}

const SLOT = `(() => {
  const G = window.FlowsUI.tickerGlance, L = window.FlowsUI.tickerLive;
  const day = "2026-08-25";
  const O = window.FlowsUI.F.open(day);
  const at = (min) => Date.UTC(2026, 7, 25, 0, 0, 0) - 3 * 3600000 + (O + min) * 60000;
  const card = window.__card, S = card.panels.pricedMove.spot;
  const m = G.model(card, "1M", { last: S * 1.01 });
  const Ly = G.model.layout(m, 700, 340);
  const samples = [[at(0), 101], [at(1), 102], [at(389), 103], [at(390), 104]].map(([t, p]) => [t, S * p / 100]);
  const geo = L.model.geom(Ly, { px: S * 1.04, at: at(390), session: day }, samples, S);
  const mid = L.model.geom(Ly, { px: S * 1.01, at: at(195), session: day }, [], S);
  return { x0: Ly.XT, x1: Ly.xf(1), d: geo.d, x: geo.x, midX: mid.x, y0: geo.y0, yS: Ly.y(S) };
})()`;

async function live(browser, o = {}) {
  const { ctx, page, R } = await open(browser, { width: 1440, height: 820 }, o);
  const r = {};
  await page.evaluate((c) => { window.__card = c; }, card);
  const pre = await snap(page);
  r.closedFirst = !pre.hasLive && !pre.stamp && !pre.anchor;
  await R.until(() => R.conns.length >= 1, 20000);
  const u = R.conns.length ? new URL(R.conns[0].url) : null;
  r.topics = !!u && u.searchParams.get("k") === "px,fl,gx,tr,nf,gs" && u.searchParams.get("f") === T;
  if (!R.conns.length) throw new Error("the ticker opened no rail socket");
  const gxRow = (v, lag = 1) => [T, R.now - 1000, S0, v, 3e6, 1e6, 1, lag];
  const reqAt = R.requests.length;
  R.greet({ px: [R.quoteRow(S0 * 1.004)], gx: [gxRow(36.2e6)] });
  await R.adv(100, 100);
  await R.adv(5000);
  await page.waitForFunction(() => document.querySelector("#ftGlanceChart [data-live]") !== null, null, { timeout: 8000 }).catch(() => {});
  await page.evaluate(PROBE);
  const s0 = await snap(page);
  if (process.env.LIVE_DEBUG) console.log("s0", JSON.stringify({ ...s0, desc: s0.desc.slice(0, 200) }));
  r.liveLayer = s0.hasLive;
  r.todayFixed = pre.todayX !== null && s0.todayX === pre.todayX;
  r.labelLast = !!s0.label && /^Last \d/.test(s0.label);
  r.stampShown = !!s0.stamp && /^Last \d+\.\d\d \u00b7 \d\d:\d\d TRT$/.test(s0.stamp);
  r.todayDate = s0.today === "Aug 25";
  r.anchor = s0.anchor;
  r.gxLine = s0.gx === "Dealer \u03b3 now +$36.2M per 1%" && s0.gxSide === "long" && /dealers long calls, short puts/.test(s0.gxTitle || "");
  r.describedLive = /Live: the last price is \d/.test(s0.desc) && /Live dealer gamma is \+\$36\.2M per 1%, the open-interest book on the feed's convention \(dealers long calls, short puts\)/.test(s0.desc);
  const slot = await page.evaluate(SLOT);
  r.slotGeom = Math.abs(slot.x - slot.x1) < 0.06 && slot.d.split("M").filter(Boolean).length === 2 && Math.abs(+slot.d.slice(1).split(/[,L]/)[0] - slot.x0) < 0.06 && Math.abs(slot.midX - (slot.x0 + slot.x1) / 2) < 0.06 && Math.abs(slot.y0 - slot.yS) < 0.06;
  await shot(page, "live-0");

  const ys = [];
  const prices = [1.006, 1.008, 1.0105, 1.0075, 1.011, 1.0135].map((k) => S0 * k);
  r.dotY = true; r.heroFollows = true; r.labelFollows = true;
  for (const p of prices) {
    await R.adv(5000);
    R.tick(p);
    await R.adv(200, 100);
    await R.adv(0);
    const s = await snap(page);
    const want = await expectY(page, p, s.svgWH);
    ys.push(s.cy);
    if (s.cy === null || Math.abs(s.cy - want) > 0.6) r.dotY = false;
    if (s.hero !== px2(p)) r.heroFollows = false;
    if (s.label !== "Last " + px2(p)) r.labelFollows = false;
  }
  r.dotMoved = new Set(ys).size >= 4;
  r.dotDirection = ys[1] < ys[0] && ys[3] > ys[2];
  await page.waitForFunction(() => { const b = document.getElementById("fxFresh"); return b && b.dataset.state === "live" && /behind the feed/.test(b.textContent); }, null, { timeout: 4000, polling: 100 }).catch(() => {});
  const s1 = await snap(page);
  r.pillText = JSON.stringify(s1.pill);
  const segs = (p) => ((p || "").match(/[ML]/g) || []).length;
  r.pathGrows = segs(s1.path) > segs(s0.path);
  r.slot = s1.cx !== null && s0.cx !== null && s1.cx >= s0.cx - 0.01 && s1.cx > s1.todayX && s1.todayX === pre.todayX;
  r.sameSvg = s1.sameSvg && s1.samePx && s1.sameLive;
  r.noRemoval = s1.mut.removed === 0;
  r.noShift = s1.ls >= 0 && s1.ls < 0.001 && JSON.stringify(s1.boxes) === JSON.stringify(s0.boxes);
  r.cardsKept = s1.sameCards === true && s1.cardMut === 0;
  r.stampFollows = !!s1.stamp && s1.stamp.startsWith("Last " + px2(prices[prices.length - 1]));
  r.pill = !!s1.pill && s1.pill.state === "live" && /Live\s*\u00b7\s*0\.8 s behind the feed/.test(s1.pill.label) && !/null|NaN/.test(s1.pill.label);
  r.pillHeld = !!s1.pill && s1.pill.state === "live" && s1.pill.w <= 108;
  await shot(page, "live-1");

  await resetMut(page);
  await R.adv(6000, 2000);
  const rest = await snap(page);
  r.census = rest.mut.removed + rest.mut.added + rest.mut.attrs + rest.mut.text === 0 && rest.cardAll === 0 && rest.hasLive;

  R.send(R.delta("gx", [gxRow(41.7e6, 2)]));
  await R.adv(200, 100);
  const sg = await snap(page);
  r.gxPatched = sg.gx === "Dealer \u03b3 now +$41.7M per 1%" && sg.sameSvg && sg.mut.removed === 0 && /read 2 s after the feed stamped it/.test(sg.gxTitle || "");
  R.send(R.delta("gx", [gxRow(-8.4e6, 2)]));
  await R.adv(200, 100);
  const sg2 = await snap(page);
  r.gxShort = sg2.gx === "Dealer \u03b3 now " + MINUS + "$8.40M per 1%" && sg2.gxSide === "short";

  const rowsFl = [{ id: "a1", ts: R.now, t: T, prem: 2.5e6 }, { id: "a2", ts: R.now, t: T, prem: 1.5e6 }, { id: "a3", ts: R.now, t: "MSFT", prem: 9e6 }];
  R.send(R.delta("fl", rowsFl, { cursor: "c1", dropped: 0, truncated: false }));
  await R.adv(200, 100);
  const sf = await snap(page);
  if (process.env.LIVE_DEBUG) console.log("sf", sf.flowFoot);
  r.flagged = /flagged 2 \$4\.00M$/.test(sf.flowFoot || "") && sf.sameFlowSvg === true && sf.sameCards === true && sf.cardMut === 0;

  const flowBefore = sf.flowPts, calls = R.tapeCalls;
  R.tape = 14;
  for (let i = 0; i < 12 && R.tapeCalls === calls; i++) { await R.adv(10000, 10000); R.tick(prices[prices.length - 1]); }
  await page.waitForFunction((before) => { const n = document.querySelector('.ftg-card[data-card="flow"] .ftg-fl.ftg-up'); return n && n.getAttribute("points") !== before; }, flowBefore, { timeout: 4000, polling: 100 }).catch(() => {});
  await R.adv(500, 100);
  const st = await snap(page);
  if (process.env.LIVE_DEBUG) console.log("st", JSON.stringify({ flowPts: st.flowPts, flowBefore, sameFlowSvg: st.sameFlowSvg, sameFlowLine: st.sameFlowLine, sameCards: st.sameCards, cardMut: st.cardMut, sameSvg: st.sameSvg, samePx: st.samePx, mut: st.mut }));
  r.tapeFetched = R.tapeCalls > calls;
  r.tapeFlowOnly = st.flowPts !== flowBefore && st.sameFlowSvg === true && st.sameFlowLine === true && st.sameCards === true && st.cardMut === 0 && st.sameSvg && st.samePx && st.mut.removed === 0;
  r.tapeKeepsFlagged = /flagged 2 \$4\.00M$/.test(st.flowFoot || "");
  await shot(page, "live-2");

  const trOf = (t, v) => RT.RT_ROW_FIELDS.tr.map((k) => (k === "t" ? t : k in v ? v[k] : 0));
  const bucket = Math.floor((R.now - 120000) / 300000) * 300000;
  const trMine = trOf(T, { at: R.now, since: R.now - 120000, cov: 120000, gaps: 0, session: DAY, n: 3, used: 3, prem: 30000000, ask: 20000000, bid: 10000000, bull: 25000000, bear: 5000000, dlt: 1200000, dltN: 3, lastAt: R.now - 1000, lagS: 1, spark: [[bucket, 25000000, 5000000]] });
  const trOther = trOf("SYX909", { at: R.now, since: R.now - 120000, cov: 120000, session: DAY, n: 9, used: 9, prem: 90000000, ask: 90000000, bull: 1000, bear: 89999000, lastAt: R.now - 1000, lagS: 1, spark: [] });
  R.send(R.delta("tr", [trMine, trOther], { read: 12, unshaped: 0, duplicate: 0, refused: 0, via: "socket", cols: RT.RT_ROW_FIELDS.tr }));
  await R.adv(200, 100);
  const sp = await snap(page);
  const want = await page.evaluate(() => window.FlowsUI.F.money(200000, true));
  if (process.env.LIVE_DEBUG) console.log("sp", JSON.stringify({ foot: sp.flowFoot, title: sp.flowTitle, want }));
  r.prints = (sp.flowFoot || "").endsWith("prints " + want) && /flagged 2 \$4\.00M/.test(sp.flowFoot || "") && sp.sameFlowSvg === true && sp.sameCards === true && sp.cardMut === 0;
  r.printsSaid = new RegExp("Every option print the feed sent for " + T + " since \\d{2}:\\d{2} TRT: ").test(sp.flowTitle || "") && /calls bought and puts sold \$250K, calls sold and puts bought \$50\.0K/.test(sp.flowTitle || "") && (sp.flowHidden || "").includes("Every option print the feed sent for " + T);

  const nfOf = (t, v) => [t, v.at, v.ncp, v.npp, v.ncp - v.npp, v.ncv, v.npv];
  R.send(R.delta("nf", [nfOf(T, { at: R.now - 500, ncp: 1250000000, npp: 300000000, ncv: 120, npv: -40 }), nfOf("SYX909", { at: R.now - 500, ncp: 1, npp: 99999999, ncv: 1, npv: 1 })], { read: 2, unshaped: 0, refused: 0, via: "socket", cols: RT.RT_ROW_FIELDS.nf }));
  await R.adv(200, 100);
  const sn = await snap(page);
  const nfWant = await page.evaluate(() => [window.FlowsUI.F.money(9500000, true), window.FlowsUI.F.money(12500000, true), window.FlowsUI.F.money(3000000, true)]);
  if (process.env.LIVE_DEBUG) console.log("sn", JSON.stringify({ fig: sn.flowFig, unit: sn.flowUnit, title: sn.flowTitle, nfWant }));
  r.netFlow = sn.flowFig === nfWant[0] && sn.flowUnit === "net premium, live" && sn.sameFlowSvg === true && sn.sameCards === true && sn.cardMut === 0 && (sn.flowFoot || "").endsWith("prints " + want);
  r.netFlowSaid = new RegExp("Net premium for " + T + " is the feed's own running total of the session, " + nfWant[0].replace(/[$.+]/g, "\\$&") + " at \\d{2}:\\d{2} TRT: ").test(sn.flowTitle || "") && (sn.flowTitle || "").includes(nfWant[1] + " on calls less " + nfWant[2] + " on puts, each the premium bought less the premium sold") && (sn.flowHidden || "").includes("net premium, live");

  const xm = await page.evaluate(({ card, cardX }) => {
    const m = window.FlowsUI.tickerGlance.model(card, "1M", { cardX });
    const row = m.xp.rows.find((x) => x.expiry === m.sel);
    return { sel: m.sel, basis: m.xp.basis, strikes: m.xp.strikes, gamma: row ? row.gamma : null };
  }, { card, cardX });
  r.gsBasis = xm.basis === "book" && Array.isArray(xm.gamma) && xm.gamma.filter((g) => g !== null).length >= 3;
  const shape = (i) => 1 + 0.4 * ((i % 3) - 1);
  const gsRows = (scale) => xm.strikes.map((K, i) => (K === null || !xm.gamma || xm.gamma[i] === null ? null : [T, xm.sel, K, R.now - 400, Math.round(xm.gamma[i] * scale * shape(i) * 100), 0])).filter(Boolean);
  const bars = async () => page.evaluate(() => [...document.querySelectorAll("#ftGlanceChart svg rect[data-k]")].filter((e) => e.classList.contains("ftg-gl") || e.classList.contains("ftg-gs")).map((e) => [Number(e.getAttribute("data-k")), Number(e.getAttribute("width"))]));
  const fits = (got, want) => {
    const mx = Math.max(...got.map(([K]) => Math.abs(want.get(K) || 0)));
    const wmx = Math.max(...got.map(([, w]) => w));
    return got.length >= 3 && got.every(([K, w]) => { const v = want.get(K); if (v === undefined) return false; const e = Math.abs(v) / mx * wmx; return e < 2 || Math.abs(w - e) <= 0.02 * wmx; });
  };
  const liveVals = new Map(gsRows(1.25).map((x) => [x[2], x[4] / 100]));
  const nightVals = new Map(xm.strikes.map((K, i) => [K, xm.gamma ? xm.gamma[i] : null]).filter(([K, g]) => K !== null && g !== null));
  R.send(R.delta("gs", gsRows(1.25).concat([["SYX909", xm.sel, xm.strikes.find((k) => k !== null), R.now - 400, 1, 1]]), { read: 1, unshaped: 0, refused: 0, expired: 0, via: "socket", cols: RT.RT_ROW_FIELDS.gs }));
  await R.adv(300, 100);
  const g1 = await bars();
  const head1 = await page.evaluate(() => { const h = document.querySelector("#ftGlanceChart .ftg-rh[data-live]"); return h ? h.getAttribute("data-live") : null; });
  const desc1 = await page.evaluate(() => (document.querySelector("#ftGlanceChart svg") && document.getElementById(document.querySelector("#ftGlanceChart svg").getAttribute("aria-describedby")) || {}).textContent || "");
  if (process.env.LIVE_DEBUG) console.log("gs1", JSON.stringify({ bars: g1.slice(0, 6), head1, sel: xm.sel, basis: xm.basis }));
  r.gsLive = r.gsBasis && fits(g1, liveVals) && !fits(g1, nightVals) && head1 === "1";
  r.gsSaid = /the feed's live book at \d{2}:\d{2}(:\d{2})? TRT, \d+ of the card's \d+ strikes/.test(desc1);
  await R.adv(5200, 400);
  R.send(R.delta("gs", gsRows(5), { read: 1, unshaped: 0, refused: 0, expired: 0, via: "socket", cols: RT.RT_ROW_FIELDS.gs }));
  await R.adv(600, 100);
  const g2 = await bars();
  const desc2 = await page.evaluate(() => (document.querySelector("#ftGlanceChart svg") && document.getElementById(document.querySelector("#ftGlanceChart svg").getAttribute("aria-describedby")) || {}).textContent || "");
  r.gsScale = fits(g2, nightVals) && /live gamma is not drawn because its scale is [\d.]+ times the nightly book's/.test(desc2);
  r.gsCover = await page.evaluate(({ card, cardX, sel }) => {
    const G = window.FlowsUI.tickerGlance.model;
    const xp = G.expiries(card, G.quant());
    const row = xp.rows.find((x) => x.expiry === sel);
    if (!row || !row.gamma) return false;
    const K = xp.strikes.find((k, i) => k !== null && row.gamma[i] !== null);
    const one = { expiries: new Map([[sel, new Map([[K, { oi: 1, day: 0, at: 1 }]])]]) };
    const thin = G.liveColumn(row, xp.strikes, "book", one);
    const none = G.liveColumn(row, xp.strikes, "book", { expiries: new Map() });
    const traded = G.liveColumn(row, xp.strikes, "traded", one);
    return !!thin && !thin.gamma && /covers 1 of the card's \d+ strikes/.test(thin.why) && !!none && /no live row/.test(none.why) && traded === null;
  }, { card, cardX, sel: xm.sel });

  const dom = await page.evaluate(({ card, cardX }) => { const m = window.FlowsUI.tickerGlance.model(card, "1M", { cardX }); return [m.y0, m.y1]; }, { card, cardX });
  const out = dom[1] + (dom[1] - dom[0]) * 0.12;
  R.tick(out);
  await R.adv(200, 100);
  await R.adv(5000);
  R.tick(out);
  await R.adv(200, 100);
  const sx = await snap(page);
  r.domainRepaint = !sx.sameSvg && sx.hasLive && sx.label === "Last " + px2(out) && sx.cy !== null && sx.cy >= 0 && sx.cy <= sx.svgWH[1];
  const exp = await expectY(page, out, sx.svgWH);
  r.domainDot = sx.cy !== null && Math.abs(sx.cy - exp) < 0.6;
  await page.evaluate(() => { window.__ref.svg = document.querySelector("#ftGlanceChart svg"); window.__mut.removed = 0; });
  await R.adv(5000);
  R.tick(out - (dom[1] - dom[0]) * 0.01);
  await R.adv(200, 100);
  const sy = await snap(page);
  r.afterRepaintInPlace = sy.sameSvg && sy.mut.removed === 0;
  await shot(page, "live-3");

  R.keep = false;
  await R.adv(1000);
  R.tick(out, 40000);
  await R.adv(200, 100);
  const sl = await snap(page);
  r.staleDraws = !sl.hasLive && !sl.anchor && sl.stamp === null && /^Spot /.test(sl.label || "") && sl.cy === null;
  r.staleSays = /No live price is drawn: the streamed quote is not live, it is behind the feed\./.test(sl.desc) && !/Live: the last price/.test(sl.desc);
  r.stalePill = !!sl.pill && !/behind the feed/.test(sl.pill.label);
  await R.adv(5000);
  R.tick(prices[0]);
  R.keep = true;
  await R.adv(200, 100);
  const sb = await snap(page);
  r.liveAgain = sb.hasLive && sb.label === "Last " + px2(prices[0]);
  R.keep = false;
  await R.adv(30000, 5000);
  const sq = await snap(page);
  r.silentGoesQuiet = !sq.hasLive && /No live price is drawn: the streamed quote is/.test(sq.desc) && sq.stamp === null;
  R.tick(prices[1]);
  await R.adv(200, 100);

  const fetched = R.requests.slice(reqAt);
  const api = [...new Set(fetched.filter((p) => p.startsWith("/api/")))].sort();
  r.noNewRequest = api.every((p) => p === "/api/flows/now" || p === "/api/flows/tape" || p === "/api/rt/ws") && fetched.filter((p) => p === "/assets/js/flows-ticker-live.js").length <= 1
    && R.requests.filter((p) => p === "/assets/js/flows-ticker-live.js").length === 1;
  r.requestList = api.join(",");

  R.phase = POST;
  R.quoteAge = 5 * 60 * 1000;
  await R.adv(40000, 10000);
  const sc = await snap(page);
  r.closesBack = !sc.hasLive && /^Spot /.test(sc.label || "") && sc.stamp === null && !sc.anchor && sc.gx === null;
  r.errors = R.errors.length === 0;
  r.errorText = R.errors.slice(0, 3).join(" | ");
  await ctx.close();
  return r;
}

const browser = await chromium.launch();

const base = await live(browser);
const expectAll = [
  ["closedFirst", "the chart opens in its closed look"], ["topics", "the ticker connects px, fl and gx for its own name"], ["liveLayer", "the live layer is on the chart once the market is open"],
  ["todayFixed", "the today marker stays where it was"], ["labelLast", "the right-edge label reads Last"], ["stampShown", "the legend row prints the last price with its TRT time"],
  ["todayDate", "the x axis today reads the live session date"], ["anchor", "the card close dot becomes a hollow anchor"], ["gxLine", "the gx topic prints a separately labelled dealer gamma line with the feed's convention"],
  ["describedLive", "the description carries the live price and the live dealer gamma with the convention clause"], ["slotGeom", "the session's TRT minutes map open to close across the today slot, a gap breaks the path, the connector starts at the card close"],
  ["dotY", "the live dot sits at the model's y for each price"], ["heroFollows", "the hero price follows every tick"], ["labelFollows", "the Last label follows every tick"], ["dotMoved", "the dot moved"], ["dotDirection", "up is up and down is down"],
  ["pathGrows", "the intraday path gains points"], ["slot", "the dot stays in the today slot"], ["sameSvg", "the same svg and the same path elements persist across the ticks"], ["noRemoval", "no element is removed from the chart across the ticks"],
  ["noShift", "no layout shift and no host moved"], ["cardsKept", "no card element is replaced"], ["stampFollows", "the stamp follows the tick"], ["pill", "the pill says Live with the lag behind the feed"], ["pillHeld", "the lag keeps the pill inside its reserve, so nothing in the header moves"],
  ["census", "at rest nothing in the chart or the cards is written"], ["gxPatched", "a gx tick patches the live line in place"], ["gxShort", "a negative gx reads short"], ["flagged", "fl rows for this name add a flagged count to the Flow card in place"],
  ["tapeFetched", "the session flow was re-read"], ["tapeFlowOnly", "a session flow refresh changes only the Flow card, in place"], ["tapeKeepsFlagged", "and keeps the flagged count"],
  ["prints", "a prints row for this name adds the net of calls bought and puts sold to the Flow card's foot, in place, and another name's row changes nothing"], ["printsSaid", "and its title and description say since when, by side, with the convention"],
  ["netFlow", "a net flow row for this name puts the feed's running session total on the Flow card's figure, in place, and another name's row changes nothing"],
  ["gsBasis", "the card's rail draws a book gamma column for the chosen expiry"], ["gsLive", "live strike rows for this name redraw the rail's bars from the feed's live book, marked live, and another name's row changes nothing"],
  ["gsSaid", "and the description says it is the live book, when, and how many of the card's strikes"], ["gsScale", "a live column whose scale is far from the nightly book's is not drawn, the nightly bars stand and the description says why"],
  ["gsCover", "a live column that covers too few strikes, an expiry with no live row and a card on the traded basis draw no live bars"], ["netFlowSaid", "and its title says it is the feed's running total, when, and its calls and puts parts"],
  ["domainRepaint", "a price outside the y domain repaints once and keeps the live layer"], ["domainDot", "with the dot at the new scale"], ["afterRepaintInPlace", "and the next tick is in place again"],
  ["staleDraws", "a frame that is not live draws nothing live and no zero"], ["staleSays", "and the description says why"], ["stalePill", "and the pill drops the lag"], ["liveAgain", "a live frame brings the layer back"],
  ["silentGoesQuiet", "a feed that falls silent stops drawing at the end of its live window"], ["noNewRequest", "no request but the heartbeat, the session flow and the one chunk"],
  ["closesBack", "when the session closes the chart returns to its closed look"], ["errors", "no page error"],
];
if (process.env.LIVE_DEBUG) console.log(JSON.stringify(base, null, 1));
const failed = expectAll.filter(([k]) => base[k] !== true).map(([k, m]) => `${m} (${k})`);
ok(failed.length === 0, "the live scenario fails: " + failed.join("; ") + (base.errorText ? " :: " + base.errorText : "") + " [api " + base.requestList + "] [pill " + base.pillText + "]");
for (const [k] of expectAll) ok(base[k] === true, k);

{
  const { ctx, page, R } = await open(browser, { width: 1440, height: 820 }, { reduced: true });
  await R.until(() => R.conns.length >= 1, 20000);
  R.greet({ px: [R.quoteRow(S0 * 1.004)] });
  await R.adv(100, 100);
  await R.adv(5000);
  await page.waitForFunction(() => document.querySelector("#ftGlanceChart [data-live]") !== null, null, { timeout: 8000 }).catch(() => {});
  await R.adv(5000);
  R.tick(S0 * 1.009);
  await R.adv(200, 100);
  const s = await snap(page);
  ok(s.hasLive && s.label === "Last " + px2(S0 * 1.009), `reduced motion still draws the live price (${s.label})`);
  eq(s.anims, 0, "reduced motion: no animation runs on the page with the live layer drawn");
  ok(R.errors.length === 0, `reduced motion: no page error (${R.errors.join(" | ")})`);
  await ctx.close();
}

{
  const { ctx, page, R } = await open(browser, { width: 1440, height: 820 }, { railOff: true });
  await R.adv(25000, 5000);
  await page.waitForFunction(() => !!window.FlowsUI.tickerLive, null, { timeout: 8000 }).catch(() => {});
  await R.adv(1000, 500);
  const s = await snap(page);
  ok(!s.hasLive && !s.anchor && s.stamp === null && /^Spot /.test(s.label || ""), `with no rail in the session nothing live is drawn (${s.label})`);
  ok(/No live price is drawn: no streamed quote for AAPL has arrived\./.test(s.desc), `and the description says the streamed quote never arrived (${s.desc.slice(-160)})`);
  ok(!/\b0\.00\b/.test(s.stamp || "") && s.cy === null, "and no zero stands in for the absent price");
  ok(R.errors.length === 0, `no rail: no page error (${R.errors.join(" | ")})`);
  await ctx.close();
}

for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 700 }]) {
  const { ctx, page, R } = await open(browser, vp, { touch: true });
  await R.until(() => R.conns.length >= 1, 20000);
  R.greet({ px: [R.quoteRow(S0 * 1.004)] });
  await R.adv(100, 100);
  await R.adv(5000);
  await page.waitForFunction(() => document.querySelector("#ftGlanceChart [data-live]") !== null, null, { timeout: 8000 }).catch(() => {});
  await R.adv(5000);
  R.tick(S0 * 1.007);
  await R.adv(200, 100);
  const s = await snap(page);
  ok(s.hasLive && s.cy !== null && s.cy >= 0 && s.cy <= s.svgWH[1] && s.cx <= s.svgWH[0], `${vp.width}: the live dot is drawn inside the chart (${s.cx},${s.cy} in ${s.svgWH})`);
  ok(!!s.stamp && s.stamp.startsWith("Last " + px2(S0 * 1.007)), `${vp.width}: the stamp is shown (${s.stamp})`);
  ok(s.sw <= s.iw, `${vp.width}: no sideways scroll (${s.sw} > ${s.iw})`);
  ok(!/behind the feed/.test((s.pill || {}).label || "") || (await page.evaluate(() => { const n = document.querySelector("#fxFresh .fx-fresh-lag"); return !n || !n.getClientRects().length; })), `${vp.width}: the pill's lag is not shown on a narrow screen`);
  await shot(page, "live-" + vp.width);
  ok(R.errors.length === 0, `${vp.width}: no page error (${R.errors.join(" | ")})`);
  await ctx.close();
}

async function closedLook(vp, label) {
  const { ctx, page, R } = await open(browser, vp, { closed: true, touch: vp.width < 600 });
  await R.adv(2000, 1000);
  const r = await page.evaluate(() => ({
    live: !!document.querySelector("#ftGlanceChart [data-live]"), gx: !!document.querySelector("#ftGlanceChart .ftg-gx"), anchor: !!document.querySelector("#ftGlanceChart .is-anchor"),
    spot: (document.querySelector("#ftGlanceChart .ftg-lv-spot.ftg-lt") || {}).textContent || null, stamp: !!document.querySelector("#ftGlanceChart .ftg-live"),
    lag: !!document.querySelector("#fxFresh .fx-fresh-lag") || /null/.test(document.getElementById("fxFresh").textContent),
    sw: document.documentElement.scrollWidth, iw: innerWidth, loaded: !!window.FlowsUI.tickerLive,
  }));
  const spotOk = vp.width < 600 ? r.spot === null : /^Spot /.test(r.spot || "");
  ok(!r.live && !r.gx && !r.anchor && !r.stamp && !r.lag && spotOk, `${label}: the closed market draws no live element (${JSON.stringify(r)})`);
  ok(!r.loaded && !R.requests.includes("/assets/js/flows-ticker-live.js"), `${label}: a closed market never fetches the live chunk`);
  ok(r.sw <= r.iw, `${label}: no sideways scroll`);
  await shot(page, "closed-" + label);
  ok(R.errors.length === 0, `${label}: no page error (${R.errors.join(" | ")})`);
  await ctx.close();
}
await closedLook({ width: 1440, height: 820 }, "1440");
await closedLook({ width: 390, height: 844 }, "390");


async function still(browser, o = {}) {
  const { ctx, page, R } = await open(browser, { width: 1440, height: 900 }, { ...o, design: true });
  await page.waitForFunction(() => document.querySelectorAll(".ftg-card").length >= 6 && document.querySelector('#m-flow [data-metric="flow-net"]'), null, { timeout: 25000 }).catch(() => {});
  await R.adv(4000, 1000);
  await page.evaluate(() => {
    window.__anim = 0;
    window.__blank = 0;
    document.addEventListener("animationstart", (e) => { if (/^lx-(focus|land)$/.test(e.animationName)) window.__anim++; }, true);
    new MutationObserver(() => { for (const p of document.querySelectorAll(".ftg-card .lx-cardplot")) if (!p.childElementCount) window.__blank++; }).observe(document.getElementById("ftGlanceCards"), { childList: true, subtree: true });
    window.__kept = { cards: [...document.querySelectorAll(".ftg-card")], flow: document.getElementById("m-flow") };
    for (const id of ["zPane", "zStill"]) {
      const pane = document.createElement("section");
      pane.id = id;
      pane.className = "ui-card";
      if (id === "zStill") pane.dataset.still = "1";
      document.querySelector(".flows-main").append(pane);
    }
  });
  const read = () => page.evaluate(() => {
    const cards = [...document.querySelectorAll(".ftg-card")], net = document.querySelector('#m-flow [data-metric="flow-net"] .ui-metric-n');
    return {
      anim: window.__anim, blank: window.__blank,
      cards: cards.length >= 6 && cards.length === window.__kept.cards.length && cards.every((c, i) => c === window.__kept.cards[i]),
      flow: document.getElementById("m-flow") === window.__kept.flow,
      net: net ? net.dataset.value || net.textContent : null,
      said: (document.querySelector('.ftg-card[data-card="flow"] .ftg-f') || {}).textContent || null,
    };
  });
  const first = await read(), seen = [];
  for (const points of [R.tape, R.tape + 6]) {
    const calls = R.tapeCalls;
    R.tape = points;
    for (let i = 0; i < 12 && R.tapeCalls === calls; i++) await R.adv(10000, 10000);
    await R.adv(1500, 500);
    seen.push({ fetched: R.tapeCalls > calls, ...(await read()) });
  }
  const asked = () => R.requests.filter((p) => p === "/api/flows/card").length;
  await page.evaluate(() => { window.__anim = 0; });
  R.card = { ...card, generatedAt: iso(R.now) };
  const had = asked();
  for (let i = 0; i < 18 && asked() === had; i++) await R.adv(10000, 10000);
  await R.adv(1500, 500);
  const again = await page.evaluate(() => {
    const cards = [...document.querySelectorAll(".ftg-card")];
    return { anim: window.__anim, rebuilt: cards.length >= 6 && cards.every((c) => !window.__kept.cards.includes(c)) };
  });
  const draws = (id) => page.evaluate((id) => {
    const host = document.createElement("div");
    host.style.cssText = "width:120px;height:40px";
    document.getElementById(id).append(host);
    window.FlowsUI.lux.stage(host, () => {});
    return host.classList.contains("is-new");
  }, id);
  const entered = await draws("zPane"), marked = await draws("zStill");
  await page.evaluate(() => { delete document.getElementById("zStill").dataset.still; });
  const afterStill = await draws("zStill");
  await R.adv(3000, 1000);
  const later = await draws("zPane");
  await page.evaluate(() => document.getElementById("zPane").click());
  const handed = await draws("zPane");
  await R.adv(3000, 1000);
  await page.evaluate(() => {
    const old = document.getElementById("zPane"), next = old.cloneNode(false);
    old.replaceWith(next);
  });
  const remade = await draws("zPane");
  const [same, moved] = seen;
  const out = {
    cardsKept: same.cards && moved.cards,
    flowKept: same.flow && moved.flow,
    noReplay: same.anim === 0 && moved.anim === 0,
    painted: same.blank === 0 && moved.blank === 0,
    figures: same.fetched && moved.fetched && first.net !== null && same.net === first.net && moved.net !== first.net && first.said !== null && moved.said !== first.said,
    entryFirst: entered === true,
    entryStill: marked === false,
    entrySeenStill: afterStill === false,
    rebuilt: again.rebuilt === true,
    republishStill: again.anim === 0,
    entryLater: later === false,
    entryHand: handed === true,
    entryReplaced: remade === false,
    errors: R.errors.length === 0,
  };
  await shot(page, "still-1440");
  await ctx.close();
  return { ...out, why: JSON.stringify({ first, seen, again, entered, marked, afterStill, later, handed, remade, errors: R.errors }) };
}
{
  const r = await still(browser);
  for (const [k, v] of Object.entries(r)) if (k !== "why") ok(v === true, `new data moves only what changed: ${k} (${r.why})`);
}

const THINNER = ["gamma", "vanna", "charm", "calendar", "topContracts", "path", "skewTerm"];
const PHONE = { vp: { width: 390, height: 844 }, anchoring: false };
const ANCHORING_PHONE = { vp: { width: 390, height: 844 }, anchoring: true };
const DESK = { vp: { width: 1440, height: 900 }, anchoring: true };

async function place(browser, at, o = {}) {
  const { ctx, page, R } = await open(browser, at.vp, { ...o, design: true, touch: at.vp.width < 600 });
  if (!at.anchoring) await page.addStyleTag({ content: "html, body { overflow-anchor: none !important }" });
  await page.waitForFunction(() => document.querySelectorAll(".ftg-card").length >= 6, null, { timeout: 25000 }).catch(() => {});
  await R.adv(4000, 1000);
  await page.click(".ft-dock-a");
  await R.adv(3000, 500);
  const asked = () => R.requests.filter((p) => p === "/api/flows/card").length;
  const seen = [];
  for (const [stop, thinner] of [["m-movelab", true], ["m-volmap", false], ["end", true]]) {
    const go = () => page.evaluate((stop) => window.scrollTo({ top: stop === "end" ? document.documentElement.scrollHeight : document.getElementById(stop).getBoundingClientRect().top + scrollY + 200, behavior: "instant" }), stop);
    await go();
    await R.adv(1500, 500);
    for (let i = 0, tall = 0; stop === "end" && i < 12; i++) {
      await page.waitForTimeout(300);
      await go();
      await R.adv(1500, 500);
      const [now, left] = await page.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollHeight - scrollY - innerHeight]);
      if (now === tall && left <= 1) break;
      tall = now;
    }
    const left = await page.evaluate(() => Math.round(document.documentElement.scrollHeight - scrollY - innerHeight));
    const id = await page.evaluate(() => [...document.getElementById("ftGrid").children].find((n) => n.getBoundingClientRect().bottom > innerHeight / 4).id);
    const tops = () => page.evaluate((id) => { const n = document.getElementById(id), next = n.nextElementSibling; return [Math.round(n.getBoundingClientRect().top), next ? Math.round(next.getBoundingClientRect().top) : null]; }, id);
    const before = await tops();
    await page.evaluate((id) => {
      window.__kept = document.getElementById(id);
      window.__worst = 0;
      window.__idle = 0;
      const real = window.scrollBy.bind(window);
      window.scrollBy = (...a) => { if (Math.abs(typeof a[0] === "object" ? a[0].top : a[1]) < 0.5) window.__idle++; return real(...a); };
      const below = () => { const n = document.getElementById(id), next = n && n.nextElementSibling; return next ? next.getBoundingClientRect().top : null; };
      const was = below();
      new MutationObserver((_, self) => {
        if (window.__kept.isConnected) return;
        self.disconnect();
        window.__during = document.documentElement.style.overflowAnchor;
        window.__floor = document.getElementById("ftGrid").style.minHeight;
        const watch = new ResizeObserver(() => { const now = below(); if (was !== null && now !== null) window.__worst = Math.max(window.__worst, Math.abs(now - was)); });
        for (const m of document.getElementById("ftGrid").children) watch.observe(m);
        setTimeout(() => watch.disconnect(), 1000);
      }).observe(document.documentElement, { attributes: true, childList: true, subtree: true });
    }, id);
    const panels = thinner ? Object.fromEntries(Object.entries(card.panels).filter(([k]) => !THINNER.includes(k))) : card.panels;
    R.card = { ...card, panels, generatedAt: iso(R.now) };
    const had = asked();
    for (let i = 0; i < 18 && asked() === had; i++) await R.adv(10000, 10000);
    await R.adv(3000, 500);
    seen.push({ stop, id, left, before, after: await tops(), ...(await page.evaluate((id) => ({ rebuilt: document.getElementById(id) !== window.__kept, worst: Math.round(window.__worst), idle: window.__idle, during: window.__during, floor: window.__floor, anchoring: document.documentElement.style.overflowAnchor,
      held: [document.getElementById("ftGrid"), ...document.getElementById("ftGrid").children].filter((n) => n.style.minHeight || n.style.alignContent).length, end: Math.round(document.documentElement.scrollHeight - scrollY - innerHeight) }), id)) });
  }
  const near = (a, b) => Math.abs(a - b) <= 2;
  const out = {
    arrived: seen.every((s) => s.rebuilt),
    kept: seen.every((s) => near(s.before[0], s.after[0])),
    steady: seen.filter((s) => s.stop !== "end").every((s) => s.worst <= 2),
    released: seen.every((s) => s.held === 0 && s.anchoring === ""),
    quiet: seen.every((s) => s.idle === 0),
    alone: seen.every((s) => s.during === "none"),
    floored: seen.every((s) => parseFloat(s.floor) > 0),
    reached: seen.filter((s) => s.stop === "end").every((s) => s.left <= 1),
    errors: R.errors.length === 0,
  };
  await shot(page, "place-" + at.vp.width);
  await ctx.close();
  return { ...out, why: JSON.stringify({ seen, errors: R.errors }) };
}
for (const at of [PHONE, ANCHORING_PHONE, DESK]) {
  const r = await place(browser, at);
  for (const [k, v] of Object.entries(r)) if (k !== "why") ok(v === true, `a reader in Every module keeps their place when a card arrives, ${at.vp.width}: ${k} (${r.why})`);
}

if (!process.env.LIVE_BASE_ONLY) {
  const MUTANTS = [
    ["the chunk ignores the live quote", { live: (s) => s.replace("      S.live = n.live;\n", "      S.live = null;\n") }, ["liveLayer", "dotMoved", "dotY", "labelFollows"]],
    ["every tick rebuilds the whole svg", { live: (s) => s.replace("if (S.live) patch(kit);", "if (S.live) kit.paintChart();") }, ["sameSvg", "noRemoval"]],
    ["a session flow refresh repaints the whole glance", { live: (s) => s.replace('const tape = "tape" in next && next.tape !== st.x.tape;', 'if ("tape" in next && next.tape !== st.x.tape) return false; const tape = false;') }, ["tapeFlowOnly"]],
    ["the right-edge label stays on Spot", { glance: (s) => s.replace('text: (m.last ? "Last " : "Spot ") + F.px(m.last || m.S), px: m.last || m.S', 'text: "Spot " + F.px(m.S), px: m.S') }, ["labelFollows", "labelLast"]],
    ["the pill never learns the lag", { live: (s) => s.replace("S.lag = read !== null &&", "S.lag = null && read !== null &&") }, ["pill"]],
    ["the lag words take room in the header", { live: (s) => s.replace('h("span", { class: "visually-hidden" }, " behind the feed")', 'h("span", null, " behind the feed")') }, ["pillHeld"]],
    ["gx and fl are never subscribed", { ticker: (s) => s.replace('topics: ["px", "fl", "gx", "tr", "nf", "gs"]', 'topics: ["px"]') }, ["topics", "gxLine", "flagged", "prints"]],
    ["prints are never subscribed", { ticker: (s) => s.replace('topics: ["px", "fl", "gx", "tr", "nf", "gs"]', 'topics: ["px", "fl", "gx", "nf", "gs"]') }, ["topics", "prints", "printsSaid"]],
    ["the prints net is reversed", { live: (s) => s.replace("F.money((p.bull - p.bear) / 100, true)", "F.money((p.bear - p.bull) / 100, true)") }, ["prints"]],
    ["another name's prints are read", { live: (s) => s.replace("const p = printsOf(UI.rt.prints(S.t));", 'const p = printsOf(UI.rt.prints("SYX909"));') }, ["prints", "printsSaid"]],
    ["net flow is never subscribed", { ticker: (s) => s.replace('topics: ["px", "fl", "gx", "tr", "nf", "gs"]', 'topics: ["px", "fl", "gx", "tr", "gs"]') }, ["topics", "netFlow", "netFlowSaid"]],
    ["the net flow figure is the call side alone", { live: (s) => s.replace("fig: { text: F.money(n.net, true), tone }", "fig: { text: F.money(n.ncp, true), tone }") }, ["netFlow"]],
    ["another name's net flow is read", { live: (s) => s.replace("const n = netFlowOf(UI.rt.netFlow(S.t));", 'const n = netFlowOf(UI.rt.netFlow("SYX909"));') }, ["netFlow", "netFlowSaid"]],
    ["strike gamma is never subscribed", { ticker: (s) => s.replace('topics: ["px", "fl", "gx", "tr", "nf", "gs"]', 'topics: ["px", "fl", "gx", "tr", "nf"]') }, ["topics", "gsLive"]],
    ["another name's strike gamma is read", { live: (s) => s.replace("const g = UI.rt.gammaStrikes(S.t);", 'const g = UI.rt.gammaStrikes("SYX909");') }, ["gsLive"]],
    ["the scale guard is gone", { glance: (s) => s.replace("if (r === null || r < LIVE_GAMMA.ratioLo || r > LIVE_GAMMA.ratioHi)", "if (r === null)") }, ["gsScale"]],
    ["a thin live column is drawn", { glance: (s) => s.replace("if (had < LIVE_GAMMA.minCells || hit < LIVE_GAMMA.cover * had)", "if (hit < 1)") }, ["gsCover"]],
    ["a quote that is not live is still drawn", { live: (s) => s.replace('if (st !== "live") return', 'if (st === "never") return') }, ["staleDraws", "staleSays"]],
    ["the intraday path spreads the session over a whole day", { live: (s) => s.replace("clamp((a - o) / SESSION_MIN, 0, 1)", "clamp((a - o) / 1440, 0, 1)") }, ["slotGeom"]],
  ];
  const STILL = [
    ["every glance card is rebuilt on each read", { glance: (s) => s.replace("const { drawn } = keep(grid, list, own);", "grid.replaceChildren(...list.map((c) => cardEl(c, own))); const drawn = [];") }, ["cardsKept"]],
    ["every glance card is rebuilt, and new to the page, on each read", { glance: (s) => s.replace("const { drawn } = keep(grid, list, own);", "grid.replaceChildren(...list.map((c) => cardEl(c, own))); const drawn = [];").replace('const id = kept || "ftgc-" + c.id;', 'const id = kept || "ftgc-" + c.id + "-" + ++uid;') }, ["cardsKept", "noReplay"]],
    ["a redrawn card waits a frame for its picture", { glance: (s) => s.replace("if (UI.lux) for (const el of drawn) UI.lux.settle(el);", "") }, ["painted"]],
    ["the flow module is rebuilt on each read", { ticker: (s) => s.replace("const flowHolds = (shape) => Boolean(FLOW)", "const flowHolds = (shape) => false && Boolean(FLOW)") }, ["flowKept"]],
    ["a pane enters again for every new picture", { lux: (s) => s.replace("if (since !== undefined && now - since > ENTRY_MS && now - hand > HAND_MS) return;", "") }, ["entryLater"]],
    ["the reader's own click earns no entrance", { lux: (s) => s.replace("&& now - hand > HAND_MS", "") }, ["entryHand"]],
    ["a rebuilt pane enters again", { lux: (s) => s.replace("const seen = pane && pane.id ? LIT_ID : LIT, key = pane && (pane.id || pane),", "const seen = LIT, key = pane,") }, ["entryReplaced"]],
    ["a still mark is ignored", { lux: (s) => s.replace('host.closest("[data-still]")', "false") }, ["entryStill"]],
    ["a still picture is not counted as the pane's entrance", { lux: (s) => s.replace("seen.set(key, -Infinity)", "void 0") }, ["entrySeenStill"]],
    ["a glance card is new to the page on each mount", { glance: (s) => s.replace('const id = kept || "ftgc-" + c.id;', 'const id = kept || "ftgc-" + c.id + "-" + ++uid;') }, ["republishStill"]],
  ];
  const PLACES = [
    ["the reader's place is not kept when a card arrives", { ticker: (s) => s.replace("if (!mods.length) return paint();", "return paint();") }, PHONE, "kept"],
    ["the place is not watched while the modules redraw", { ticker: (s) => s.replace("for (const n of gridEl.children) PLACE.seen.observe(n);", "") }, PHONE, "steady"],
    ["the grid gives up its height while the modules redraw", { ticker: (s) => s.replace('gridEl.style.minHeight = gridEl.getBoundingClientRect().height + "px";', "") }, PHONE, "floored"],
    ["the correction glides instead of landing", { ticker: (s) => s.replace('window.scrollBy({ top: by, behavior: "instant" })', "window.scrollBy(0, by)") }, PHONE, "steady"],
    ["a correction of nothing still asks the page to scroll", { ticker: (s) => s.replace("if (Math.abs(by) >= 0.5) ", "") }, PHONE, "quiet"],
    ["the grid stretches its modules to the held height", { ticker: (s) => s.replace('    gridEl.style.alignContent = "start";\n', "") }, PHONE, "steady"],
    ["the grid keeps its held height", { ticker: (s) => s.replace('gridEl.style.minHeight = gridEl.style.alignContent = "";', "") }, PHONE, "released"],
    ["the browser corrects the place as well", { ticker: (s) => s.replace('document.documentElement.style.overflowAnchor = "none";', "") }, DESK, "alone"],
  ];
  for (const [name, o, at, key] of PLACES) {
    ok(o.ticker(SRC.ticker) !== SRC.ticker, `the planted build "${name}" changes the served source`);
    let r;
    try { r = await place(browser, at, o); } catch (e) { r = { threw: String(e) }; }
    ok(!r.threw && r.errors === true && r[key] === false, `the planted build "${name}" fails ${key} (${r.threw || r.why})`);
  }
  for (const [name, o, keys] of STILL) {
    const which = Object.keys(o)[0];
    ok(o[which](SRC[which]) !== SRC[which], `the planted build "${name}" changes the served source`);
    let r;
    try { r = await still(browser, o); } catch (e) { r = { threw: String(e) }; }
    for (const k of keys) ok(!r.threw && r.errors === true && r[k] === false, `the planted build "${name}" fails ${k} (${r.threw || r.why})`);
  }
  for (const [name, o, keys] of MUTANTS) {
    const which = Object.keys(o)[0];
    ok(o[which](SRC[which]) !== SRC[which], `the planted build "${name}" changes the served source`);
    let r;
    try { r = await live(browser, o); } catch (e) { r = { threw: String(e) }; }
    for (const k of keys) ok(!r.threw && r[k] === false, `the planted build "${name}" fails ${k} (${r.threw || r[k]})`);
  }
}

await browser.close();
console.log(`flows-glance-live-render: ${checks} checks passed`);
