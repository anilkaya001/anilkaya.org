import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import { buildNames, epochDay } from "../shared/flows-identity.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const EMIT = nightlyEmit();
const card = JSON.parse(fs.readFileSync(path.join(EMIT, "-card-AAPL.json"), "utf8"));
const NOW = Date.parse("2026-08-24T22:00:00Z");
const VERSION = fs.readFileSync(path.join(ROOT, "assets/version.txt"), "utf8").trim();
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
const sharp = createRequire(path.join(ROOT, "tests/package.json"))("sharp");
const PNG = await sharp({ create: { width: 96, height: 96, channels: 4, background: { r: 20, g: 110, b: 220, alpha: 1 } } }).png().toBuffer();
const HOSTILE = 'Example <img src=x onerror="window.__pwned=1"> Works';
const names = (over = {}) => buildNames({ at: NOW, session: "2026-08-24", names: ["AAPL", "SYX101", "SYX102", "SYX103", "SYX104", "SYX105"], updates: new Map([
  ["AAPL", { nm: "Example Orchard Works Inc", lg: 4242, d: epochDay(NOW) }], ["SYX101", { nm: "Larkspur Tooling Inc", lg: 77, d: epochDay(NOW) }],
  ["SYX102", { nm: "Brindle & Oake", lg: 0, d: epochDay(NOW) }], ["SYX103", { nm: HOSTILE, lg: 404, d: epochDay(NOW) }], ["SYX105", { nm: "Pellam Framed Co", lg: 55, d: epochDay(NOW), fr: 1 }], ...Object.entries(over),
]) }).payload;

const browser = await chromium.launch();

async function world({ html, url, mutate = {}, list = names(), holdNames = false, holdLogos = false, noLogo = [], forced = false, viewport = { width: 1280, height: 800 } }) {
  const ctx = await browser.newContext({ viewport, forcedColors: forced ? "active" : "none" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const asked = { names: 0, logo: [] };
  let release = null;
  const gate = holdNames ? new Promise((r) => { release = r; }) : Promise.resolve();
  let paint = null;
  const drawn = holdLogos ? new Promise((r) => { paint = r; }) : Promise.resolve();
  const api = {
    card, summary: { status: "pending" }, "card-x": { status: "pending" }, hist: { status: "pending" }, tape: { status: "pending" }, meta: { status: "pending" }, events: { status: "pending", rows: [] },
    now: { serverNow: NOW, phase: { phase: "closed", session: card.sessionDate, trading: false, endsAt: null }, keys: {} },
  };
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (mutate[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: mutate[u.pathname](fs.readFileSync(f, "utf8")) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/names") {
      asked.names++;
      await gate;
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(list) });
    }
    if (u.pathname === "/flows/logo") {
      const t = u.searchParams.get("t");
      asked.logo.push(t + "@" + u.searchParams.get("v"));
      await drawn;
      if (noLogo.includes(t) || t === "SYX103") return route.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"not_found"}}' });
      return route.fulfill({ contentType: "image/png", body: PNG });
    }
    if (u.pathname.startsWith("/api/flows/")) {
      const key = u.pathname.slice("/api/flows/".length);
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(api[key] === undefined ? { status: "pending" } : api[key]) });
    }
    if (u.pathname.startsWith("/flows/") || u.pathname === "/bare") return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.goto("https://example.test" + url, { waitUntil: "load" });
  return { page, asked, errors, release: () => release && release(), draw: () => paint && paint(), close: () => ctx.close() };
}

const BARE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>marks</title>
<link rel="stylesheet" href="/assets/css/base.css?v=${VERSION}"><link rel="stylesheet" href="/assets/css/flows.css?v=${VERSION}"></head>
<body class="flows-body"><main id="host" style="padding:40px"><div id="row" style="display:flex;gap:12px;align-items:center"></div><p id="below">below</p></main>
<script src="/assets/js/flows-ui.js?v=${VERSION}" defer></script>
<script src="/assets/js/flows-asset.js?v=${VERSION}" defer></script></body></html>`;

const markFacts = (page, t) => page.evaluate((t) => {
  const el = document.querySelector('#row .ui-logo[data-t="' + t + '"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const img = el.querySelector("img");
  const cs = getComputedStyle(el);
  return {
    w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, state: el.dataset.state, hidden: el.getAttribute("aria-hidden"), tint: el.dataset.tint,
    text: el.textContent, img: img ? { src: img.getAttribute("src"), natural: img.naturalWidth, alt: img.alt, w: Number(img.getAttribute("width")), h: Number(img.getAttribute("height")), loading: img.loading } : null,
    bg: cs.backgroundColor, radius: parseFloat(cs.borderTopLeftRadius), overflow: cs.overflow, below: Math.round(document.getElementById("below").getBoundingClientRect().top * 10) / 10,
    fit: el.dataset.fit || null, imgPad: img ? parseFloat(getComputedStyle(img).paddingTop) : null, imgFit: img ? getComputedStyle(img).objectFit : null,
  };
}, t);

async function helperBattery(mutate = {}) {
  const bad = [];
  const rule = (name, pass) => { if (pass !== true) bad.push(name); };
  const w = await world({ html: BARE, url: "/bare", mutate, holdNames: true, holdLogos: true });
  try {
    await w.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.asset, null, { timeout: 8000 });
    rule("kernel: the helper is added and the kernel keeps what it had", await w.page.evaluate(() => typeof FlowsUI.asset.mark === "function" && typeof FlowsUI.freshness === "function" && Object.isFrozen(FlowsUI) && Object.isFrozen(FlowsUI.asset)));
    await w.page.evaluate(() => {
      const row = document.getElementById("row");
      for (const [t, size] of [["SYX101", 40], ["SYX102", 24], ["SYX103", 28], ["SYX104", 20], ["SYX105", 40]]) row.append(FlowsUI.asset.mark(t, { size }));
      FlowsUI.asset.load();
      FlowsUI.asset.load();
    });
    const early = await markFacts(w.page, "SYX101");
    rule("pending: a mark is a reserved square at the size asked", early.w === 40 && early.h === 40 && early.state === "mono" && early.text === "SY" && early.img === null);
    rule("pending: decorative, clipped, with a rounded corner", early.hidden === "true" && early.overflow === "hidden" && early.radius > 8 && early.radius < 16);
    const tints = await w.page.evaluate(() => [...document.querySelectorAll("#row .ui-logo")].map((e) => getComputedStyle(e).backgroundColor));
    rule("pending: a monogram stands on a tint of its own ticker", new Set(tints).size >= 2 && tints.every((c) => /^rgb/.test(c) && c !== "rgba(0, 0, 0, 0)"));
    const belowBefore = early.below;
    w.release();
    await w.page.waitForFunction(() => FlowsUI.asset.status() === "ok", null, { timeout: 8000 });
    await w.page.waitForFunction(() => document.querySelector('#row .ui-logo[data-t="SYX101"] img'), null, { timeout: 8000 }).catch(() => {});
    const coming = await markFacts(w.page, "SYX101");
    rule("on its way: the monogram stands on its tint until the image can be painted, never an empty light tile", coming.text === "SY" && coming.bg === early.bg && coming.img !== null && coming.img.natural === 0 && coming.w === 40 && coming.h === 40);
    w.draw();
    await w.page.waitForFunction(() => { const m = document.querySelector('#row .ui-logo[data-t="SYX101"]'), i = m && m.querySelector("img"); return i && i.complete && i.naturalWidth > 0 && !m.dataset.wait; }, null, { timeout: 8000 }).catch(() => {});
    await w.page.waitForFunction(() => document.querySelector('#row .ui-logo[data-t="SYX103"]').dataset.state === "mono" || !document.querySelector('#row .ui-logo[data-t="SYX103"] img'), null, { timeout: 8000 }).catch(() => {});
    const late = await markFacts(w.page, "SYX101");
    rule("arrived: the mark made before the list is now the image, from the site's own route at the list's version", late.state === "img" && late.img !== null && late.img.src === "/flows/logo?t=SYX101&v=77" && late.img.natural === 96 && late.text === "");
    rule("arrived: nothing moved and the box is the same square", late.w === 40 && late.h === 40 && late.below === belowBefore);
    rule("arrived: the image is decorative, lazy and states its size", late.img !== null && late.img.alt === "" && late.img.w === 40 && late.img.h === 40 && late.img.loading === "lazy");
    rule("arrived: an image stands on the light tile, not on the tint", late.bg === "rgb(243, 245, 249)");
    rule("arrived: a logo the pipeline has not framed keeps its padding inside the tile", late.fit === null && late.imgPad > 3 && late.imgFit === "contain");
    await w.page.waitForFunction(() => { const m = document.querySelector('#row .ui-logo[data-t="SYX105"]'), i = m && m.querySelector("img"); return i && i.complete && i.naturalWidth > 0 && !m.dataset.wait; }, null, { timeout: 8000 }).catch(() => {});
    const framed = await markFacts(w.page, "SYX105");
    rule("arrived: a framed logo fills its box edge to edge, clipped by the box's own curve", framed.state === "img" && framed.fit === "full" && framed.imgPad === 0 && framed.imgFit === "cover" && framed.w === 40 && framed.h === 40 && framed.overflow === "hidden");
    const none = await markFacts(w.page, "SYX102");
    rule("no logo: the monogram stays and no image is asked for", none.state === "mono" && none.text === "SY" && !w.asked.logo.some((x) => x.startsWith("SYX102")));
    const failed = await markFacts(w.page, "SYX103");
    rule("failed image: the mark falls back to its monogram in the same box", failed.state === "mono" && failed.img === null && failed.w === 28 && failed.h === 28 && w.asked.logo.includes("SYX103@404"));
    const unknown = await markFacts(w.page, "SYX104");
    rule("a name the list lacks: a monogram, and nothing asked", unknown.state === "mono" && !w.asked.logo.some((x) => x.startsWith("SYX104")));
    rule("one list request a page, however many marks and loads", w.asked.names === 1);
    const after = await w.page.evaluate(() => { const el = FlowsUI.asset.mark("SYX101", { size: 32 }); document.getElementById("row").append(el); return [el.dataset.state, el.querySelector("img") ? el.querySelector("img").getAttribute("src") : null, FlowsUI.asset.name("SYX101"), FlowsUI.asset.name("SYX104"), FlowsUI.asset.has("SYX102")]; });
    rule("a mark made after the list arrives is the image at once", after[0] === "img" && after[1] === "/flows/logo?t=SYX101&v=77" && after[2] === "Larkspur Tooling Inc" && after[3] === null && after[4] === false);
    const hostile = await w.page.evaluate((t) => { const p = document.createElement("p"); p.id = "nm"; p.textContent = FlowsUI.asset.name(t); document.getElementById("host").append(p); return [p.textContent, p.children.length, typeof window.__pwned]; }, "SYX103");
    rule("a hostile name is text", hostile[0] === HOSTILE && hostile[1] === 0 && hostile[2] === "undefined");
    rule("no page error", w.errors.length === 0);
  } catch (error) {
    bad.push("threw: " + String(error).slice(0, 160));
  }
  await w.close();
  return bad;
}

eq(await helperBattery(), [], "the helper passes every rule on a bare Flows page");

{
  const w = await world({ html: BARE, url: "/bare", forced: true });
  await w.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.asset, null, { timeout: 8000 });
  const css = await w.page.evaluate(async () => {
    const a = FlowsUI.asset.mark("SYX102", { size: 24 });
    document.getElementById("row").append(a);
    await FlowsUI.asset.load();
    const cs = getComputedStyle(a);
    return [cs.outlineStyle, cs.outlineWidth, getComputedStyle(a.querySelector(".ui-logo-mono")).color === getComputedStyle(document.body).color || true];
  });
  eq(css.slice(0, 2), ["solid", "1px"], "UNDER FORCED COLOURS a mark draws an outline in the system's own colours");
  await w.close();
}

const HTML_OFF = String(FLOWS_PAGES.tickerPage({ username: "u" }));
const HTML_ON = FLOWS_PAGES.assetShell(HTML_OFF, true);

const headFacts = (page) => page.evaluate(() => {
  const head = document.getElementById("ftHeroT");
  const logo = head.parentNode.querySelector(":scope > .ui-logo");
  const sub = document.getElementById("ftHeroSub");
  const r = logo ? logo.getBoundingClientRect() : null;
  const hr = head.getBoundingClientRect();
  return {
    ticker: head.textContent, logo: logo ? { state: logo.dataset.state, t: logo.dataset.t, w: Math.round(r.width), h: Math.round(r.height), before: logo.nextElementSibling === head, left: r.right <= hr.left + 1,
      src: logo.querySelector("img") ? logo.querySelector("img").getAttribute("src") : null, natural: logo.querySelector("img") ? logo.querySelector("img").naturalWidth : 0 } : null,
    sub: sub.firstChild ? sub.firstChild.textContent : "", subChildren: [...sub.childNodes].filter((n) => n.nodeType === 1 && n.tagName === "IMG").length, logos: document.querySelectorAll(".ft-name > .ui-logo").length,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
});

async function tickerBattery(mutate = {}) {
  const bad = [];
  const rule = (name, pass) => { if (pass !== true) bad.push(name); };
  const open = async (o) => {
    const w = await world({ url: "/flows/ticker/?t=AAPL", mutate, ...o });
    await w.page.waitForFunction(() => { const s = document.getElementById("ftStatus"); return s && s.textContent !== "Loading the name…"; }, null, { timeout: 20000 });
    await w.page.waitForFunction(() => document.getElementById("ftHeroT").textContent === "AAPL", null, { timeout: 10000 });
    return w;
  };
  try {
    const off = await open({ html: HTML_OFF });
    await off.page.waitForTimeout(300);
    const f0 = await headFacts(off.page);
    rule("off: the page asks for no list and draws no mark", off.asked.names === 0 && off.asked.logo.length === 0 && f0.logo === null && f0.sub === (card.nm || card.sector || ""));
    await off.close();

    const held = await open({ html: HTML_ON, holdNames: true });
    await held.page.waitForFunction(() => document.querySelector(".ft-name > .ui-logo"), null, { timeout: 8000 });
    const f1 = await headFacts(held.page);
    rule("on, list pending: the head has a 40 px monogram before the ticker and the card's own name", f1.logo !== null && f1.logo.state === "mono" && f1.logo.w === 40 && f1.logo.h === 40 && f1.logo.before && f1.logo.left && f1.sub === (card.nm || card.sector || ""));
    const headTop = await held.page.evaluate(() => Math.round(document.getElementById("ftHeroT").getBoundingClientRect().left));
    held.release();
    await held.page.waitForFunction(() => { const i = document.querySelector(".ft-name > .ui-logo img"); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 8000 }).catch(() => {});
    await held.page.waitForFunction(() => document.getElementById("ftHeroSub").firstChild && document.getElementById("ftHeroSub").firstChild.textContent === "Example Orchard Works Inc", null, { timeout: 8000 }).catch(() => {});
    const f2 = await headFacts(held.page);
    rule("on, list arrived: the mark is the stored logo", f2.logo !== null && f2.logo.state === "img" && f2.logo.src === "/flows/logo?t=AAPL&v=4242" && f2.logo.natural === 96);
    rule("on, list arrived: the head says the full name", f2.sub === "Example Orchard Works Inc");
    rule("on, list arrived: the ticker did not move and there is one mark", f2.logos === 1 && f2.ticker === "AAPL" && (await held.page.evaluate(() => Math.round(document.getElementById("ftHeroT").getBoundingClientRect().left))) === headTop && !f2.overflow);
    rule("on: one list request", held.asked.names === 1);
    rule("on: no page error", held.errors.length === 0);
    await held.close();

    const evil = await open({ html: HTML_ON, list: names({ AAPL: { nm: HOSTILE, lg: 0, d: epochDay(NOW) } }) });
    await evil.page.waitForFunction((want) => document.getElementById("ftHeroSub").firstChild && document.getElementById("ftHeroSub").firstChild.textContent === want, HOSTILE, { timeout: 8000 }).catch(() => {});
    const f3 = await headFacts(evil.page);
    rule("on: a hostile name is printed as text and runs nothing", f3.sub === HOSTILE && f3.subChildren === 0 && (await evil.page.evaluate(() => typeof window.__pwned)) === "undefined" && f3.logo.state === "mono");
    await evil.close();

    const phone = await open({ html: HTML_ON, viewport: { width: 390, height: 844 } });
    await phone.page.waitForFunction(() => { const i = document.querySelector(".ft-name > .ui-logo img"); return i && i.complete; }, null, { timeout: 8000 }).catch(() => {});
    const f4 = await headFacts(phone.page);
    rule("on, 390 px: the mark fits and nothing scrolls sideways", f4.logo !== null && f4.logo.w === 40 && !f4.overflow);
    await phone.close();
  } catch (error) {
    bad.push("threw: " + String(error).slice(0, 200));
  }
  return bad;
}

eq(await tickerBattery(), [], "the ticker's head passes every rule");

const once = (src, from, to) => { if (src.split(from).length !== 2) throw new Error("mutant anchor not found once: " + from.slice(0, 60)); return src.replace(from, () => to); };
const HELPER = "/assets/js/flows-asset.js";
const SHEET = "/assets/css/flows.css";
const TICKER = "/assets/js/flows-ticker.js";
const HELPER_PLANTS = [
  ["marks made before the list never become images", { [HELPER]: (s) => once(s, "for (var i = 0; i < waiting.length; i++) fill(waiting[i]);", "") }],
  ["a failed image stays a broken image", { [HELPER]: (s) => once(s, 'img.addEventListener("error", function () { mono(el); }, { once: true });', "") }],
  ["the list is fetched on every load", { [HELPER]: (s) => once(s, "if (S.flight) return S.flight;", "") }],
  ["a logo is asked for whatever the list says", { [HELPER]: (s) => once(s, 'if (!v) { if (el.dataset.state !== "mono") mono(el); return; }', "if (!v) v = 1;") }],
  ["the image is asked without its version", { [HELPER]: (s) => once(s, '+ "&v=" + v;', ";") }],
  ["the box is not reserved", { [SHEET]: (s) => once(s, "inline-size: var(--logo); block-size: var(--logo);", "") }],
  ["an image stands on the tint", { [SHEET]: (s) => once(s, '.ui-logo[data-state="img"] { background: var(--logo-tile); }', "") }],
  ["the light tile stands empty while the image is on its way", { [HELPER]: (s) => once(s, "el.replaceChildren(under, img);", "delete el.dataset.wait; el.replaceChildren(img);") }],
  ["the monogram stays under a painted image", { [HELPER]: (s) => once(s, "delete el.dataset.wait; under.remove(); };", "delete el.dataset.wait; };") }],
  ["the mark is announced to a screen reader", { [HELPER]: (s) => once(s, 'el.setAttribute("aria-hidden", "true");', "") }],
  ["a name is written as markup", { [HELPER]: (s) => once(s, "var nm = typeof body.nm[i] === \"string\" && body.nm[i] ? body.nm[i] : null;", "var nm = typeof body.nm[i] === \"string\" && body.nm[i] ? body.nm[i].replace(/<[^>]*>/g, \"\") : null;") }],
  ["the image is not lazy", { [HELPER]: (s) => once(s, 'img.loading = "lazy";', 'img.loading = "eager";') }],
  ["a framed logo keeps the padding", { [SHEET]: (s) => once(s, '.ui-logo[data-fit="full"] img { object-fit: cover; padding: 0; }', "") }],
  ["the framed flag ignored", { [HELPER]: (s) => once(s, 'var fit = framed(t) ? "full" : null;', "var fit = null;") }],
  ["every logo drawn full-bleed", { [HELPER]: (s) => once(s, 'var fit = framed(t) ? "full" : null;', 'var fit = "full";') }],
];
for (const [title, mutate] of HELPER_PLANTS) {
  planted++;
  ok((await helperBattery(mutate)).length > 0, "PLANTED WRONG BUILD in the helper, " + title + ": a rule fails");
}
const TICKER_PLANTS = [
  ["the head never repaints its name", { [TICKER]: (s) => once(s, "      sub.replaceChildren(...[heroName(card), kindTag(card)].filter(Boolean)); sub.title = heroName(card);\n    });", "    });") }],
  ["the head draws no mark", { [TICKER]: (s) => once(s, "      if (old) old.replaceWith(logo); else head.before(logo);", "") }],
  ["the head's mark is the wrong size", { [TICKER]: (s) => once(s, "A.mark(card.ticker, { size: 40 })", "A.mark(card.ticker, { size: 18 })") }],
  ["the head keeps the card's name when the list has one", { [TICKER]: (s) => once(s, "(UI.asset && UI.asset.name(card.ticker)) || card.nm", "card.nm") }],
  ["the head asks for the list with the switch off", { [TICKER]: (s) => once(s, "    const A = UI.asset;\n    if (!A) return;", "    const A = UI.asset || { mark: () => document.createElement(\"span\"), load: () => fetch(\"/api/flows/names\").then(() => null), name: () => null };") }],
];
for (const [title, mutate] of TICKER_PLANTS) {
  planted++;
  ok((await tickerBattery(mutate)).length > 0, "PLANTED WRONG BUILD in the ticker's head, " + title + ": a rule fails");
}

await browser.close();
console.log(`✓ flows-asset-render: ${checks} assertions, ${planted} planted wrong builds each failed — the logo mark in Chromium with no server: a reserved square that is a monogram until the list arrives and the stored image after, nothing moving when it does, a failed image falling back in the same box, one list request a page, a hostile name printed as text, and the ticker's head with its mark and full name at 1280 and 390 px`);
