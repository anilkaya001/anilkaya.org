import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { ROOT, openMarket, alertsFixture, universeFixture, NAMES } from "./lib/market-fixtures.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
const TOKEN = "0123456789abcdef";
const POPOUT = "/assets/js/flows-popout.js";
const NETMAP = "/assets/js/flows-net-map.js";
const POPOUT_CSS = "/assets/css/flows-popout.css";
const ALERTS = alertsFixture({ n: 170, seed: 23 });
const BY_NAME = new Map();
let TOTAL = 0;
for (const r of ALERTS.rows) {
  if (!(r.prem > 0)) continue;
  const sided = (Number(r.askPrem) || 0) + (Number(r.bidPrem) || 0);
  if (sided > r.prem) continue;
  BY_NAME.set(r.t, (BY_NAME.get(r.t) || 0) + sided);
  TOTAL += sided;
}
const RANKED = [...BY_NAME.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
const SIZES = [[1440, 820, false], [1024, 768, false], [390, 844, true]];

const browser = await launch();

async function openNet({ viewport = { width: 1440, height: 820 }, coarse = false, alerts = ALERTS, alertsStatus = 200, universe = universeFixture(), patch = null, hash = "" } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: coarse, isMobile: coarse, reducedMotion: "reduce" });
  const html = PAGES.networkPage({ username: "test" });
  await context.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await context.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && patch[u.pathname]) {
        let src = fs.readFileSync(f, "utf8");
        for (const [from, to] of patch[u.pathname]) src = src.replaceAll(from, to);
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "rt_off", message: "off" } }) });
    if (u.pathname === "/api/flows/flowalerts") {
      if (alertsStatus !== 200) return route.fulfill({ status: alertsStatus, contentType: "application/json", body: "{}" });
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(alerts) });
    }
    if (u.pathname === "/api/flows/universe") return route.fulfill({ contentType: "application/json", body: JSON.stringify(universe) });
    if (u.pathname.startsWith("/api/flows/")) return route.fulfill({ contentType: "application/json", body: JSON.stringify({ status: "pending", rows: [] }) });
    if (u.pathname === "/peer.html") return route.fulfill({ contentType: "text/html; charset=utf-8", body: '<!doctype html><html lang="en"><title>peer</title></html>' });
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("https://example.test/flows/network/" + hash);
  return { context, page, errors };
}

function anchored(patch) {
  for (const [file, edits] of Object.entries(patch)) {
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    for (const [from] of edits) ok(src.includes(from), "the planted wrong build's anchor is in " + file + ": " + from.slice(0, 60));
  }
  return patch;
}

async function waitChips(page) {
  const found = await page.waitForSelector("#pnNetHost .nm-chip", { timeout: 20000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(400);
  return found;
}

async function shape(page) {
  return page.evaluate(() => {
    const mod = document.getElementById("pnNet").getBoundingClientRect();
    const de = document.documentElement;
    const stage = document.querySelector("#pnNetHost .nm-stage");
    const within = (el) => {
      if (!el) return true;
      const r = el.getBoundingClientRect();
      if (!r.height && !r.width) return true;
      return r.top >= mod.top - 1 && r.bottom <= mod.bottom + 1 && r.left >= mod.left - 1 && r.right <= mod.right + 1;
    };
    return {
      sh: de.scrollHeight, ih: innerHeight, sw: de.scrollWidth, iw: innerWidth,
      bottom: mod.bottom, right: mod.right, left: mod.left, h: mod.height,
      svgIn: within(document.querySelector("#pnNetHost .nm-svg")),
      legIn: within(document.querySelector("#pnNetHost .nm-legend")),
      barIn: within(document.querySelector("#pnNetHost .nm-bar")),
      stageOver: stage ? stage.scrollHeight - stage.clientHeight : 0,
      stageH: stage ? stage.clientHeight : 0,
      h1: [...document.querySelectorAll("h1")].map((x) => x.textContent.trim()),
    };
  });
}

function screenProblems(s, tag) {
  const bad = [];
  if (s.sh > s.ih + 1) bad.push(tag + ": the page scrolls (" + s.sh + " against " + s.ih + ")");
  if (s.sw > s.iw + 1) bad.push(tag + ": the page scrolls sideways (" + s.sw + " against " + s.iw + ")");
  if (s.bottom > s.ih + 1 || s.right > s.iw + 1 || s.left < -1) bad.push(tag + ": the module leaves the viewport");
  if (!s.svgIn || !s.legIn || !s.barIn) bad.push(tag + ": the map, its controls or its legend are cut by the module");
  if (s.stageOver > 1) bad.push(tag + ": the map's stage scrolls inside the module");
  if (JSON.stringify(s.h1) !== JSON.stringify(["Flow network"])) bad.push(tag + ": the page's one heading is not Flow network: " + s.h1.join(" | "));
  return bad;
}

async function forcedProblems({ patch = null } = {}) {
  const bad = [];
  const { context, page } = await openNet({ patch });
  try {
    if (!(await waitChips(page))) return ["no chip was drawn"];
    for (const scheme of ["light", "dark"]) {
      await page.emulateMedia({ forcedColors: "active", colorScheme: scheme });
      await page.waitForTimeout(200);
      const x = await page.evaluate(() => {
        const s = document.createElement("span");
        s.style.color = "CanvasText";
        document.body.append(s);
        const want = getComputedStyle(s).color;
        s.remove();
        return { want, lb: [...document.querySelectorAll("#pnNetHost .nm-lb")].map((e) => getComputedStyle(e).fill), cap: [...document.querySelectorAll("#pnNetHost .nm-cap")].map((e) => getComputedStyle(e).fill) };
      });
      if (!x.lb.length || x.lb.some((v) => v !== x.want)) bad.push(scheme + ": a chip label is not CanvasText on the pop-out");
      if (!x.cap.length || x.cap.some((v) => v !== x.want)) bad.push(scheme + ": a column heading is not CanvasText on the pop-out");
    }
  } finally {
    await context.close();
  }
  return bad;
}

async function paintProblems({ viewport, coarse = false, patch = null }) {
  const bad = [];
  const tag = viewport.width + "x" + viewport.height;
  const { context, page, errors } = await openNet({ viewport, coarse, patch });
  try {
    if (!(await waitChips(page))) { bad.push(tag + ": no chip was drawn from the fixture alerts"); return bad; }
    const m = await page.evaluate(() => {
      const host = document.getElementById("pnNetHost");
      const api = window.FlowsUI.netMap.of(host);
      const M = api ? api.model() : null;
      return { chips: host.querySelectorAll(".nm-chip").length, total: M ? M.total : null, read: (host.querySelector(".nm-read") || {}).textContent || "",
        names: M ? M.layers[2].filter((n) => n.id !== "n:~").map((n) => n.id.slice(2)) : [] };
    });
    if (m.total === null || Math.abs(m.total - TOTAL) > 1e-6 * TOTAL) bad.push(tag + ": the network's total " + m.total + " is not the fixture's sided premium " + TOTAL);
    if (!m.names.length || JSON.stringify(m.names) !== JSON.stringify(RANKED.slice(0, m.names.length))) bad.push(tag + ": the names shown are not the largest by premium, in order");
    if (!m.read.startsWith(RANKED[0])) bad.push(tag + ": the readout at rest is not the largest name, " + RANKED[0] + ": " + m.read.slice(0, 60));
    const s = await shape(page);
    bad.push(...screenProblems(s, tag));
    if (s.stageH < 120) bad.push(tag + ": the map's stage is " + s.stageH + " px tall, so the module does not fill the screen");
    if (s.h < s.ih * 0.4) bad.push(tag + ": the module is " + Math.round(s.h) + " px of a " + s.ih + " px screen");
    if (errors.length) bad.push(tag + ": page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

async function linkProblems({ patch = null } = {}) {
  const bad = [];
  const { context, page, errors } = await openNet({ patch, hash: "#l=w=" + TOKEN });
  try {
    if (!(await waitChips(page))) { bad.push("no chip was drawn"); return bad; }
    const peer = await context.newPage();
    await peer.goto("https://example.test/peer.html");
    await peer.evaluate((token) => {
      window.__got = [];
      window.__bc = new BroadcastChannel("flows-link:" + token);
      window.__bc.onmessage = (e) => window.__got.push(e.data);
    }, TOKEN);
    const T = RANKED[1];
    const U = RANKED[2];
    let landed = false;
    for (let i = 0; i < 60 && !landed; i++) {
      await peer.evaluate((t) => window.__bc.postMessage({ v: 1, id: "peer0001", s: { A: { kind: "ticker", value: t, source: "peer" } } }), T);
      await page.waitForTimeout(250);
      landed = await page.evaluate((t) => {
        const c = document.querySelector("#pnNetHost .nm-chip.is-sel");
        return Boolean(c && c.dataset.id === "n:" + t);
      }, T);
    }
    if (!landed) bad.push("a selection of " + T + " from the peer never reached the network");
    const read = await page.evaluate(() => document.querySelector("#pnNetHost .nm-read").textContent);
    if (!read.startsWith(T)) bad.push("the readout does not follow the peer's selection: " + read.slice(0, 60));
    await page.waitForTimeout(1200);
    const echoed = await peer.evaluate(() => window.__got.length);
    if (echoed) bad.push("the window sent the peer's selection back " + echoed + " time(s)");
    await page.click(`#pnNetHost .nm-chip[data-id="n:${U}"]`);
    for (let i = 0; i < 20; i++) {
      const has = await peer.evaluate((u) => window.__got.some((m) => m && m.s && m.s.A && m.s.A.value === u), U);
      if (has) break;
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(800);
    const got = await peer.evaluate(() => window.__got);
    const forU = got.filter((m) => m && m.s && m.s.A && m.s.A.kind === "ticker" && m.s.A.value === U);
    if (forU.length !== 1) bad.push("a click on " + U + " reached the peer " + forU.length + " times, not once");
    if (got.length !== forU.length) bad.push("the window sent the peer more than the click: " + JSON.stringify(got).slice(0, 200));
    if (errors.length) bad.push("page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

const STATES = [
  ["a failed read", { alertsStatus: 500 }, [/Unavailable/, /HTTP 500/], /HTTP 500/],
  ["an unpublished feed", { alerts: { status: "pending", rows: [] } }, [/Reading/, /not published/], /not published/],
  ["an empty read", { alerts: { ...ALERTS, rows: [] } }, [/Nothing flagged/, /quiet market/], /Nothing flagged/],
];

async function stateProblems({ patch = null, only = null } = {}) {
  const bad = [];
  for (const [name, opts, says, status] of STATES) {
    if (only && only !== name) continue;
    const { context, page, errors } = await openNet({ ...opts, patch });
    try {
      const seen = await page.waitForFunction((pats) => {
        const p = document.querySelector("#pnNetHost .nm .nm-empty");
        if (!p) return false;
        const t = p.textContent;
        return pats.every((s) => new RegExp(s).test(t)) ? t : false;
      }, says.map((r) => r.source), { timeout: 15000 }).then((hnd) => hnd.jsonValue()).catch(() => null);
      if (!seen) {
        const now = await page.evaluate(() => (document.getElementById("pnNetHost") || {}).textContent || "");
        bad.push(name + " does not say what it is with its reason: " + now.slice(0, 120));
        continue;
      }
      const st = await page.evaluate(() => ({ status: document.getElementById("pnStatus").textContent, chips: document.querySelectorAll("#pnNetHost .nm-chip").length }));
      if (!status.test(st.status)) bad.push(name + ": the status line does not carry the reason: " + st.status);
      if (st.chips) bad.push(name + ": chips are drawn");
      const s = await shape(page);
      if (s.sh > s.ih + 1 || s.sw > s.iw + 1) bad.push(name + ": the page scrolls");
      if (errors.length) bad.push(name + ": page errors " + errors.join(" | "));
    } finally {
      await context.close();
    }
  }
  return bad;
}

async function popProblems() {
  const bad = [];
  for (const [w, h, coarse] of [[1440, 820, false], [390, 844, true]]) {
    const tag = w + "x" + h;
    const { context, page, errors } = await openMarket(browser, { viewport: { width: w, height: h }, coarse, alerts: ALERTS });
    try {
      await page.waitForFunction(() => Boolean(window.FlowsUI && window.FlowsUI.link && typeof window.FlowsUI.link.join === "function"), null, { timeout: 15000 });
      await page.evaluate(() => { window.FlowsUI.link.join("probe", { on() {} }); });
      const loaded = await page.waitForFunction(() => typeof window.FlowsUI.link.popout === "function", null, { timeout: 15000 }).then(() => true).catch(() => false);
      if (!loaded) { bad.push(tag + ": the link body never offered popout"); continue; }
      await page.evaluate(() => {
        window.__opened = [];
        window.open = (...args) => { window.__opened.push(args.map(String)); return null; };
        window.FlowsUI.link.emit("probe", { kind: "ticker", value: "NVDA", source: "probe" });
      });
      await page.click("#mkT-network");
      const shown = await page.waitForSelector("#mkNetPop:not([hidden])", { timeout: 15000 }).then(() => true).catch(() => false);
      if (!shown) { bad.push(tag + ": the Pop out button is hidden although popout exists"); continue; }
      const box = await page.evaluate(() => {
        const b = document.getElementById("mkNetPop");
        const r = b.getBoundingClientRect();
        return { w: r.width, h: r.height, tab: b.tabIndex, inert: Boolean(b.closest("[inert]")), name: b.getAttribute("aria-label") || b.textContent };
      });
      if (box.tab < 0 || box.inert) bad.push(tag + ": the Pop out button is not keyboard reachable");
      if (!/Pop out/.test(box.name)) bad.push(tag + ": the button's name does not say Pop out");
      if (coarse && (box.w < 43.5 || box.h < 43.5)) bad.push(tag + ": the Pop out button is " + Math.round(box.w) + "x" + Math.round(box.h) + " on a coarse pointer");
      await page.focus("#mkNetPop");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
      const opened = await page.evaluate(() => window.__opened);
      if (opened.length !== 1) bad.push(tag + ": the button opened " + opened.length + " windows");
      else {
        const [url, target] = opened[0];
        if (!/^\/flows\/network\/#l=A:t=NVDA;w=[0-9a-f]{16}$/.test(url)) bad.push(tag + ": the pop-out opened " + url + ", not the Network on the current selection");
        if (target !== "_blank") bad.push(tag + ": the pop-out did not open a new window");
      }
      if (errors.length) bad.push(tag + ": page errors " + errors.join(" | "));
    } finally {
      await context.close();
    }
  }
  return bad;
}

const NAME_SECTORS = new Set(NAMES.map((n) => n[1]).filter(Boolean));

async function settle(page) {
  await page.evaluate(() => new Promise((resolve) => {
    const sig = () => [...document.querySelectorAll("#pnNetHost .nm-chip")].map((c) => { const b = c.getBoundingClientRect(); return c.dataset.id + "@" + b.left.toFixed(1) + "," + b.top.toFixed(1); }).join(";");
    let prev = null, same = 0;
    const tick = () => {
      const now = sig();
      same = now === prev ? same + 1 : 0;
      prev = now;
      if (same >= 3) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}

async function repainted(page, action) {
  await page.evaluate(() => { window.__mark = document.querySelector("#pnNetHost .nm-chip"); });
  await action();
  await page.waitForFunction(() => { const c = document.querySelector("#pnNetHost .nm-chip"); return Boolean(c) && c !== window.__mark; }, null, { timeout: 8000 });
  await settle(page);
}

async function churn(page) {
  const size = page.viewportSize();
  await repainted(page, async () => {
    const got = page.waitForResponse((r) => r.url().includes("/api/flows/flowalerts"));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await got;
  });
  await repainted(page, () => page.setViewportSize({ width: size.width - 24, height: size.height }));
  await repainted(page, () => page.setViewportSize(size));
}

const chosen = (page) => page.evaluate(() => {
  const host = document.getElementById("pnNetHost");
  const sc = window.FlowsUI.netMap.of(host).scene();
  return { id: sc ? sc.selected : null, read: (host.querySelector(".nm-read") || {}).textContent || "" };
});

async function peerOf(context, token) {
  const peer = await context.newPage();
  await peer.goto("https://example.test/peer.html");
  await peer.evaluate((t) => {
    window.__got = [];
    window.__bc = new BroadcastChannel("flows-link:" + t);
    window.__bc.onmessage = (e) => window.__got.push(e.data);
  }, token);
  return peer;
}

async function peerPick(page, peer, kind, value, want) {
  for (let i = 0; i < 60; i++) {
    await peer.evaluate((m) => window.__bc.postMessage({ v: 1, id: "peer0001", s: { A: { kind: m.kind, value: m.value, source: "peer" } } }), { kind, value });
    await page.waitForTimeout(250);
    if ((await chosen(page)).id === want) return true;
  }
  return false;
}

async function modelOf(page) {
  return page.evaluate(() => {
    const M = window.FlowsUI.netMap.of(document.getElementById("pnNetHost")).model();
    return {
      sectors: M.layers[0].filter((n) => n.id !== "s:~" && n.resid === 0).map((n) => ({ id: n.id, label: n.label, full: n.full || n.label })),
      sides: M.layers[1].map((n) => n.id),
      names: M.layers[2].filter((n) => n.id !== "n:~").map((n) => ({ id: n.id, sec: n.sec })),
      leans: M.layers[3].map((n) => n.id),
      other: M.layers[2].some((n) => n.id === "n:~"),
    };
  });
}

async function pickProblems({ patch = null, only = null } = {}) {
  const bad = [];
  const { context, page, errors } = await openNet({ patch, hash: "#l=w=" + TOKEN });
  try {
    if (!(await waitChips(page))) return ["no chip was drawn"];
    const M = await modelOf(page);
    const stays = async (tag, id) => {
      await churn(page);
      const now = await chosen(page);
      if (now.id !== id) bad.push(tag + ": the pick " + id + " became " + now.id + " after a refresh and a resize");
    };
    const click = async (id) => { if ((await chosen(page)).id !== id || id === M.names[0].id) await page.click(`#pnNetHost .nm-chip[data-id="${id}"]`); };
    const A = M.names[0].id;
    const B = M.names[1].id;
    const sect = M.sectors.find((s) => s.full !== s.label) || M.sectors[0];
    const runs = {
      A: async () => {
        await click(A);
        await click(sect.id);
        if ((await chosen(page)).id !== sect.id) bad.push("A: the sector chip click did not select it");
        await stays("A name then sector", sect.id);
        await click(A);
        await click(sect.id);
        await click(B);
        await stays("A sector then name, before any refresh", B);
      },
      B: async () => {
        await click(A);
        for (const id of [M.sides[0], M.leans[0], ...(M.other ? ["n:~"] : [])]) {
          await click(id);
          await stays("B " + id, id);
        }
      },
      C: async () => {
        const T = M.names[2].id.slice(2);
        if (!(await peerPick(page, await peerOf(context, TOKEN), "ticker", T, "n:" + T))) { bad.push("C: the peer's " + T + " never landed"); return; }
        await stays("C the peer's name alone", "n:" + T);
        await click(sect.id);
        await stays("C the reader's sector after the peer's name", sect.id);
        await click(M.sides[0]);
        await stays("C the reader's side after the peer's name", M.sides[0]);
      },
      D: async () => {
        const peer = await peerOf(context, TOKEN);
        if (!(await peerPick(page, peer, "sector", sect.full, sect.id))) { bad.push("D: the peer's sector " + sect.full + " never landed on the sector chip"); return; }
        await stays("D the peer's sector alone", sect.id);
        await click(A);
        await stays("D the reader's name after the peer's sector", A);
      },
      E: async () => {
        const peer = await peerOf(context, TOKEN);
        await click(sect.id);
        await page.waitForTimeout(900);
        const got = await peer.evaluate(() => window.__got);
        const sent = got.filter((m) => m && m.s && Object.values(m.s).some((x) => x && x.kind === "sector" && x.value === sect.full));
        if (sent.length !== 1) bad.push("E: a click on the sector chip reached the peer " + sent.length + " times, as " + JSON.stringify(got).slice(0, 160));
        if (!NAME_SECTORS.has(sect.full)) bad.push("E: the sector value " + sect.full + " is not a sector name of the feed's universe");
      },
      G: async () => {
        const peer = await peerOf(context, TOKEN);
        const shown = new Set(M.names.map((n) => n.id));
        const hidden = await page.evaluate(() => { const n = window.FlowsUI.netMap.of(document.getElementById("pnNetHost")).model().layers[2].find((x) => x.id === "n:~"); return n ? [...n.members] : []; });
        if (!hidden.length) { bad.push("G: the fixture folds no name into Other names"); return; }
        const T = hidden[0];
        if (shown.has("n:" + T)) { bad.push("G: " + T + " already has a chip"); return; }
        await peer.evaluate((v) => window.__bc.postMessage({ v: 1, id: "peer0001", s: { A: { kind: "ticker", value: v, source: "peer" } } }), T);
        await page.waitForFunction((v) => JSON.stringify(window.FlowsUI.link.describe()).includes(v), T, { timeout: 8000 }).catch(() => bad.push("G: the peer's pick never reached the page"));
        await settle(page);
        await click(B);
        await stays("G the reader's name after a peer's name with no chip", B);
        const size = page.viewportSize();
        await repainted(page, () => page.setViewportSize({ width: size.width, height: size.height + 520 }));
        await page.waitForSelector(`#pnNetHost .nm-chip[data-id="n:${T}"]`, { timeout: 8000 }).catch(() => bad.push("G: " + T + " never got a chip on the taller screen"));
        await settle(page);
        if ((await chosen(page)).id !== B) bad.push("G: a peer's name with no chip, drawn later, took the selection from the reader's " + B + ": " + (await chosen(page)).id);
      },
      F: async () => {
        const peer = await peerOf(context, TOKEN);
        const before = (await chosen(page)).id;
        for (let i = 0; i < 6; i++) { await peer.evaluate(() => window.__bc.postMessage({ v: 1, id: "peer0001", s: { A: { kind: "ticker", value: "ZZZQ", source: "peer" } } })); await page.waitForTimeout(200); }
        if ((await chosen(page)).id !== before) bad.push("F: a peer name that has no chip moved the selection");
        await churn(page);
        if ((await chosen(page)).id !== before) bad.push("F: a refresh moved the selection for a peer name with no chip");
        await click(B);
        await stays("F the reader's name after an unknown peer name", B);
      },
    };
    for (const [k, run] of Object.entries(runs)) if (!only || only === k) await run();
    if (errors.length) bad.push("page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

async function wordingProblems({ patch = null } = {}) {
  const bad = [];
  const { context, page, errors } = await openNet({ patch });
  try {
    if (!(await waitChips(page))) return ["no chip was drawn"];
    const M = await modelOf(page);
    const odd = M.names.filter((n) => n.sec && NAME_SECTORS.has(((NAMES.find((x) => x[0] === n.id.slice(2)) || [])[1]) || "") && n.sec !== (NAMES.find((x) => x[0] === n.id.slice(2)) || [])[1]);
    if (!odd.length) bad.push("the fixture has no name whose sector wording differs between the model and the feed");
    for (const n of M.names) {
      const raw = (NAMES.find((x) => x[0] === n.id.slice(2)) || [])[1];
      if (!raw || !NAME_SECTORS.has(raw)) continue;
      await page.click(`#pnNetHost .nm-chip[data-id="${n.id}"]`);
      const t = await page.evaluate((id) => ({ read: document.querySelector("#pnNetHost .nm-read").textContent, title: document.querySelector(`#pnNetHost .nm-chip[data-id="${id}"] title`).textContent, sec: [...document.querySelectorAll("#pnNetHost .nm-chip.l0 title")].map((x) => x.textContent) }), n.id);
      const tk = n.id.slice(2);
      if (!t.read.startsWith(tk + " (" + raw + ")")) bad.push(tk + ": the readout names its sector other than as the feed does, " + raw + ": " + t.read.slice(0, 70));
      if (/ of [^(]*\(\$/.test(t.read) && !t.read.includes("% of " + raw + " (")) bad.push(tk + ": the readout's share of its sector uses other words than " + raw + ": " + t.read.slice(0, 120));
      if (!t.title.includes(" (" + raw + "):")) bad.push(tk + ": the chip's title names its sector other than as the feed does: " + t.title);
      if (!t.sec.some((s) => s.startsWith(raw + ":"))) bad.push(tk + ": no sector chip is titled " + raw + ", so the words differ from the chip: " + t.sec.join(" | "));
    }
    if (errors.length) bad.push("page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

const PICK_MUTANTS = [
  ["a reader's pick leaves a peer's pending name in force", { [POPOUT]: [["function check() {\n      want = null;\n", "function check() {\n"]] }, "G"],
  ["a received name is never cleared, so a refresh brings it back", { [POPOUT]: [["      want = null;\n", ""]] }, "C"],
  ["the reader's own name pick is recorded and re-asserted", { [POPOUT]: [["function check() {\n      want = null;\n", "function check() {\n"], ["const value = id.slice(2);\n", "const value = id.slice(2);\n        want = { kind: \"ticker\", value };\n"]] }, "A"],
  ["the reader's own sector pick is recorded and re-asserted", { [POPOUT]: [["function check() {\n      want = null;\n", "function check() {\n"], ["if (!value) return;\n", "if (!value) return;\n        want = { kind: \"sector\", value };\n"]] }, "A"],
  ["a sector is looked up in the side layer when the reader picks it", { [POPOUT]: [["const n = (layerOf(0) || []).find((x) => x.id === id);", "const n = (layerOf(1) || []).find((x) => x.id === id);"]] }, "E"],
  ["a peer's sector is looked up in the side layer", { [POPOUT]: [["want.kind === \"ticker\" ? 2 : 0", "want.kind === \"ticker\" ? 2 : 1"]] }, "D"],
];

const WORD_MUTANTS = [
  ["the readout title names the sector in the model's words", { [NETMAP]: [["title: (n.full || n.label) + (n.sec ? \" (\" + secWord(M, n.sec, n.secFull) + \")\" : \"\"),", "title: (n.full || n.label) + (n.sec ? \" (\" + n.sec + \")\" : \"\"),"]] }],
  ["the readout's share of the sector names it in the model's words", { [NETMAP]: [["secWord(M, sec.label) + \" (\" + money(sec.v)", "sec.label + \" (\" + money(sec.v)"]] }],
  ["the chip's title names the sector in the model's words", { [NETMAP]: [["(d.sec ? \" (\" + secWord(M, d.sec, d.secFull) + \")\" : \"\") + \": \"", "(d.sec ? \" (\" + d.sec + \")\" : \"\") + \": \""]] }],
];

const MUTANTS = [
  ["the chip labels and headings are not forced to the text colour", () => forcedProblems({ patch: anchored({ "/assets/css/flows-net-map.css": [[".nm-lb, .nm-fg, .nm-cap { fill: CanvasText; }", ""]] }) })],
  ["a received selection is sent back to the peer", () => linkProblems({ patch: anchored({ [POPOUT]: [["want = { kind: s.kind, value: s.value };", "want = { kind: s.kind, value: s.value }; L.emit(OWNER, { kind: s.kind, value: s.value, source: \"network\" });"]] }) })],
  ["a failed alerts read is swallowed", () => stateProblems({ only: "a failed read", patch: anchored({ [POPOUT]: [[".catch((error) => ALERTS.emit(null, {", ".catch((error) => error || ALERTS.emit(null, {"]] }) })],
  ["the module overruns the screen", () => paintProblems({ viewport: { width: 1440, height: 820 }, patch: anchored({ [POPOUT_CSS]: [["height: 100dvh;", "height: 140dvh;"]] }) })],
];

try {
  for (const [w, h, coarse] of SIZES) {
    eq(await paintProblems({ viewport: { width: w, height: h }, coarse }), [], `${w}x${h}: THE NETWORK PAINTS FROM THE FIXTURE ALERTS ON ONE SCREEN, NO PAGE SCROLL AND NOTHING CLIPPED`);
  }
  eq(await forcedProblems(), [], "UNDER FORCED COLOURS, LIGHT AND DARK, THE POP-OUT'S CHIP LABELS AND COLUMN HEADINGS ARE CanvasText");
  eq(await linkProblems(), [], "A SELECTION FROM A BROADCASTCHANNEL PEER APPEARS ONCE WITH NO ECHO, AND A CHIP CHOSEN HERE REACHES THE PEER ONCE");
  eq(await pickProblems(), [], "A READER'S PICK OF A SECTOR, SIDE, LEAN, EXPIRY OR OTHER CHIP STAYS THROUGH A REFRESH AND A RESIZE; A PEER'S PICK LANDS ONCE AND THE READER'S OWN PICK IS NEVER UNDONE; A SECTOR CLICK REACHES THE PEER ONCE BY ITS FEED NAME");
  eq(await wordingProblems(), [], "THE READOUT AND THE CHIP TITLE NAME A NAME'S SECTOR WITH THE SAME WORDS AS THE SECTOR CHIP AND THE FEED");
  eq(await stateProblems(), [], "A FAILED, AN UNPUBLISHED AND AN EMPTY FEED EACH SAY WHAT THEY ARE WITH THEIR REASON");
  eq(await popProblems(), [], "THE MARKET NETWORK'S POP OUT BUTTON OPENS /flows/network/ ON THE CURRENT SELECTION, FROM THE KEYBOARD, 44 PX ON A COARSE POINTER");
  for (const [name, patch, scene] of PICK_MUTANTS) ok((await pickProblems({ patch: anchored(patch), only: scene })).length > 0, `PLANTED WRONG BUILD FAILS ITS SCENARIO ${scene}: ${name}`);
  for (const [name, patch] of WORD_MUTANTS) ok((await wordingProblems({ patch: anchored(patch) })).length > 0, `PLANTED WRONG BUILD FAILS THE SECTOR WORDING: ${name}`);
  for (const [name, run] of MUTANTS) ok((await run()).length > 0, `PLANTED WRONG BUILD FAILS: ${name}`);
} finally {
  await browser.close();
}

console.log(`flows-popout-render: ${checks} checks, the Network pop-out painted at 1440x820, 1024x768 and 390x844, linked to a peer window without echo, a reader's picks kept through refreshes, one wording for each sector, its three feed states, the Market button, and ${MUTANTS.length + PICK_MUTANTS.length + WORD_MUTANTS.length} planted wrong builds`);

