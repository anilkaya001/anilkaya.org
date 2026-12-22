import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { flowsPageRows } from "../server/routes/flows-pages.js";
import { launch } from "./lib/browser.mjs";
import { BELOW_NOW } from "./lib/below-fold.mjs";
import { openHome } from "./lib/home-fixtures.mjs";
import { takeRoom } from "./lib/beside.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
const FIX = JSON.parse(read("scripts/render-preview.fixtures.json"));
const NET_JS = "/assets/js/flows-net.js";

const ON = PAGES.overviewPage({ username: "test", summary: FIX.summary, net: true });
const OFF = PAGES.overviewPage({ username: "test", summary: FIX.summary });

eq(PAGES.overviewPage({ username: "test", summary: FIX.summary, net: false }), OFF, "net false is the page as it was");
ok(!/hmNet|home-net|flows-net/.test(OFF), "THE OLD HOME CARRIES NO NETWORK SLOT, GROUP OR STYLESHEET WITH THE SWITCH OFF");
eq(ON.match(/<i\b[^>]*data-defer="home-net"[^>]*>/g).length, 1, "the switch on declares the home-net group once");
ok(!new RegExp(`<script[^>]+${NET_JS.replace(/\./g, "\\.")}`).test(ON), "flows-net.js is never a script src of Home");
ok(ON.includes("/assets/css/flows-net.css"), "and its stylesheet is linked");

{
  const find = (rows, p) => rows.find((r) => r.path === p);
  const rows = flowsPageRows({ currentFlowsUser: async () => ({ username: "u" }), readFlowsSummary: async () => FIX.summary, isOwner: (env, u) => u === "u" });
  const home = find(rows, "/flows/");
  const call = async (env, owner) => {
    const r = flowsPageRows({ currentFlowsUser: async () => ({ username: "u" }), readFlowsSummary: async () => FIX.summary, isOwner: () => owner }).find((x) => x.path === "/flows/");
    return (await r.handler({ request: new Request("https://x.test/flows/"), env, url: new URL("https://x.test/flows/") })).text();
  };
  ok(home, "the Home row exists");
  for (const [env, owner, want, why] of [
    [{}, true, false, "an unset switch is off, even for the owner"],
    [{ FLOWS_HOME_NET: "off" }, true, false, "off is off"],
    [{ FLOWS_HOME_NET: "" }, true, false, "empty is off"],
    [{ FLOWS_HOME_NET: "maybe" }, true, false, "an unknown value is off"],
    [{ FLOWS_HOME_NET: "members" }, false, false, "a value other than on or owner admits nobody"],
    [{ FLOWS_HOME_NET: "owner" }, false, false, "owner mode shows a member nothing"],
    [{ FLOWS_HOME_NET: " Owner " }, true, true, "owner mode shows the owner the slot"],
    [{ FLOWS_HOME_NET: "on" }, false, true, "on shows a member the slot"],
    [{ FLOWS_HOME_NET: " ON " }, true, true, "on shows the owner the slot"],
  ]) ok((await call(env, owner)).includes('id="hmNet"') === want, `${why}`);
  ok(/^FLOWS_HOME_NET\s*=\s*"on"/m.test(read("wrangler.toml")), "wrangler.toml ships the switch on: the owner opened the Home network to every member on 2026-10-12");
}

async function open(browser, { viewport = { width: 1440, height: 900 }, html = ON, alerts = FIX.overview.flowalerts, status = 200, netStatus = 200, netMutate = null, homeMutate = null, flat = true } = {}) {
  const context = await browser.newContext({ viewport });
  if (flat) await context.addInitScript(BELOW_NOW);
  await context.addInitScript(() => {
    window.__ls = new Set();
    window.__src = new Map();
    window.__tgt = new Map();
    const add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
    const srcOf = () => {
      for (const line of String(new Error().stack).split("\n").slice(2)) {
        const m = line.match(/\/assets\/js\/([\w.-]+\.js)/);
        if (m) return m[1];
      }
      return null;
    };
    const ids = new WeakMap();
    let n = 0;
    const key = (t, type, fn, cap) => {
      if (!fn) return null;
      if (!ids.has(t)) ids.set(t, ++n);
      if (!ids.has(fn)) ids.set(fn, ++n);
      return ids.get(t) + ":" + type + ":" + ids.get(fn) + ":" + (typeof cap === "object" ? !!(cap && cap.capture) : !!cap);
    };
    EventTarget.prototype.addEventListener = function (type, fn, cap) { const k = key(this, type, fn, cap); if (k) { window.__ls.add(k); if (!window.__src.has(k)) { window.__src.set(k, srcOf()); window.__tgt.set(k, this); } } return add.call(this, type, fn, cap); };
    EventTarget.prototype.removeEventListener = function (type, fn, cap) { const k = key(this, type, fn, cap); if (k) window.__ls.delete(k); return rem.call(this, type, fn, cap); };
  });
  const page = await context.newPage();
  const errors = [];
  const log = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    log.push(u.pathname);
    if (u.pathname === NET_JS && netStatus !== 200) return route.fulfill({ status: netStatus, body: "" });
    if (u.pathname === NET_JS && netMutate) return route.fulfill({ contentType: "text/javascript", body: netMutate(fs.readFileSync(path.join(ROOT, NET_JS), "utf8")) });
    if (u.pathname === "/assets/js/flows-overview.js" && homeMutate) return route.fulfill({ contentType: "text/javascript", body: homeMutate(fs.readFileSync(path.join(ROOT, u.pathname), "utf8")) });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/flowalerts") return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(alerts) });
    if (u.pathname === "/api/flows/universe") return route.fulfill({ contentType: "application/json", body: JSON.stringify({ status: "pending" }) });
    if (u.pathname.startsWith("/api/flows/")) {
      const key = u.pathname.slice("/api/flows/".length) + u.search;
      const k = Object.keys(FIX.overview).find((x) => key.includes(x));
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(k ? FIX.overview[k] : { status: "pending", rows: [] }) });
    }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  return { context, page, errors, log };
}

const destroyProbe = async (page) => {
  const own = () => page.evaluate(() => {
    const mine = [...window.__ls].filter((k) => window.__src.get(k) === "flows-net.js");
    const lasting = (t) => t === window || t === document || !(t instanceof Node) || t.isConnected;
    return { n: mine.length, live: mine.filter((k) => lasting(window.__tgt.get(k))).map((k) => k.split(":")[1]) };
  });
  const a = await own();
  const noise = await page.evaluate(() => {
    let n = 0;
    for (let i = 0; i < 12; i++) {
      const el = document.createElement("div");
      document.body.append(el);
      for (const t of ["pointermove", "pointerdown", "pointerleave", "pointercancel", "blur", "keydown"]) { el.addEventListener(t, () => {}); n++; }
    }
    window.FlowsUI.net.of(document.getElementById("hmNetHost")).destroy();
    return n;
  });
  const b = await own();
  return { before: a.n, after: b.n, liveBefore: a.live, liveAfter: b.live, noise };
};

const mounted = (page) => page.waitForFunction(() => document.querySelector("#hmNetHost canvas") && window.FlowsUI.net.of(document.getElementById("hmNetHost")), null, { timeout: 20000 });

const browser = await launch();
try {
  {
    const { context, page, errors, log } = await open(browser);
    await page.goto("https://example.test/flows/");
    await mounted(page);
    ok(log.includes(NET_JS), "THE NETWORK MODULE IS REQUESTED ONLY ONCE THE SLOT IS REACHED");
    const info = await page.evaluate(() => ({ canvas: document.querySelectorAll("#hmNetHost canvas").length, global: Object.keys(window.FlowsUI.net).sort() }));
    ok(info.canvas >= 1, "the scene is mounted in the Home slot");
    eq(info.global, ["model", "mount", "of"], "the module's frozen API is untouched");
    await page.waitForFunction(() => window.FlowsUI.net.of(document.getElementById("hmNetHost")).model(), null, { timeout: 15000 });
    const cons = await page.evaluate(async () => {
      const res = await fetch("/api/flows/flowalerts").then((r) => r.json());
      const want = res.rows.reduce((a, r) => a + (Number.isFinite(r.prem) && r.prem > 0 ? r.prem : 0), 0);
      const M = window.FlowsUI.net.of(document.getElementById("hmNetHost")).model();
      const same = window.FlowsUI.net.model(res.rows, { out: "lean" });
      const sums = M.layers.map((l) => l.reduce((a, n) => a + n.v, 0));
      return { want, total: M.flagged, sided: M.total, same: same.flagged, sidedSame: same.total, sums, host: document.getElementById("hmNetHost").className };
    });
    ok(cons.want > 0, "the fixture carries flagged premium");
    ok(Math.abs(cons.total - cons.want) < 1, `THE MOUNTED MODEL KEEPS EVERY FLAGGED DOLLAR IN ITS FLAGGED TOTAL: ${cons.total} against ${cons.want}`);
    ok(Math.abs(cons.same - cons.total) < 1, "and equals the pure model on the same rows, so Home and Unusual share one model");
    ok(cons.sided > 0 && cons.sided <= cons.want + 1 && Math.abs(cons.sidedSame - cons.sided) < 1, "the drawn total is the sided premium, never above the flagged premium");
    for (const s of cons.sums) ok(Math.abs(s - cons.sided) < 1, `and every layer sums to the same sided premium (${s})`);
    ok(/is-slot/.test(cons.host), "the host keeps its reserved height while the network has rows");
    const idx = await page.evaluate(() => {
      const row = (t, prem) => ({ t, cp: "C", k: 100, exp: "2026-10-23", prem, askPrem: prem, bidPrem: 0, spanStart: "2026-10-19T14:00:00Z" });
      const rows = [row("SPX", 119e6), row("SPXW", 9e6), row("VIX", 4e6), row("SPY", 30e6), row("QQQ", 20e6), row("SYX900", 5e6), row("SYX901", 3e6)];
      const sectors = (sectorOf) => {
        const M = window.FlowsUI.net.model(rows, { out: "lean", sectorOf });
        return Object.fromEntries(M.layers[0].map((n) => [n.label, Math.round(n.v)]));
      };
      return { read: sectors((t) => (t === "SYX901" ? "Technology" : null)), pending: sectors(() => undefined), names: window.FlowsUI.net.model(rows, { out: "lean", sectorOf: () => null }).layers[2].filter((n) => n.ticker).map((n) => n.ticker + ":" + n.sec) };
    });
    eq(idx.read, { "Index options": 132e6, "Index funds": 50e6, "No sector": 5e6, Technology: 3e6 },
      "INDEX PRODUCTS ARE THEIR OWN CLASSES IN THE NETWORK: SPX, SPXW and VIX are Index options, SPY and QQQ Index funds, and No sector holds only a name the universe does not carry");
    eq(idx.pending, { "Index options": 132e6, "Index funds": 50e6, "Sector pending": 8e6 }, "and the index classes stand before the universe is read, which only stocks wait for");
    ok(idx.names.includes("SPX:Index options") && idx.names.includes("SPY:Index funds"), `a name node says its class (${idx.names.join(", ")})`);
    eq(await page.evaluate(() => window.FlowsUI.net.of(document.getElementById("hmNetHost")).ambient()), false, "the owner's Home opens still, as the Unusual page does");
    const d = await destroyProbe(page);
    const own = await page.evaluate(() => document.querySelectorAll("#hmNetHost canvas").length);
    const mountedBefore = info.canvas;
    ok(mountedBefore >= 1 && d.liveBefore.length > 0 && d.liveAfter.length === 0 && d.after < d.before, `DESTROY REMOVES THE LISTENERS THE MODULE ADDED: ${d.before} to ${d.after} of its own, none left on the page, the window or the document (${d.liveAfter.join(", ") || "none"}), with ${d.noise} listeners of another script added meanwhile`);
    eq(own, 0, "and its canvas");
    eq(errors, [], "no page error on the owner's Home");
    await context.close();
  }

  {
    const { context, page } = await open(browser, { netMutate: (t) => t.replace("for (const f of undo.splice(0)) f();", "undo.splice(0);") });
    await page.goto("https://example.test/flows/");
    await mounted(page);
    const d = await destroyProbe(page);
    ok(d.liveAfter.length > 0, `planted wrong build "destroy keeps its listeners" is caught: ${d.liveAfter.join(", ")} left on the page`);
    await context.close();
  }

  for (const width of [320, 390, 1440]) {
    const { context, page, errors } = await open(browser, { viewport: { width, height: 900 } });
    await page.goto("https://example.test/flows/");
    if (width < 640) {
      await page.waitForSelector("#hmNetHost .nm", { state: "attached", timeout: 20000 });
      await page.waitForTimeout(600);
      const n = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, canvases: document.querySelectorAll("#hmNetHost canvas").length, host: document.getElementById("hmNetHost").className, mapW: document.querySelector("#hmNetHost .nm").getBoundingClientRect().width, hostW: document.getElementById("hmNetHost").getBoundingClientRect().width }));
      ok(n.sw <= n.cw, `NO HORIZONTAL OVERFLOW AT ${width}: page ${n.sw} of ${n.cw}`);
      eq(n.canvases, 0, `UNDER 640 PX THE HOME SLOT HOLDS THE CONDENSED NETWORK, NOT THE 3D SCENE, at ${width}`);
      ok(n.mapW <= n.hostW + 1, `and the map fits its slot at ${width}`);
      ok(!/is-slot|is-quiet/.test(n.host), `and reserves no 3D height at ${width}`);
      eq(errors, [], `no page error at ${width}`);
      await context.close();
      continue;
    }
    await mounted(page);
    await page.waitForTimeout(600);
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, host: document.getElementById("hmNetHost").scrollWidth, hostC: document.getElementById("hmNetHost").clientWidth, canvasW: document.querySelector("#hmNetHost canvas").getBoundingClientRect().width, cardW: document.getElementById("hmNet").getBoundingClientRect().width }));
    ok(o.sw <= o.cw, `NO HORIZONTAL OVERFLOW AT ${width}: page ${o.sw} of ${o.cw}`);
    ok(o.canvasW <= o.cardW + 1, `and the canvas fits its card at ${width}`);
    eq(errors, [], `no page error at ${width}`);
    const ref = await open(browser, { viewport: { width, height: 900 }, html: PAGES.unusualPage({ username: "test", owner: true }) });
    await ref.page.goto("https://example.test/flows/unusual/");
    await ref.page.waitForSelector("#uaNet canvas", { timeout: 20000 });
    await ref.page.waitForTimeout(600);
    const r = await ref.page.evaluate(() => ({ host: document.getElementById("uaNet").scrollWidth, hostC: document.getElementById("uaNet").clientWidth }));
    ok(o.host - o.hostC <= r.host - r.hostC + 1, `and the scene overflows its slot no more than the same module does on the Unusual page at ${width} (${o.host - o.hostC} against ${r.host - r.hostC}): one module, one behaviour`);
    await ref.context.close();
    await context.close();
  }

  {
    const pager = (p) => p.waitForFunction(() => document.getElementById("hmPager") && !document.getElementById("hmPager").hidden, null, { timeout: 20000 });
    for (const width of [320, 390]) {
      const { context, page, errors, log } = await open(browser, { viewport: { width, height: 900 }, flat: false });
      await page.goto("https://example.test/flows/");
      await pager(page);
      await page.waitForTimeout(1500);
      ok(!log.includes(NET_JS) && !log.some((u) => /flows-net-map\.js$/.test(u)), `ON A PHONE THE NETWORK IS NOT LOADED UNTIL ITS PAGE OPENS, at ${width}`);
      await page.click("#hmPager button[data-page='flow']");
      await page.waitForSelector("#hmNetHost .nm, #hmNetHost canvas", { state: "attached", timeout: 20000 });
      ok(log.includes(NET_JS), `and is loaded once the Flow page opens, at ${width}`);
      eq(errors, [], `no page error on the phone at ${width}`);
      await context.close();
    }
    const early = await open(browser, { viewport: { width: 390, height: 900 }, flat: false, homeMutate: (t) => t.replace('    if (!sheeted && fitNow === "s" && netCard.dataset.page !== page) return null;\n', "") });
    await early.page.goto("https://example.test/flows/");
    await pager(early.page);
    await early.page.waitForTimeout(1500);
    ok(early.log.includes(NET_JS), 'planted wrong build "the network loaded behind a closed page" is caught: the module was requested on the Now page');
    await early.context.close();
    const never = await open(browser, { viewport: { width: 390, height: 900 }, flat: false, homeMutate: (t) => t.replace('    if (fitNow === "s") netDecide();\n', "") });
    await never.page.goto("https://example.test/flows/");
    await pager(never.page);
    await never.page.click("#hmPager button[data-page='flow']");
    await never.page.waitForTimeout(2500);
    ok(!never.log.includes(NET_JS), 'planted wrong build "a page turn that never loads the network" is caught: nothing was requested once the Flow page opened');
    await never.context.close();
  }

  {
    const { context, page, errors, log } = await open(browser, { html: OFF });
    await page.goto("https://example.test/flows/");
    await page.waitForFunction(() => document.getElementById("ccMetals").children.length > 0 && document.querySelectorAll("#ccAlerts *").length > 0, null, { timeout: 20000 });
    await page.waitForTimeout(800);
    eq(await page.evaluate(() => document.getElementById("hmNet")), null, "WITH THE SWITCH OFF THE OLD HOME DRAWS NO NETWORK");
    ok(!log.includes(NET_JS), "and never requests the module");
    eq(errors, [], "and raises no error: the old Home works unchanged");
    await context.close();
  }

  {
    const { context, page, errors } = await open(browser, { alerts: { status: "pending", rows: [] } });
    await page.goto("https://example.test/flows/");
    await mounted(page);
    await page.waitForTimeout(500);
    const host = await page.evaluate(() => document.getElementById("hmNetHost").className);
    ok(/is-quiet/.test(host) && !/is-slot/.test(host), "A PENDING FEED LEAVES THE QUIET FORM, NOT A TALL EMPTY RESERVATION");
    eq(errors, [], "and no error");
    await context.close();
  }

  {
    const { context, page, errors } = await open(browser, { netStatus: 404 });
    await page.goto("https://example.test/flows/");
    await page.waitForFunction(() => document.getElementById("ccMetals").children.length > 0, null, { timeout: 20000 });
    await page.waitForTimeout(800);
    ok(/The flow network is unavailable/.test(await page.evaluate(() => document.getElementById("hmNetHost").textContent)), "A FAILED MODULE FETCH SAYS SO IN THE SLOT");
    ok(await page.evaluate(() => [...document.querySelectorAll("#hmNetHost button")].some((b) => b.textContent === "Retry")), "with a Retry button");
    ok(await page.evaluate(() => document.getElementById("ccMetals").children.length > 0), "and the rest of Home is unharmed");
    await context.close();
  }

  const faces = (page) => page.evaluate(() => ({
    canvas: document.querySelectorAll("#hmNetHost canvas.fn-cv").length, map: document.querySelectorAll("#hmNetHost .nm").length,
    stage: (document.querySelector("#hmNetHost .fn-stage") || { clientHeight: 0 }).clientHeight,
    num: (document.querySelector("#hmNetN .hm-big-v") || { textContent: "" }).textContent, glance: document.getElementById("hmNet").classList.contains("is-glance"),
  }));
  for (const [w, h, want] of [[1920, 1080, "3d"], [1920, 929, "3d"], [1440, 820, "map"], [1366, 768, "map"], [1024, 768, "glance"]]) {
    const { context, page, errors } = await openHome(browser, { viewport: { width: w, height: h } });
    await page.waitForFunction((mode) => (mode === "3d" ? document.querySelector("#hmNetHost canvas") : mode === "map" ? document.querySelector("#hmNetHost .nm") : document.querySelector("#hmNetN .hm-big-v") && /\d/.test(document.querySelector("#hmNetN .hm-big-v").textContent)), want, { timeout: 20000 });
    await page.waitForTimeout(700);
    const f = await faces(page);
    if (want === "3d") { ok(f.canvas === 1 && f.map === 0, `${w}x${h}: THE NETWORK IS THE 3D SCENE`); ok(f.stage >= 300, `${w}x${h}: its stage is ${f.stage} px tall, at least 300`); }
    if (want === "map") { ok(f.map === 1 && f.canvas === 0, `${w}x${h}: THE NETWORK IS THE CONDENSED MAP`); ok(!f.glance, `${w}x${h}: and not a glance tile`); }
    if (want === "glance") {
      ok(f.canvas === 0 && f.map === 0 && f.glance, `${w}x${h}: THE NETWORK IS A GLANCE TILE: no canvas and no map`);
      ok(/\d/.test(f.num) && !/^0$/.test(f.num), `${w}x${h}: with the flagged premium as its figure (${f.num})`);
      await page.click("#hmNet .hm-open");
      await page.waitForSelector("dialog.hm-sheet canvas", { timeout: 20000 });
      ok(true, `${w}x${h}: AND OPEN SHOWS THE 3D SCENE IN THE SHEET`);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector("#hmNetHost canvas.fn-cv") && document.getElementById("hmNet").classList.contains("is-glance"), null, { timeout: 15000 }).catch(() => {});
      const back = await faces(page);
      ok(back.canvas === 0 && back.glance, `${w}x${h}: and Escape returns the tile to its glance with the canvas gone`);
    }
    eq(errors, [], `${w}x${h}: no page error`);
    await context.close();
  }

  {
    const { context, page, errors } = await openHome(browser, { viewport: { width: 1920, height: 1080 } });
    await page.waitForSelector("#hmNetHost canvas", { timeout: 20000 });
    await page.evaluate(() => {
      window.__adds = { cv: 0, nm: 0 };
      new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) { if (n.nodeType === 1) { window.__adds.cv += n.matches("canvas") || n.querySelector("canvas") ? 1 : 0; window.__adds.nm += n.matches(".nm") || n.querySelector(".nm") ? 1 : 0; } } }).observe(document.getElementById("hmNetHost"), { childList: true, subtree: true });
    });
    const taken = await takeRoom(page);
    await page.waitForFunction(() => document.getElementById("hmStage").dataset.fit === "l" && document.querySelector("#hmNetHost .nm") && !document.querySelector("#hmNetHost canvas"), null, { timeout: 20000 });
    await page.waitForTimeout(1200);
    const n = await page.evaluate(() => ({ adds: window.__adds, canvas: document.querySelectorAll("#hmNetHost canvas.fn-cv").length, map: document.querySelectorAll("#hmNetHost .nm").length, fits: document.querySelectorAll(".fn-stage").length }));
    eq(n.adds.nm, 1, "A PANEL TAKING ROOM BESIDE THE HOME AT 1920 RE-FLOWS IT TO THE L FIT AND REMOUNTS THE NETWORK AS THE MAP EXACTLY ONCE");
    eq([n.canvas, n.map, n.fits], [0, 1, 0], "with no second scene left behind");
    await taken.evaluate((el) => el.remove());
    await page.waitForFunction(() => document.getElementById("hmStage").dataset.fit === "xl" && document.querySelector("#hmNetHost canvas") && !document.querySelector("#hmNetHost .nm"), null, { timeout: 20000 });
    ok(true, "and giving the room back returns the scene");
    eq(errors, [], "no page error while the room changes");
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(`flows-home-net-render: ${checks} checks`);
