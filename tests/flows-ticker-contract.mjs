import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import * as NEURON from "../shared/flows-neuron.js";
import { screenReading } from "../shared/flows-neuron-screen.js";
import { briefAge } from "../shared/flows-ask.js";
import { DEALER_CLAUSE } from "../shared/flows-reading.js";
import { earningsHistory } from "../shared/flows-catalysts.js";
import { cardXPayload } from "../scripts/flows-legs/card-x.mjs";
import { TICKER_PANELS, TICKER_PANEL_KEYS, SENTINEL_KEYS } from "../shared/flows-panels.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { nightlySource, slice } from "./lib/source-scan.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const clone = (x) => JSON.parse(JSON.stringify(x));
const bare = (card) => { const { engine, ...rest } = clone(card); return rest; };

const EMIT_DIR = nightlyEmit();
const emitted = (name) => { const f = path.join(EMIT_DIR, name); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const cards = fs.readdirSync(EMIT_DIR).filter((f) => /^-card-[A-Z][A-Z0-9.\-]*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(EMIT_DIR, f), "utf8")));
ok(cards.length >= 5, `the emitter produced ${cards.length} cards to test against`);

const withChain = cards.filter((c) => c.depth !== "index" && c.depth !== "fund" && TICKER_PANEL_KEYS.every((k) => c.panels && c.panels[k]) &&
  ["ivSurface", "skewTerm", "topContracts", "aggressor"].every((k) => c.panels[k].status === "ok"));
ok(withChain.length > 0, `at least one emitted card carries all four chain panels (${withChain.length} do)`);
const engineCards = cards.filter((c) => c.engine && Array.isArray(c.engine.structures) && c.engine.structures.length >= 2 && Array.isArray(c.engine.expiries) && c.engine.expiries.length);
ok(engineCards.length > 0, `at least one emitted card carries a priced engine block (${engineCards.length} do)`);
const full = engineCards.find((c) => withChain.includes(c)) || engineCards[0];
const cardXOf = (t) => emitted("-card-x-" + t + ".json");
const histOf = (t) => emitted("-hist-" + t + ".json");
ok(cardXOf(full.ticker), `the emitter wrote the card-x companion for ${full.ticker}`);
ok(histOf(full.ticker), `and the one-year history for ${full.ticker}`);

const TICKER_SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-ticker.js"), "utf8");
const TICKER_CSS = fs.readFileSync(path.join(ROOT, "assets/css/flows-ticker.css"), "utf8");
const FLOWS_CSS = fs.readFileSync(path.join(ROOT, "assets/css/flows.css"), "utf8");
const UI_SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-ui.js"), "utf8");
const VERSION = fs.readFileSync(path.join(ROOT, "assets/version.txt"), "utf8").trim();

function neuronFor(card) {
  const age = briefAge({ sessionDate: card.sessionDate }, new Date(Date.parse(card.generatedAt || card.sessionDate + "T21:00:00Z") + 3600e3));
  const ctx = NEURON.buildContext(card, { expectedSession: age.expected });
  if (!ctx.coverage || !ctx.coverage.read) return { status: "quiet", scope: card.ticker, summary: null, ideas: [], context: NEURON.publicContext(ctx) };
  const st = NEURON.stateIdea(ctx);
  return { status: "ok", scope: card.ticker, summary: NEURON.deterministicSummary(ctx), ideas: NEURON.vetIdeas(st ? [st] : [], ctx).ideas,
    context: NEURON.publicContext(ctx), llm: false, model: null, guard: null, generatedAt: card.generatedAt || null, provenance: null };
}

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const PAGE_HTML = FLOWS_PAGES.tickerPage({ username: "test" });
const WEEKS_LATER = 47 * 864e5;

const after = (...want) => async (trace) => { for (let i = 0; i < 400 && !want.every(([k, ph]) => trace.some((x) => x[0] === k && x[1] === ph)); i++) await new Promise((r) => setTimeout(r, 25)); };
async function mount(page, card, o = {}) {
  const ticker = o.ticker === undefined ? card && card.ticker : o.ticker;
  const api = {
    card: card === null ? { ticker, status: "pending" } : card,
    summary: o.neuron !== undefined ? o.neuron : card ? neuronFor(card) : { status: "pending" },
    "card-x": o.cardX !== undefined ? o.cardX : card ? cardXOf(card.ticker) || { status: "pending" } : { status: "pending" },
    hist: o.hist !== undefined ? o.hist : card ? histOf(card.ticker) || { status: "pending" } : { status: "pending" },
    tape: o.tape || { status: "pending" },
    meta: o.meta || { status: "pending" },
    events: o.events || { status: "pending", rows: [] },
    roster: o.roster || { status: "pending" },
    names: o.names,
    universe: o.universe,
    now: o.now || { serverNow: Date.parse("2026-08-24T22:00:00Z"), phase: { phase: "closed", session: card ? card.sessionDate : "2026-08-24", trading: false, endsAt: null }, keys: {} },
  };
  const requested = [];
  page._requested = requested;
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      const edits = o.patch && o.patch[path.basename(f)];
      if (edits) {
        let src = fs.readFileSync(f, "utf8");
        for (const [from, to] of edits) { assert.ok(src.includes(from), `the planted build targets text that exists in ${path.basename(f)}: ${from.slice(0, 60)}`); src = src.replace(from, to); }
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/flows/")) {
      const key = u.pathname.slice("/api/flows/".length);
      requested.push(key + u.search);
      if (o.trace) o.trace.push([key, "asked", performance.now()]);
      if (o.delay && o.delay[key]) await o.delay[key](o.trace);
      let body = key === "board" ? (o.boards && o.boards[u.searchParams.get("side")]) || { status: "pending", rows: [] } : api[key];
      let headers = o.headers && o.headers[key];
      if (typeof body === "function") ({ body, headers } = body(requested.filter((k) => k.split("?")[0] === key).length));
      if (body === undefined) body = { status: "pending" };
      if (o.trace) o.trace.push([key, "answered", performance.now()]);
      return route.fulfill({ status: (o.codes && o.codes[key]) || 200, contentType: "application/json", headers, body: JSON.stringify(body) });
    }
    if (u.pathname.startsWith("/flows/ticker")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: o.html || PAGE_HTML });
    return route.fulfill({ status: 404, body: "" });
  });
  if (!page._clocked) {
    page._clocked = true;
    const at = card && card.generatedAt ? Date.parse(card.generatedAt) + 3600e3 : Date.parse("2026-08-24T22:00:00Z");
    await page.clock.setFixedTime(new Date(o.at || at));
  }
  const query = o.query !== undefined ? o.query : ticker ? "?t=" + encodeURIComponent(ticker) : "";
  await page.goto("https://example.test/flows/ticker/" + query + (o.hash ? "#" + o.hash : ""));
  await page.waitForFunction(() => { const s = document.getElementById("ftStatus"); return s && s.textContent !== "Loading the name…"; }, null, { timeout: 15000 });
  await page.waitForFunction(() => !document.querySelector("#m-vol[data-wait]"), null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(o.settle || 250);
  if (!o.glance) {
    const shown = await page.evaluate(() => { const g = document.getElementById("ftGrid"), a = document.querySelector("#ftDock .ft-dock-a"); if (g && g.hidden && a) { a.click(); window.scrollTo(0, 0); return true; } return false; });
    if (shown) await page.waitForTimeout(o.settle || 250);
  }
  await settleMotion(page);
}

async function settleMotion(page) {
  await page.evaluate(() => {
    for (const a of document.getAnimations()) {
      const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
      if (t && Number.isFinite(t.endTime)) { try { a.finish(); } catch {} }
    }
  });
  await page.waitForTimeout(80);
}

async function infoText(page, sel) {
  return page.evaluate((sel) => {
    const el = typeof sel === "string" ? document.querySelector(sel) : null;
    if (!el) return null;
    const b = el.matches("[data-info]") ? el : el.querySelector("[data-info]");
    if (!b) return null;
    window.FlowsUI.openInfo(b);
    const pop = document.getElementById("fxPop");
    const t = pop ? pop.innerText : "";
    window.FlowsUI.closeInfo();
    return t;
  }, sel);
}

async function modInfo(page, id) {
  return page.evaluate((id) => {
    const sec = document.getElementById(id);
    if (!sec) return null;
    const b = sec.querySelector(".ui-mod-h .ui-info");
    if (!b) return null;
    window.FlowsUI.openInfo(b);
    const t = document.getElementById("fxPop").innerText;
    window.FlowsUI.closeInfo();
    return t;
  }, id);
}

async function allInfo(page, scope = "body") {
  return page.evaluate((scope) => {
    const out = [];
    for (const b of document.querySelector(scope).querySelectorAll("[data-info]")) {
      window.FlowsUI.openInfo(b);
      const p = document.getElementById("fxPop");
      if (p) out.push(p.innerText);
    }
    window.FlowsUI.closeInfo();
    return out.join("\n");
  }, scope);
}

async function pickView(page, mod, label) {
  const i = await page.evaluate(({ mod, label }) => [...document.querySelectorAll("#" + mod + " .ui-seg-i")].findIndex((b) => b.textContent.trim() === label), { mod, label });
  if (i < 0) return false;
  const already = await page.evaluate(({ mod, i }) => {
    const b = document.querySelectorAll("#" + mod + " .ui-seg-i")[i];
    const box = document.querySelector("#" + mod + " .ft-cbox");
    if (box && box.firstElementChild) box.firstElementChild.dataset.stale = "1";
    return b.getAttribute("aria-selected") === "true";
  }, { mod, i });
  if (!already) {
    await page.evaluate(({ mod, i }) => { if (document.querySelector(".fx-tabs") && getComputedStyle(document.querySelector(".fx-tabs")).display !== "none") document.querySelectorAll("#" + mod + " .ui-seg-i")[i].scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); }, { mod, i });
    await page.locator("#" + mod + " .ui-seg-i").nth(i).click();
    await page.waitForFunction((mod) => { const box = document.querySelector("#" + mod + " .ft-cbox"); return !box || (box.firstElementChild && !box.firstElementChild.dataset.stale); }, mod, { timeout: 5000 });
  }
  await page.waitForTimeout(60);
  await settleMotion(page);
  return true;
}

const MODULES = ["m-worlds", "m-signal", "m-gamma", "m-hedge", "m-vol", "m-flow", "m-tape", "m-events", "m-pos", "m-context", "m-movelab", "m-volmap", "m-network"];

{
  for (const k of SENTINEL_KEYS) ok(!TICKER_PANEL_KEYS.includes(k), `the sentinel "${k}" is not a card.panels key`);
  const block = TICKER_SRC.slice(TICKER_SRC.indexOf("const PANEL_MOD = {"));
  const body = block.slice(0, block.indexOf("};"));
  const map = new Map([...body.matchAll(/([A-Za-z_][A-Za-z0-9_]*): "([a-zA-Z-]+)"/g)].map((m) => [m[1], m[2]]));
  const built = new Set([...TICKER_SRC.matchAll(/mod\(\{ id: "(m-[a-z]+)"/g)].map((m) => m[1]).filter((id) => id !== "m-ideas"));
  eq([...built].sort().join(" "), [...MODULES, "m-screen", "m-private", "m-fin", "m-days", "m-hedgemap", "m-news"].sort().join(" "),
     "the page builds exactly the thirteen dossier modules this contract sweeps, plus the private-markets lens, the Financials module, Days like this and the Hedging map, each of which exists only behind its switch and has its own suite, plus Headlines, which exists only where the card carries a judged block (flows-judge-render), plus the lite page's Screen, swept by its own block below, and the glance's Ideas tab, which only holds the verdict");
  for (const p of TICKER_PANELS) {
    ok(map.has(p.key), `registry panel "${p.key}" is placed in a module by the page's panel map — a panel no module reads is a feed call nobody sees`);
    ok(built.has(map.get(p.key)) || map.get(p.key) === "ftHero", `and "${p.key}" is placed in ${map.get(p.key)}, a module the page actually builds`);
  }
  for (const card of withChain) {
    for (const key of Object.keys(card.panels)) {
      ok(TICKER_PANEL_KEYS.includes(key) || key === "scoreOverlay",
         `${card.ticker}: published panel "${key}" is mounted by the registry, or is the score overlay the hero strip and the Signal module read`);
    }
  }
  const ids = TICKER_PANELS.map((p) => p.id);
  eq(new Set(ids).size, ids.length, "every registry id is unique");
  for (const p of TICKER_PANELS) {
    ok(p.question && p.question.trim().length > 8, `panel "${p.key}" states a real question`);
    ok(p.title && p.title.trim().length > 2, `panel "${p.key}" has a title`);
  }
  const shedBlock = slice(nightlySource(), "export const CARD_SHED = Object.freeze([", "\n]);");
  ok(shedBlock.length > 0, "the pipeline still declares its shed ladder as `export const CARD_SHED = Object.freeze([`");
  let shedNamed = 0;
  const regKeys = new Set(TICKER_PANELS.map((p) => p.key));
  for (const m of shedBlock.matchAll(/\[\s*"([A-Za-z_][A-Za-z0-9_]*)",\s*"dropped to fit/g)) {
    shedNamed++;
    ok(regKeys.has(m[1]), `the pipeline's shed ladder only names registry panels ("${m[1]}")`);
    ok(!SENTINEL_KEYS.has(m[1]), `and never a sentinel ("${m[1]}") — there is no card.panels entry to shed`);
  }
  ok(shedNamed >= 5, `the shed ladder was actually read (${shedNamed} entries)`);
}

{
  const served = PAGE_HTML;
  ok(/<div class="visually-hidden ft-status" id="ftStatus" role="status">Loading the name…<\/div>/.test(served),
     "the status line is served as a live region with its loading text, so a screen reader hears the page arrive");
  ok(/<section class="ft-hero is-loading" id="ftHero" data-fx-hero aria-labelledby="ftHeroT">/.test(served), "the hero is served as a labelled section the toolbar can mirror");
  ok(/<h1 class="ft-t" id="ftHeroT" data-fx-title><\/h1>/.test(served), "with an EMPTY h1 — a placeholder name is a name a reader would believe");
  for (const id of ["ftVerdict", "ftGrid", "ftPicker"]) {
    const at = served.indexOf(`id="${id}"`);
    ok(at > 0, `#${id} is served`);
    const tag = served.slice(served.lastIndexOf("<", at), served.indexOf(">", at) + 1);
    ok(/\bhidden\b/.test(tag), `and served hidden, so nothing reads as a finding before a card lands (${id})`);
    eq(served.slice(served.indexOf(">", at) + 1, served.indexOf(">", at) + 3), "</", `and served empty (${id})`);
  }
  const at = (s) => served.indexOf(s);
  ok(at(`/assets/css/flows-ticker.css?v=${VERSION}`) > at(`/assets/css/flows.css?v=${VERSION}`),
     "the route stylesheet is linked after the shared one, at the canonical asset version, through the per-route stylesheet hook");
  const runs = (f) => at('<script src="/assets/js/' + f);
  const ui = runs(`flows-ui.js?v=${VERSION}`), chart = runs(`flows-chart.js?v=${VERSION}`);
  const fresh = runs(`flows-fresh.js?v=${VERSION}`);
  const quant = runs(`flows-quant-read.bundle.js?v=${VERSION}`), tick = runs(`flows-ticker.js?v=${VERSION}`);
  ok(ui > 0 && ui < chart && chart < fresh && fresh < quant && quant < tick,
     "the scripts load in dependency order: the Depth primitives, the chart library, the freshness layer, the pricing bundle, then the controller");
  for (const gone of ["flows-panels.js", "flows-drawers.js", "flows-cursor.js"]) ok(!served.includes(gone), `the page no longer links ${gone}`);
  ok(!/<style[\s>]/.test(served), "the page serves no inline stylesheet");
  ok(!/document\.createElement\("style"\)|adoptedStyleSheets|insertRule\(/.test(TICKER_SRC),
     "and the controller builds no stylesheet of its own through any of the three doors");
}

const browser = await chromium.launch();

function sweep() {
  const out = { mods: [], overflow: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth };
  for (const sec of document.querySelectorAll("#ftGrid > section")) {
    const svgs = [...sec.querySelectorAll("svg")].filter((s) => s.getAttribute("aria-hidden") !== "true" && !s.closest(".ui-mod-h") && !s.classList.contains("ui-g") && !s.closest("button") && s.getBoundingClientRect().width > 40);
    let minText = Infinity, clipped = [];
    for (const svg of svgs) {
      const box = svg.getBoundingClientRect();
      for (const t of svg.querySelectorAll("text")) {
        const r = t.getBoundingClientRect();
        if (!r.width) continue;
        minText = Math.min(minText, parseFloat(getComputedStyle(t).fontSize));
        if (r.left < box.left - 2 || r.right > box.right + 2) clipped.push(t.textContent);
      }
    }
    const secBox = sec.getBoundingClientRect();
    const spill = [...sec.querySelectorAll("*")].filter((n) => !n.closest(".visually-hidden") && !n.closest(".ui-readout") && !(n.parentElement && n.parentElement.closest(".ft-ideas")) && n.getBoundingClientRect().width > 0)
      .map((n) => n.getBoundingClientRect().right - secBox.right).reduce((a, b) => Math.max(a, b), -Infinity);
    out.mods.push({
      id: sec.id, empty: !sec.querySelector(".ui-mod-h ~ *, .ui-mod-h + *") || sec.textContent.trim().length < 3,
      silent: sec.querySelectorAll(".ui-silent[data-state]").length, drawn: svgs.length + sec.querySelectorAll(".ui-row, .ft-crow, .ft-fam, .ft-range-t").length,
      scales: svgs.map((s) => [Number((s.getAttribute("viewBox") || "").split(/\s+/)[2]), s.getBoundingClientRect().width, s.getAttribute("preserveAspectRatio") || ""]),
      labelled: svgs.every((s) => s.getAttribute("role") === "img" && (s.getAttribute("aria-label") || "").length > 8),
      minText: minText === Infinity ? null : minText, clipped, spill: Math.round(spill), heading: (sec.querySelector("h2") || {}).textContent || "",
    });
  }
  return out;
}

try {
  for (const width of [320, 390, 768, 1280, 1440, 1840]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, hasTouch: width < 800, isMobile: width < 800 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, full);
    eq(errors.length, 0, `${width}px: the ticker page paints a real engine card without throwing (${errors.join("; ")})`);
    const nows = page._requested.filter((u) => /^now(\?|$)/.test(u));
    eq(nows.length, 1, `${width}px: exactly one /api/flows/now request on load, the heartbeat's own (${nows.join(" | ")})`);
    ok(/[?&]t=/.test(nows[0]), `${width}px: and it carries the ticker, so the first beat brings the quote (${nows[0]})`);
    const got = await page.evaluate(sweep);
    eq(got.mods.map((m) => m.id).filter((id) => id !== "m-ideas").join(" "), MODULES.join(" "), `${width}px: every module is mounted, in reading order`);
    const index = await page.evaluate(() => {
      const nav = document.getElementById("fxIndex");
      return { hidden: nav.hidden, chips: Array.from(nav.querySelectorAll("a"), (a) => [a.getAttribute("href"), a.textContent]) };
    });
    eq(index.hidden, false, `${width}px: the section index appears once the dossier has drawn its modules`);
    eq(index.chips.map((c) => c[0]).filter((c) => c !== "#m-ideas").join(" "), MODULES.map((id) => "#" + id).join(" "), `${width}px: it lists every module, in the order they are drawn`);
    ok(index.chips.every((c, i) => got.mods[i].heading.startsWith(c[1]) && c[1].length > 1), `${width}px: each chip is its module's own title`);
    for (const m of got.mods) {
      ok(!m.empty, `${width}px ${m.id}: renders content or an explicit designed silence`);
      ok(m.heading.length > 1 && m.heading.split(/\s+/).length <= 3, `${width}px ${m.id}: its title is one to three words ("${m.heading}")`);
      ok(m.drawn > 0 || m.silent > 0, `${width}px ${m.id}: draws a chart, rows, or a silence glyph — never a blank module`);
      ok(m.labelled, `${width}px ${m.id}: every chart carries role=img and a label naming what it draws`);
      for (const [vb, css, par] of m.scales) {
        ok(Math.abs(vb - css) <= 1, `${width}px ${m.id}: one viewBox unit is one CSS pixel (viewBox ${vb} drawn at ${css.toFixed(1)}px)`);
        ok(par !== "none", `${width}px ${m.id}: no chart stretches with preserveAspectRatio="none"`);
      }
      ok(m.minText === null || m.minText >= 10, `${width}px ${m.id}: chart type renders at ten CSS pixels or more (${m.minText}px)`);
      eq(m.clipped.length, 0, `${width}px ${m.id}: draws no text outside its own canvas (${m.clipped.slice(0, 3).join(" | ")})`);
      ok(m.spill <= 1, `${width}px ${m.id}: nothing reaches past the module's own right edge (${m.spill}px)`);
    }
    ok(got.overflow <= 0 && got.body <= 0, `${width}px: the page never scrolls sideways (${got.overflow}px, body ${got.body}px)`);
    const heads = await page.evaluate(() => [...document.querySelectorAll("h1, h2, h3")].filter((n) => !n.closest("#fxPop, .fx-side, .fx-bar, .fx-dock, [hidden]")).map((n) => n.tagName));
    eq(heads[0], "H1", `${width}px: the page opens on one h1, the name`);
    eq(heads.filter((t) => t === "H1").length, 1, `${width}px: and carries exactly one`);
    ok(heads.slice(1).every((t) => t === "H2" || t === "H3"), `${width}px: every heading below it is an h2 or h3, no level skipped (${heads.join(",")})`);
    await page.close();
  }

  {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, hasTouch: width < 800, isMobile: width < 800 });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, full);
      const tabs = await page.evaluate(() => [...document.querySelectorAll("#ftGrid .ui-seg")].map((s) => [s.closest("section").id, [...s.querySelectorAll(".ui-seg-i")].map((b) => b.textContent.trim())]));
      let views = 0;
      for (const [mod, labels] of tabs) {
        for (const label of labels) {
          await pickView(page, mod, label);
          views++;
          const got = await page.evaluate((mod) => {
            const sec = document.getElementById(mod);
            const box = sec.querySelector(".ft-cbox");
            const svgs = [...(box || sec).querySelectorAll("svg")].filter((s) => s.getBoundingClientRect().width > 40 && !s.classList.contains("ui-g"));
            return { kids: box ? box.childElementCount : -1, silent: !!(box && box.querySelector(".ui-silent[data-state]")),
              scales: svgs.map((s) => [Number((s.getAttribute("viewBox") || "").split(/\s+/)[2]), s.getBoundingClientRect().width]),
              overflow: document.documentElement.scrollWidth - innerWidth };
          }, mod);
          ok(got.kids > 0, `${width}px ${mod}/${label}: the view draws something or a designed silence`);
          for (const [vb, css] of got.scales) ok(Math.abs(vb - css) <= 1, `${width}px ${mod}/${label}: one viewBox unit is one CSS pixel (${vb} in ${css.toFixed(1)}px)`);
          ok(got.overflow <= 0, `${width}px ${mod}/${label}: switching views never widens the page (${got.overflow}px)`);
        }
      }
      ok(views >= 25, `${width}px: the view walk visited every view of every module (${views})`);
      eq(errors.length, 0, `${width}px: no view throws when chosen (${errors.join("; ")})`);
      await page.close();
    }
  }

  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await mount(page, full);
    const fold = await page.evaluate(() => {
      const r = (sel) => { const n = document.querySelector(sel); return n ? n.getBoundingClientRect() : null; };
      const ideas = [...document.querySelectorAll("#ftVerdict .ft-idea")].map((n) => n.getBoundingClientRect());
      return { px: r("#ftPxV"), chart: r("#ftGlanceChart"), chips: r("#ftChips .ui-chips"), verdict: r(".ft-strip-line"), dock: r("#ftDock"), ideas: ideas.map((b) => [b.top, b.bottom]) };
    });
    for (const k of ["px", "chart", "chips", "verdict", "dock"]) ok(fold[k] && fold[k].bottom <= 900, `1440x900: the ${k} sits above the fold (${fold[k] && Math.round(fold[k].bottom)}px)`);
    eq(fold.ideas.length, 3, "1440x900: the engine's three ranked ideas are drawn");
    ok(fold.ideas.every(([t]) => t >= fold.dock.bottom), `1440x900: and all three follow the glance frame, below the dock (${fold.ideas.map(([t]) => Math.round(t)).join(", ")})`);
    const words = await page.evaluate(() => document.body.innerText.split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).length);
    ok(words < 1077, `the whole page carries ${words} words of surface text — the method lives behind the disclosures, an order of magnitude under the 5,006 the station grid printed; the line was 1,054 until the volatility map put its two-word name in the dock and in the section index, and 1,058 until the arbitrage-free surface gave the near weekly a sound curve, whose 7d button joins Two worlds, and 1,070 once the verdict says it shows the 3 ranked first of 5 priced structures (9 words) and the keyboard route to the modules is on the page (3), and 1,076 once Days like this put its three-word name in the dock and in the section index (6)`);
    await page.close();
  }

  {
    const base = clone(withChain[0]);
    base.atr = 2.5;
    base.strikeSumCrossing = 101.25;
    base.zeroGamma = 99.5;
    base.panels.levels = { status: "ok", spot: 100, atr: 2.5, levels: [
      { kind: "max_pain", label: "Max pain", px: 105, distPct: 0.05, distAtr: 2 },
      { kind: "put_wall", label: "Put wall", px: 90, distPct: -0.1, distAtr: -4 },
      { kind: "call_wall", label: "Call wall", px: 120, distPct: 0.2, distAtr: 8 },
    ] };
    base.panels.pricedMove = { status: "ok", movePerc: 0.0731 };
    base.panels.volContext = { ...base.panels.volContext, status: "ok", ivRank: { status: "ok", rankUnit: "percent 0-100, as published", rows: [
      { date: "2026-05-01", rank1y: 11.1 }, { date: "2026-08-28", rank1y: 73.4 }, { date: "2026-07-15", rank1y: 44.4 }] } };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const read = async (card) => {
      await mount(page, card);
      const t = await infoText(page, "#ftHeroFlags .ui-info");
      const rows = {};
      const lines = String(t || "").split("\n");
      for (let i = 0; i < lines.length - 1; i++) rows[lines[i].trim()] = lines[i + 1].trim();
      return { text: t || "", rows };
    };
    const r = await read(base);
    ok(Object.keys(r.rows).length >= 8, `the name's disclosure carries the key statistics rather than a pending note (${JSON.stringify(r.text.slice(0, 300))})`);
    eq(r.rows.Spot, "$100.00", `spot is this card's spot (${r.rows.Spot})`);
    eq(r.rows.ATR, "$2.50", `the ATR is this card's (${r.rows.ATR})`);
    eq(r.rows["Max pain"], "$105.00 · +2.00 ATR", `a level carries its price AND its distance in ATR, the unit that compares across names (${r.rows["Max pain"]})`);
    eq(r.rows["Put wall"], "$90.00 · −4.00 ATR", `and a level below spot is signed with U+2212 (${r.rows["Put wall"]})`);
    eq(r.rows["Strike-sum crossing"], "$101.25", "the strike-sum crossing under its own name");
    eq(r.rows["Zero-gamma level"], "$99.50", "and the zero-gamma level beside it, never merged with it");
    ok(!("Gamma flip" in r.rows), "no row is labelled with the ambiguous 'Gamma flip'");
    eq(r.rows["Priced move over the next 30 days"], "±7.3%", "the feed's priced move, labelled with the span it is quoted for");
    eq(r.rows["IV rank"], "73.4% · 2026-08-28", "THE RANK IS PICKED BY DATE, NOT BY INDEX — 73.4 on 2026-08-28 is the newest of three shuffled rows");

    const edged = clone(base);
    edged.panels.levels.levels[2] = { ...edged.panels.levels.levels[2], label: "Call wall (window edge)", edge: "window", note: "this wall is the last strike of the ladder the run read, so the strike window ends here" };
    const ew = await read(edged);
    ok(ew.rows["Call wall (window edge)"] && /^\$120\.00 · \+8\.00 ATR/.test(ew.rows["Call wall (window edge)"]) && /last strike of the ladder/.test(ew.rows["Call wall (window edge)"]) && !("Call wall" in ew.rows),
       "a wall on the last strike the run read is marked as the window's edge, with the reason beside it, not printed as where the book peaks");

    const noFlip = clone(base);
    noFlip.strikeSumCrossing = null;
    noFlip.zeroGamma = null;
    const q = await read(noFlip);
    ok(/^— quiet/.test(q.rows["Strike-sum crossing"]) && /does not change sign/.test(q.rows["Strike-sum crossing"]),
       `a card with no published crossing says so under the quiet mark, with the gamma panel's own reason (${q.rows["Strike-sum crossing"]})`);
    ok(/^— unavailable/.test(q.rows["Zero-gamma level"]), "a card with no chain profile marks the zero-gamma level unavailable");
    const dead = clone(base);
    dead.panels.volContext = { status: "unavailable", reason: "The feed returned no volatility history." };
    const d = await read(dead);
    ok(/^— unavailable/.test(d.rows["IV rank"]) && /no volatility history/.test(d.rows["IV rank"]), `an unreadable source makes its row unavailable, never quiet, with the source's reason (${d.rows["IV rank"]})`);
    eq(d.rows.Spot, "$100.00", "and it does not silence the rows that came from panels that DID publish");
    eq(errors.length, 0, `the key statistics throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const base = clone(withChain[0]);
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
    const readFlip = async (card) => {
      await mount(page, card);
      return page.evaluate(() => {
        const m = document.querySelector('[data-metric="ftFlip"]');
        if (!m) return null;
        const st = m.querySelector(".ui-state");
        return { text: m.innerText, tone: (m.querySelector(".ui-metric-s") || {}).dataset ? m.querySelector(".ui-metric-s") && m.querySelector(".ui-metric-s").getAttribute("data-tone") : null,
          state: st ? st.dataset.state : null, why: st ? (window.FlowsUI.openInfo(st), document.getElementById("fxPop").innerText) : "" };
      });
    };
    const flipCard = clone(base);
    flipCard.panels.levels = { status: "ok", spot: 100, atr: 2, levels: [{ kind: "zero_gamma", label: "Zero-gamma level", px: 104, distPct: 0.04, distAtr: 2 }] };
    const fg = await readFlip(flipCard);
    ok(fg, "the gamma module carries the flip distance");
    ok(fg && /104\.00/.test(fg.text), `with the level itself, so the distance has a price behind it (${fg && fg.text})`);
    ok(fg && /\+4\.0%/.test(fg.text), "drawn from the panel's own measurement, signed and in percent");
    ok(fg && /\+2\.00 ATR/.test(fg.text), "and in this name's own ATR, the figure that compares across names");
    ok(fg && !fg.tone, "a flip above spot carries no directional tone: above or below is geometry, not a bullish or bearish claim");
    const onFlip = clone(flipCard);
    onFlip.panels.levels.levels[0] = { kind: "zero_gamma", label: "Zero-gamma level", px: 100, distPct: 0, distAtr: 0 };
    const og = await readFlip(onFlip);
    ok(og && /at spot/.test(og.text), `a distance of exactly zero says the name is sitting ON its flip (${og && og.text})`);
    const ladderRead = clone(base);
    ladderRead.panels.levels = { status: "ok", spot: 100, atr: 2, levels: [{ kind: "max_pain", label: "Max pain", px: 98, distPct: -0.02, distAtr: -1 }] };
    ladderRead.gammaFlip = null; ladderRead.zeroGamma = null;
    const lr = await readFlip(ladderRead);
    ok(lr && lr.state, "the flip is still drawn when the ladder resolved none — a slot that silently vanishes teaches the eye it means nothing");
    ok(lr && !/%/.test(lr.text), `and prints no percentage at all, least of all 0% (${lr && lr.text})`);
    ok(lr && /not a distance of zero/i.test(lr.why), "and its reason refuses the inference: a book with no sign change has no flip to be near");
    const noPanel = clone(base);
    noPanel.panels.levels = { status: "unavailable", note: "no spot price" };
    noPanel.gammaFlip = null; noPanel.zeroGamma = null;
    const np = await readFlip(noPanel);
    eq(np && np.state, "unavailable", "a levels panel that never answered is tagged unavailable");
    ok(np && /not measured/i.test(np.why) && !/resolved no/i.test(np.why), "and says nothing was measured rather than that the ladder resolved nothing");
    await page.close();
  }

  {
    const lastTwoScored = (rows) => rows.length >= 2 && typeof rows[rows.length - 1].score === "number" && typeof rows[rows.length - 2].score === "number";
    const base = withChain.find((c) => c.panels.scoreOverlay && c.panels.scoreOverlay.status === "ok" && c.panels.scoreOverlay.rows.length >= 6 &&
      typeof c.panels.scoreOverlay.deadBand === "number" && lastTwoScored(c.panels.scoreOverlay.rows));
    ok(base, "an emitted card carries a joined overlay with a published dead band and two scored sessions at its end");
    const BAND = base.panels.scoreOverlay.deadBand;
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const staged = (fn) => { const c = clone(base); fn(c.panels.scoreOverlay, c.panels.scoreOverlay.rows); return c; };
    const read = async (card) => {
      await mount(page, card);
      const text = (await modInfo(page, "m-signal")) || "";
      return page.evaluate((text) => {
        const d1 = document.querySelector('[data-metric="ftD1"]');
        const cr = document.getElementById("ftCross");
        const st = d1 ? d1.querySelector(".ui-state") : null;
        return { text, d1: d1 ? d1.innerText : null, d1State: st ? st.dataset.state : null, cross: cr ? cr.dataset.cross : null, crossText: cr ? cr.innerText : "",
          crossState: cr && cr.querySelector(".ui-state") ? cr.querySelector(".ui-state").dataset.state : null };
      }, text);
    };
    const rows = base.panels.scoreOverlay.rows;
    const prev = rows[rows.length - 2];
    const got = await read(base);
    ok(got.text.includes(prev.d), `the Signal disclosure names the previous scored session (${prev.d})`);
    ok(/1 session earlier/.test(got.text), "and how many sessions the move spans");
    ok(/score points?\b/.test(got.text), "the move carries its unit: score points, not percent");
    ok(got.d1 && /session/.test(got.d1), `the change metric carries the move and its gap (${got.d1})`);
    const flat = await read(staged((o, r) => { r[r.length - 1].score = r[r.length - 2].score; }));
    ok(/unchanged/i.test(flat.text), "an identical score reads as unchanged");
    ok(flat.d1 && /^Change\s*\n?\s*0/.test(flat.d1.trim().replace(/−|\+/g, "")), `and the metric shows the measured zero (${flat.d1})`);
    ok(!flat.d1State, "and is NOT reported as an absence — a measured zero and an unmeasured session are different facts");
    const cleared = await read(staged((o, r) => { r[r.length - 2].score = 0; r[r.length - 1].score = BAND + 40; }));
    eq(cleared.cross, "cleared", "a name leaving the band is tagged as the entry event");
    ok(/cleared the dead band/i.test(cleared.text) && /actionable/i.test(cleared.text), "and the disclosure says so in the payload layer's words");
    const faded = await read(staged((o, r) => { r[r.length - 2].score = BAND + 40; r[r.length - 1].score = 0; }));
    eq(faded.cross, "faded", "a name entering the band is the exit signal");
    ok(/faded into the dead band/i.test(faded.text), "named as such");
    const flipped = await read(staged((o, r) => { r[r.length - 2].score = BAND + 40; r[r.length - 1].score = -(BAND + 30); }));
    eq(flipped.cross, "flipped", "a sign change outside the band on both ends is a flip");
    const held = await read(staged((o, r) => { r[r.length - 2].score = BAND + 40; r[r.length - 1].score = BAND + 45; }));
    eq(held.cross, "none", "a name that did not cross says so rather than leaving a blank");
    ok(/no crossing/i.test(held.crossText), "and the tag reads as the MEASURED silence");
    const noBand = await read(staged((o) => { o.deadBand = null; }));
    eq(noBand.cross, "unknown", "an unpublished dead band makes the crossing unknowable");
    eq(noBand.crossState, "unavailable", "tagged as a publisher-side absence, not a measured one");
    ok(!/no crossing/i.test(noBand.crossText), "it never reports 'no crossing' from a band nobody published");
    ok(/cannot be stated/i.test(noBand.text), "and says the crossing cannot be stated");
    const gapped = await read(staged((o, r) => { r[r.length - 2].score = null; r[r.length - 1].score = BAND + 40; }));
    ok(/2 sessions earlier/.test(gapped.text), "the gap is counted and printed");
    ok(/one night or two is not known/i.test(gapped.text), "and the sentence refuses the overnight reading a bare delta would invite");
    const stale = await read(staged((o, r) => { r[r.length - 1].score = null; }));
    ok(/1 session old/.test(stale.text), "a newest session with no score for this name is announced as stale");
    ok(stale.text.indexOf("session old") < stale.text.indexOf("earlier"), "and the staleness line comes BEFORE the move");
    const broken = await read(staged((o, r) => { for (let i = 0; i < r.length; i++) r[i].score = BAND + 10; r[r.length - 4].score = null; }));
    ok(/consecutive scored sessions on the bullish side/i.test(broken.text), "the run states its side and its length");
    ok(/not\s+stepped over that gap/i.test(broken.text), "and says it stopped at an unscored session rather than counting through it");
    const atZero = await read(staged((o, r) => { r[r.length - 1].score = 0; }));
    ok(/exactly zero/i.test(atZero.text), "a newest score of zero is named as the centre of the dead band");
    const lone = await read(staged((o, r) => { for (let i = 0; i < r.length - 1; i++) r[i].score = null; r[r.length - 1].score = BAND + 5; }));
    ok(/no move to state/i.test(lone.text) && /not a move of zero/i.test(lone.text), "a single scored session refuses to derive a move, in the words that rule out the substitution");
    eq(lone.d1State, "quiet", "and the change metric wears the quiet glyph rather than a zero");
    const unavailable = await read(staged((o) => { o.status = "unavailable"; o.reason = "the score track was not assembled this run"; delete o.rows; }));
    ok(unavailable.text.includes("the score track was not assembled this run"), "an unavailable track prints the publisher's own reason verbatim");
    eq(unavailable.d1State, "unavailable", "and is tagged as a publisher fault");
    const quiet = await read(staged((o) => { o.status = "quiet"; o.reason = "the price window and the score window do not share a single session"; delete o.rows; }));
    eq(quiet.d1State, "quiet", "two windows read in full and found disjoint is the MEASURED silence, never the unavailable tag");
    const legacy = clone(base);
    delete legacy.panels.scoreOverlay;
    const predates = await read(legacy);
    ok(/built before/i.test(predates.text), "a card from before the overlay dates its own absence");
    eq(predates.d1State, "unavailable", "and tags it as an absence, not a silence");
    const inside = clone(base);
    inside.score = BAND;
    delete inside.engine;
    await mount(page, inside, { neuron: { status: "pending" } });
    const side = await page.evaluate(() => (document.querySelector("#ftVerdict .ui-capsule") || {}).textContent || "");
    ok(!/bullish|bearish/i.test(side), `a score inside the dead band is given no side (${side})`);
    const noSpot = clone(base);
    for (const k of ["levels", "pricedMove", "gamma", "context"]) noSpot.panels[k] = { status: "unavailable", reason: "no spot price" };
    delete noSpot.spot; delete noSpot.engine; delete noSpot.readPx;
    await mount(page, noSpot);
    const px = await page.evaluate(() => (document.getElementById("ftPx") || {}).innerText || "");
    ok(!/\$?0\.00/.test(px), `a card with no spot never prints $0.00 for it (${px.trim()})`);
    eq(errors.length, 0, `no change state throws (${errors.join("; ")})`);
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await mount(page, withChain[0]);
    const src = TICKER_SRC.slice(TICKER_SRC.indexOf("  function changeFrom(join) {"));
    let depth = 0, end = 0;
    for (let i = src.indexOf("{"); i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}") { depth--; if (!depth) { end = i + 1; break; } } }
    const got = await page.evaluate((code) => {
      const f = new Function("num", code + "\nreturn changeFrom;")(window.FlowsUI.num);
      const mk = (scores, deadBand) => ({ status: "ok", deadBand, rows: scores.map((s, i) => ({ d: "2026-08-" + String(10 + i).padStart(2, "0"), close: 100 + i, score: s })) });
      return { plain: f(mk([5, 6, 7, 8, 9, 12], 1)), gapped: f(mk([5, 6, 7, null, null, 12], 1)), stale: f(mk([5, 6, 40, null, null, null], 1)),
        cleared: f(mk([0, 0, 0, 0, 0, 40], 1)), faded: f(mk([40, 40, 40, 40, 40, 0], 1)), flipped: f(mk([40, 40, 40, 40, 40, -40], 1)),
        broken: f(mk([9, 9, null, 9, 9, 9], 1)), zero: f(mk([9, 9, 9, 9, 9, 0], 1)), bandless: f(mk([0, 0, 0, 0, 0, 40], null)), empty: f(mk([null, null, null], 1)),
        absent: f(undefined), dead: f({ status: "unavailable", reason: "the track was not assembled" }), disjoint: f({ status: "quiet", reason: "no shared session" }) };
    }, src.slice(0, end));
    eq(got.plain.d1.v, 3, "the move is the difference between the two newest scored sessions");
    eq(got.plain.d1.gap, 1, "and an overnight move spans one session");
    eq(got.plain.stale, 0, "a newest session that is scored is not stale");
    eq(got.plain.run, 6, "the run counts every consecutive session on the current sign");
    ok(got.plain.runCapped, "and says so when it reached the start of the window");
    eq(got.plain.ext.hi, 12, "the window high is the largest score in it");
    eq(got.plain.ext.lo, 5, "and the low the smallest");
    eq(got.plain.ext.hiAt, "2026-08-15", "each extreme carries the date it was set on");
    eq(got.gapped.d1.gap, 3, "a move over an absence spans every session between the two readings — 3, not 1");
    eq(got.gapped.d1.v, 5, "and is still the difference between the two scored ends");
    eq(got.gapped.run, 1, "the run stops at the unscored session rather than counting through it");
    ok(got.gapped.runBroken && !got.gapped.runCapped, "and says which of the two reasons it stopped for");
    eq(got.stale.stale, 3, "three unscored sessions after the newest score make the reading three sessions old");
    eq(got.stale.at.d, "2026-08-12", "and the reading itself is dated by ITS session");
    eq(got.cleared.cross, "cleared", "inside the band then outside it is a clearing");
    eq(got.faded.cross, "faded", "outside then inside is a fade");
    eq(got.flipped.cross, "flipped", "outside at both ends on opposite signs is a flip");
    eq(got.plain.cross, null, "and a name that stayed put crossed nothing");
    ok(got.plain.crossKnown, "which is KNOWN, because a band was published and both ends were scored");
    eq(got.broken.run, 3, "a run counts back to the gap and stops");
    ok(got.broken.runBroken, "and reports the gap as the reason");
    eq(got.zero.run, 0, "a newest score of exactly zero is a run of 0, the centre of the dead band");
    eq(got.zero.d1.v, -9, "while the move to it is still a measured move");
    eq(got.bandless.band, null, "an unpublished dead band is null, never zero");
    eq(got.bandless.cross, null, "so no crossing is claimed");
    eq(got.bandless.crossKnown, false, "and the renderer is told the difference");
    eq(got.bandless.inside, null, "and whether the name sits inside the band is UNKNOWN rather than false");
    eq(got.empty.status, "quiet", "a window with no scored session at all is a measured emptiness");
    eq(got.absent.status, "unavailable", "a card with no overlay key predates the panel");
    ok(/built before/.test(got.absent.reason), "and says so");
    eq(got.dead.status, "unavailable", "an unavailable track is a publisher-side absence");
    ok(got.dead.reason.includes("the track was not assembled"), "carrying the publisher's own reason");
    eq(got.disjoint.status, "quiet", "and disjoint windows are the measured silence");
    await page.close();
  }

  {
    const base = withChain.find((c) => c.conv && c.conv.weights && isFinite(c.conviction) && c.conv.persistence !== null);
    ok(base, "an emitted card carries the full conviction decomposition");
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const readMath = async (card) => { await mount(page, card); return { sig: (await modInfo(page, "m-signal")) || "", chip: (await infoText(page, "#ftChips .ui-gchip:nth-child(2)")) || "" }; };
    const good = await readMath(base);
    for (const said of [good.sig, good.chip]) {
      ok(said.includes("Agreement " + base.conviction), "the arithmetic names the published composite");
      for (const [k, w] of Object.entries(base.conv.weights)) ok(said.includes(Math.round(w * 100) + "%"), `the ${k} weight is the payload's own (${Math.round(w * 100)}%)`);
      ok(/persistence/i.test(said), "and persistence, the third term, is in the stat list");
      ok(/COUNT/.test(said) && /steps/.test(said), "the note says agreement is a count that steps");
    }
    const mutate = (fn) => { const c = clone(base); fn(c); return c; };
    const hasMath = (s) => /Agreement \d+ =/.test(s);
    ok(hasMath(good.sig), "the reconstructed composite is written as arithmetic");
    ok(!hasMath((await readMath(mutate((c) => { c.conviction = c.conviction + 7; }))).sig), "a composite the terms do not reconstruct draws no arithmetic at all");
    ok(!hasMath((await readMath(mutate((c) => { c.conv.persistence = null; }))).sig), "nor does a card missing the third term");
    const noWeights = await readMath(mutate((c) => { delete c.conv.weights; }));
    ok(!hasMath(noWeights.sig), "nor a card published before the weights shipped");
    ok(await page.evaluate(() => /\d/.test(document.querySelector("#ftChips .ui-gchip:nth-child(2) .ui-chip-v").textContent)), "though the composite itself still prints");
    const scoreText = async (card) => { await mount(page, card); return (await infoText(page, "#ftChips .ui-gchip:nth-child(1)")) || ""; };
    const scoreSays = (t) => /scaled by the Quality gate/.test(t) && /Sector and size are then taken out of the result/.test(t) && /do not add up to the score/.test(t) && /Volatility is context, not part of the score/.test(t) && !/weighted sum/.test(t);
    const sc = await scoreText(base);
    ok(scoreSays(sc), "the Score disclosure says the blend is scaled by the gate, sector and size are taken out and volatility is outside the score");
    ok(!scoreSays(sc.replace("Flow and Path are blended, then scaled by the Quality gate.", "The score is a weighted sum of signed family readings; conviction gates it by agreement, coverage and persistence.")), "and the old weighted-sum sentence fails that check");
    const unscored = await scoreText(mutate((c) => { c.fam = { ...(c.fam || {}), P: null }; }));
    ok(/Positioning\s+not scored/.test(unscored) && !/Positioning\s+no reading/.test(unscored), "a Positioning reading the nightly never scores says not scored and not no reading");
    ok(/Flow\s+(no reading|[+\u2212-]?\d)/.test(unscored), "while the other families keep their own words");
    const scored = await scoreText(mutate((c) => { c.fam = { ...(c.fam || {}), P: 12 }; }));
    ok(!/Positioning\s+not scored/.test(scored) && /Positioning\s+\+?12/.test(scored), "a card that does carry a Positioning reading prints it");
    ok(/Quality gate on score/.test(good.chip) && !/(^|\n)Gate\b/.test(good.chip), "the Conviction disclosure names the gate as a factor of the score and not of conviction");
    ok(/volatility does not/.test(good.sig) && !/multipliers/.test(good.sig), "the Signal disclosure says volatility does not enter the score");
    eq(errors.length, 0, `none of the conviction states throws (${errors.join("; ")})`);
    await page.close();
  }

  {
    const base = clone(withChain[0]);
    const session = base.sessionDate;
    const staleOf = async (generatedAt, meta) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, { ...base, generatedAt }, { meta });
      await page.waitForFunction(() => performance.getEntriesByType("resource").some((e) => /\/api\/flows\/meta/.test(e.name)), null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(300);
      const text = await page.evaluate(() => {
        const out = [];
        for (const b of document.querySelectorAll('#ftHeroFlags .ui-state[data-state="stale"]')) { window.FlowsUI.openInfo(b); out.push(document.getElementById("fxPop").innerText); }
        window.FlowsUI.closeInfo();
        return out.join("\n");
      });
      await page.close();
      return { text, errors };
    };
    const earlier = await staleOf(`${session}T14:02:18.489Z`, { sessionDate: session, generatedAt: `${session}T17:18:54.000Z` });
    ok(/built by an earlier run of the \d{4}-\d{2}-\d{2} session/.test(earlier.text), "UW-6: a card left by an earlier run of the board's own session is flagged, with the run times");
    ok(/\(\d{4}-\d{2}-\d{2} 20:18 TRT\)/.test(earlier.text) && !/UTC/.test(earlier.text), "and the run times are stamped in Türkiye time, 17:18Z being 20:18 TRT");
    eq(earlier.errors.length, 0, "and the flag costs no exception");
    ok(!/earlier run/.test((await staleOf(`${session}T21:40:00.000Z`, { sessionDate: session, generatedAt: `${session}T21:40:00.000Z` })).text), "a card from the run that built the board carries no flag");
    ok(!/earlier run/.test((await staleOf(`${session}T21:40:00.000Z`, { sessionDate: session, generatedAt: `${session}T21:30:00.000Z` })).text), "nor one written after the meta it is compared with");
    ok(!/earlier run/.test((await staleOf(`${session}T14:02:18.489Z`, { sessionDate: session })).text), "and a meta with no build time proves nothing, so it flags nothing");
  }

  {
    const card = withChain[0];
    const universe = { v: 1, status: "ok", sessionDate: card.sessionDate, generatedAt: card.generatedAt, hz: 21, ahead: [], n: 3, t: [card.ticker, "GLD", "QQQ"], sectors: ["Technology"], sec: [0, null, null],
      units: { px: ["usd", 100], chg: ["frac", 10000], mcap: ["usd", 1e-6], iv30: ["frac", 1000], ivp: ["pct", 1], im5: ["frac", 1000], sig: ["frac", 100000], ed: ["sessions", 1] },
      cols: { px: [12345, 24050, 51020], chg: [123, -45, null], mcap: [9e5, null, null], iv30: [412, 181, 205], ivp: [77, 40, 52], im5: [31, 14, 16], sig: [1800, 700, 900], ed: [9, null, null] } };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { universe, names: { v: 1, status: "ok", t: [card.ticker, "GLD", "QQQ"], nm: ["Example Holdings", "Example Gold Trust", "Example Index Trust"], lg: ["", "", ""], d: ["2026-08-20", "2026-08-20", "2026-08-20"] } });
    await page.waitForTimeout(400);
    const reads = (u) => u.startsWith("universe?cols=t,px,chg");
    eq(page._requested.filter((u) => u.startsWith("board") || reads(u)).length, 0, "loading a named ticker page fetches no board and none of the bar's prices: their cost is paid only by the readers who open it");
    ok(await page.evaluate(() => !!document.getElementById("fxSearch")), "but the bar's opener is there, in the toolbar, on every width");
    await page.click("#fxSearch");
    await page.waitForSelector('#fxPalL [data-sec="subject"] [role="option"]', { timeout: 15000 });
    const mine = await page.evaluate(() => [...document.querySelectorAll('#fxPalL [data-sec="subject"] [role="option"]')].map((o) => [o.querySelector("kbd").textContent, o.getAttribute("href")]));
    ok(mine.length >= 12 && mine.every(([code, href]) => /^[A-Z0-9]{2,6}$/.test(code) && href.includes(encodeURIComponent(card.ticker))), `T10: ON A NAME'S PAGE THE BAR OPENS ON ITS FUNCTIONS, each addressed to it (${mine.map((r) => r[0]).join(" ")})`);
    ok(new Set(mine.map((r) => r[0])).size === mine.length, "no function twice");
    await page.waitForFunction(() => /close|Live/.test((document.getElementById("fxPalF") || {}).textContent || ""), null, { timeout: 8000 });
    eq(page._requested.filter(reads).length, 1, "opening it reads the prices, once");
    await page.keyboard.type("gld");
    const first = await page.waitForFunction(() => { const r = document.querySelector('#fxPalL [aria-selected="true"]'); return r && /GLD/.test(r.textContent) && /240\.50/.test(r.textContent) ? [r.getAttribute("href"), r.textContent] : null; }, null, { timeout: 8000 }).then((h) => h.jsonValue());
    ok(first[0] === "/flows/ticker/?t=GLD" && /240\.50/.test(first[1]) && first[1].includes("\u22120.45%"), `T10: a typed name is one keystroke away with its price and its move (${JSON.stringify(first)})`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    ok(await page.evaluate((n) => document.querySelectorAll("#ftGrid > section:not(#m-ideas)").length === n && !document.getElementById("ftGrid").hidden, MODULES.length), "and closing it leaves the dossier exactly where it was");
    eq(errors.length, 0, `the bar throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    await mount(page, withChain[0], { ticker: null, query: "", boards: { long: { deep: 1, rows: [{ t: "AAA", r: 1, s: 42, dp: 1 }, { t: "BBB", r: 2, s: 30 }] } } });
    await page.waitForSelector("#ftPicker:not([hidden])");
    const state = await page.evaluate(() => ({
      status: document.getElementById("ftStatus").textContent, gridShown: !document.getElementById("ftGrid").hidden,
      names: [...document.querySelectorAll("#ftPicker a.ui-row")].map((a) => a.querySelector(".ui-row-m b").textContent), note: document.getElementById("ftPickerNote").textContent,
      h1: (document.querySelector("#ftPicker h1") || {}).textContent }));
    ok(!state.gridShown, "with no ?t= the page shows the picker and hides the modules");
    eq(state.h1, "Choose a name", "and calls it a choice, not an error");
    eq(page._requested.filter((u) => u.startsWith("card")).length, 0, "and spends no card read at all");
    eq(state.names.join(","), "AAA", "only the names the board stamped with a card are listed");
    ok(/ranks 2 names/.test(state.note) && /card for 1 of them/.test(state.note), `the note counts the list against the board it came from (${state.note})`);
    ok(/not listed/.test(state.note), "and says what happened to the row it dropped");
    await page.close();
  }
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    await mount(page, withChain[0], { ticker: null, query: "", boards: { long: { rows: [{ t: "AAA", r: 1, s: 42 }, { t: "BBB", r: 2, s: 30 }] } } });
    await page.waitForSelector("#ftPicker:not([hidden])");
    const state = await page.evaluate(() => ({ rows: document.querySelectorAll("#ftPicker a.ui-row").length, note: document.getElementById("ftPickerNote").textContent }));
    eq(state.rows, 2, "a board that publishes no `deep` count lists every row rather than none");
    ok(/does not publish/.test(state.note) && /may still open a page with no card/.test(state.note), "and the note names the risk it cannot rule out");
    await page.close();
  }
  {
    const roster = { v: 1, sessionDate: "2026-08-24", depth: { AAA: "board", GLD: "fund", NVDA: "focus", SPY: "index", COST: "cross", ZZZZ: "cross" } };
    const cases = [
      [{ ticker: "ZZZZ", status: "absent", why: "unknown" }, "Unknown", "unavailable", { roster }],
      [{ ticker: "ZZZZ", status: "absent", why: "not-covered" }, "Not covered", "unavailable", {}],
      [{ ticker: "ZZZZ", status: "absent", why: "gated" }, "Gated", "unavailable", {}],
      [{ ticker: "ZZZZ", status: "pending" }, "Pending", "pending", {}],
      [{ error: { code: "store_unreadable" }, status: "unavailable", reason: "store" }, "Unavailable", "unavailable", { codes: { card: 503 } }],
    ];
    for (const [body, word, state, extra] of cases) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, body, { ticker: "ZZZZ", neuron: { status: "pending" }, cardX: { status: "absent" }, hist: { status: "absent" },
        boards: { long: { deep: 1, rows: [{ t: "AAA", r: 1, s: 9, dp: 1 }, { t: "BBB", r: 2, s: 5 }] } }, ...extra });
      await page.waitForSelector("#ftPicker:not([hidden])", { timeout: 5000 }).catch(() => {});
      const got = await page.evaluate(() => ({ word: (document.querySelector("#ftPx .ui-silent .ui-silent-t") || {}).textContent, state: (document.querySelector("#ftPx .ui-silent") || { dataset: {} }).dataset.state,
        status: document.getElementById("ftStatus").textContent, prose: document.getElementById("ftHero").innerText,
        rows: [...document.querySelectorAll("#ftPicker a.ui-row")].map((a) => [a.querySelector(".ui-row-m b").textContent, (a.querySelector(".ui-row-m span") || {}).textContent, !!a.querySelector(".ui-badge svg")]) }));
      eq(got.word, word, `T7: ${JSON.stringify(body)} draws the one word "${word}" on the surface`);
      eq(got.state, state, `with the ${state} glyph`);
      ok(got.status.startsWith(word), `and the status line leads with the same word (${got.status})`);
      ok(!/board names|Cards are built only/.test(got.prose + got.status), "the false prose about board-only cards is gone");
      ok(got.prose.split(/\s+/).length <= 5, `the hero surface is the name, a glyph and a word, with its reason behind Why (${got.prose})`);
      eq(page._requested.filter((u) => u.startsWith("tape")).length, 0, "T9: no tape is read for a name with no card");
      if (extra.roster) {
        eq(got.rows.map((r) => r[0]).join(" "), "NVDA GLD SPY AAA COST", "T10: the picker reads the roster, focus names first, then funds, indexes, board and cross-section names, and never the name itself");
        eq(got.rows.map((r) => r[1]).join(" "), "Focus ETF Index Board Card", "each row says its depth in one word");
        ok(got.rows.every((r) => r[2]), "beside a glyph for its depth");
      } else {
        eq(got.rows.map((r) => r[0]).join(" "), "AAA", "without a roster it falls back to the board names that carry a card");
      }
      eq(errors.length, 0, `the absent page throws nothing (${errors.join("; ")})`);
      await page.close();
    }
  }
  {
    const withEarnings = fs.readdirSync(EMIT_DIR).filter((f) => /^-card-x-/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(EMIT_DIR, f), "utf8")))
      .find((x) => x.earnings && x.earnings.status === "ok" && Array.isArray(x.earnings.events) && x.earnings.events.length);
    ok(withEarnings, "the emitter wrote a card-x with an earnings history to test against");
    const session = full.sessionDate;
    const at = Date.parse(session + "T23:00:00Z");
    const tape = { v: 1, key: "tape", ticker: "LITE", session, units: { nd: "delta", net: "USD" },
      prem: { status: "ok", readAt: new Date(at).toISOString(), t: ["13:35", "14:00", "15:00", "16:00", "17:00", "18:00"].map((x) => session + "T" + x + ":00Z"),
        nd: [0, 1200, 3400, 2100, 5200, 6100], net: [0, 2e5, 5.5e5, 4e5, 8e5, 9.1e5], ncp: [0, 3e5, 7e5, 6e5, 1.1e6, 1.3e6], npp: [0, 1e5, 1.5e5, 2e5, 3e5, 3.9e5] } };
    const lite = { v: 1, ticker: "LITE", status: "ok", lite: true, depth: "universe", sessionDate: session, generatedAt: full.generatedAt, sector: "Basic Materials", n: 695, rank: 115,
      u: { px: 72.52, chg: -0.0009, mcap: 1.041e11, iv30: 0.47, ivp: 39, ts: 0.013, fs: -0.026, dIv1w: 0.019, rv20: 0.41, vrp: 0.06, gexAdv: 0.0219, gexRatio: 0.64, dDelta: -0.0232,
        si: null, ed: 20, rsi: 51, adx: 13, bb: 0.46, atr: 0.039, sma50: 0.046, rvol: 0.7 },
      pct: { iv30: 40, ts: 55, vrp: 60, gexAdv: 70, si: null }, why: "not-covered", gate: null };
    for (const width of [320, 390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, hasTouch: width < 800, isMobile: width < 800 });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, lite, { neuron: { status: "unavailable" }, cardX: { ...withEarnings, ticker: "LITE", sessionDate: session }, hist: { status: "absent", why: "not-covered" }, tape, at });
      await page.waitForSelector("#m-flow", { timeout: 5000 }).catch(() => {});
      const got = await page.evaluate(() => ({
        px: document.querySelector("#ftPxV .visually-hidden").textContent, flags: document.getElementById("ftHeroFlags").innerText.trim(),
        chips: [...document.querySelectorAll("#ftChips .ui-gchip .ui-chip-l")].map((n) => n.textContent),
        clipped: [...document.querySelectorAll("#ftChips .ui-gchip .ui-chip-l, #ftChips .ui-gchip .ui-chip-v")].filter((n) => n.scrollWidth > n.clientWidth + 1).length,
        ranks: [...document.querySelectorAll("#ftHc .ft-meter > span:first-child")].map((n) => n.textContent),
        mods: [...document.querySelectorAll("#ftGrid > section")].map((m) => m.id).filter((id) => id !== "m-ideas"), verdict: document.getElementById("ftVerdict").hidden,
        screen: [...document.querySelectorAll("#m-screen .ui-metric-l")].map((n) => n.textContent),
        waiting: [...document.querySelectorAll("[data-state=pending]")].filter((n) => n.getClientRects().length && n.id !== "fxFresh").length }));
      eq(got.px, "72.52", `${width}px T7: a lite card draws the universe's close as the headline price`);
      eq(got.flags, "Screen", "and names its depth in one word");
      eq(got.chips.join(" "), "IV pct IV 30d Dealer γ Earnings Size", "with the five screen readings as hero chips, the universe's one-year IV percentile named pct, never rank");
      eq(got.clipped, 0, `${width}px no chip label is cut off`);
      eq(got.ranks.join(" "), "IV 30d VRP Term γ$ per 1% / ADV", "and its percentile ranks in the screen beside them, a missing rank left out rather than drawn at zero");
      eq(got.mods.join(" "), "m-screen m-events m-flow", "the grid carries the Screen, the earnings history its card-x holds, and the live prints once it resolves");
      ok(got.verdict, "and no verdict: there is no card for the Neuron to read");
      ok(["IV 30d", "VRP", "γ$ per 1% / ADV", "RSI", "vs 50d"].every((l) => got.screen.includes(l)) && !got.screen.includes("Short float"),
         `the Screen draws every column the row carries and none it lacks (${got.screen.join(", ")})`);
      eq(got.waiting, 0, "and nothing on the page waits on a sign");
      const sw = await page.evaluate(sweep);
      for (const m of sw.mods) {
        ok(m.heading.length > 1 && m.heading.split(/\s+/).length <= 3, `${width}px lite ${m.id}: its title is one to three words`);
        ok(m.spill <= 1, `${width}px lite ${m.id}: nothing reaches past the module's right edge (${m.spill}px)`);
      }
      ok(sw.overflow <= 0 && sw.body <= 0, `${width}px lite: the page never scrolls sideways`);
      const order = page._requested.map((u) => u.split("?")[0]);
      ok(order.indexOf("card") >= 0 && order.indexOf("tape") > order.indexOf("card"), `T9: the tape is read only after the card resolves (${order.join(", ")})`);
      eq(errors.length, 0, `${width}px the lite page throws nothing (${errors.join("; ")})`);
      await page.close();
    }
    {
      const quote = { v: 1, ticker: "GLD", status: "ok", lite: true, depth: "quote", sessionDate: session, generatedAt: full.generatedAt, nm: "SPDR Gold Shares", type: "ETF", sector: null,
        u: { px: 391.66, prev: 392.88, chg: -0.0031, iv30: 0.182, ivRank: 41.5, im: 0.021, pcr: 0.8, net: 1.2e6, lean: 0.2, rvol: 1.1 }, why: "not-covered" };
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, quote, { neuron: { status: "unavailable" }, cardX: { ticker: "GLD", status: "absent", why: "not-covered" }, hist: { status: "absent" }, at });
      const got = await page.evaluate(() => ({ sub: document.getElementById("ftHeroSub").innerText, flags: document.getElementById("ftHeroFlags").innerText.trim(),
        silent: document.getElementById("ftHero").classList.contains("is-silent"), mods: [...document.querySelectorAll("#ftGrid > section")].map((m) => m.id).filter((id) => id !== "m-ideas"),
        screen: [...document.querySelectorAll("#m-screen .ui-metric-l")].map((n) => n.textContent), px: document.querySelector("#ftPxV .visually-hidden").textContent }));
      ok(/SPDR Gold Shares/.test(got.sub) && /ETF/.test(got.sub), `T7: an ETF outside the universe opens a quote page with its name and an ETF tag (${got.sub})`);
      eq(got.flags, "Quote", "whose depth word is Quote");
      eq(got.px, "391.66", "priced from the screener row");
      ok(got.silent, "with no percentile column to draw beside the price");
      eq(got.mods.join(" "), "m-screen", "and no Events module: an ETF has no earnings");
      ok(["IV 30d", "IV rank", "Move", "Net premium", "P/C"].every((l) => got.screen.includes(l)), `the Screen reads the quote's own fields (${got.screen.join(", ")})`);
      eq(errors.length, 0, `the quote page throws nothing (${errors.join("; ")})`);
      await page.close();
    }
  }

  {
    const session = full.sessionDate;
    const at = Date.parse(session + "T23:00:00Z");
    const u = { px: 72.52, chg: -0.0009, mcap: 1.041e11, iv30: 0.47, ivp: 39, ts: 0.013, rv20: 0.41, vrp: 0.06, gexAdv: -0.0219, dex: 2.4, vanna: 0.0031, charm: -4,
      im5: 0.031, im30: 0.086, dDelta: 0.0032, tilt: 0.31, si: null, ed: 40, rsi: 51 };
    const lite = (t, over = {}) => ({ v: 1, ticker: t, status: "ok", lite: true, depth: "universe", sessionDate: session, generatedAt: full.generatedAt, sector: "Basic Materials", n: 695, rank: 115,
      u: { ...u, ...over }, pct: { iv30: 40, ts: 55, vrp: 60, gexAdv: 12, si: null }, why: "not-covered", gate: null });
    const shape = (card, extra = {}) => {
      const r = screenReading({ ticker: card.ticker, u: card.u, pct: card.pct, sector: card.sector, sessionDate: session, expectedSession: session });
      return { status: "ok", scope: card.ticker, tier: r.tier, code: r.noIdeaCode, why: r.why, summary: r.summary, ideas: [], engine: false, verdict: null, verdictWord: "Screen read",
        claims: [], refused: [], context: null, llm: false, model: null, guard: null, generatedAt: full.generatedAt,
        provenance: "Read from the screener row alone by fixed rules: no model was asked and no feed call was made for it.", screen: r, ...extra };
    };
    const read = () => document.getElementById("ftVerdict") && ({
      hidden: document.getElementById("ftVerdict").hidden, head: (document.getElementById("ftVerdictT") || {}).textContent,
      meta: (document.querySelector("#ftVerdict .ft-v-meta") || {}).innerText, ideas: document.querySelectorAll("#ftVerdict .ft-idea").length,
      idea: (document.querySelector("#ftVerdict .ft-idea") || {}).innerText, title: (document.querySelector("#ftVerdict .ft-idea-t") || {}).textContent,
      slots: document.querySelectorAll("#ftVerdict .ft-slot").length, src: (document.getElementById("ftVerdictSrc") || {}).textContent,
      dl: [...document.querySelectorAll("#ftVerdict .ft-v-dl dt")].map((dt) => [dt.textContent, dt.nextElementSibling.textContent]),
      spill: document.getElementById("ftVerdict").scrollWidth - document.getElementById("ftVerdict").clientWidth, page: document.documentElement.scrollWidth - innerWidth });
    for (const width of [320, 390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, hasTouch: width < 800, isMobile: width < 800 });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      const card = lite("SCRN");
      const neuron = shape(card);
      await mount(page, card, { neuron, cardX: { status: "absent" }, hist: { status: "absent", why: "not-covered" }, at });
      await page.click("#ftVerdict .ft-more").catch(() => {});
      const got = await page.evaluate(read);
      ok(got && !got.hidden, `${width}px SCREEN TIER: a name with no card gets the Neuron block on its lite page`);
      eq(got.head, "Screener read: dealers short gamma, options rich, flow leaning bullish.", "its headline is the reading's first sentence, the state in words");
      ok(/Screen read/.test(got.meta) && /Bullish/.test(got.meta), `tagged as a screen read, the stance the flow lean (${got.meta && got.meta.replace(/\s+/g, " ")})`);
      eq(got.ideas, 1, "one idea card");
      eq(got.title, "Put credit spread · Call debit spread", "naming the structure families the consolidated table prefers for short gamma, rich premium and a bullish lean, and no strike");
      ok(/Not priced/.test(got.idea) && /soft tilt, not a signal for one name/.test(got.idea) && /No option chain was read for this name, so no strike, expiry, price, chance of profit or payoff estimate is shown/.test(got.idea),
        "it says it is not priced, that it is a soft tilt, and what is NOT known and why, in plain words");
      eq(got.slots, 0, "and draws none of the PoP, EV or Risk slots a priced idea has");
      ok(/no model was asked and no feed call was made/.test(got.src), "the provenance says nothing was asked of a model or the feed");
      const dl = Object.fromEntries(got.dl);
      ok(/^−2\.19% of average daily dollar volume for each 1% move in the stock · grade 1$/.test(dl["Dealer book gamma"]), `every fact carries its unit and its grade (${dl["Dealer book gamma"]})`);
      ok(/^\+2\.40 times average daily dollar volume/.test(dl["Dealer delta"] || ""), `dealer delta as a multiple of a day's dollar volume (${dl["Dealer delta"]})`);
      ok(/^negative in the feed's sign, size not shown · grade 0$/.test(dl["Dealer charm"]), "charm as a sign at grade zero");
      ok(/^40 sessions away/.test(dl["Next earnings report"]) && /^withheld, /.test(dl["Short interest"]), "the earnings date is a fact and the missing short interest is listed as withheld with its reason");
      ok(got.spill <= 1 && got.page <= 0, `${width}px the block never reaches past the page (${got.spill}, ${got.page})`);
      const t = await infoText(page, "#ftVerdict .ft-idea");
      ok(/documents no sign convention/.test(t) && /Dealer delta/.test(t) && /Dealer book gamma/.test(t), "and the idea's disclosure states each fact's note, the feed's missing sign conventions among them");
      eq(errors.length, 0, `${width}px the screen-tier page throws nothing (${errors.join("; ")})`);
      await page.close();
    }
    {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      const card = lite("EVNT", { ed: 5 });
      await mount(page, card, { neuron: shape(card), cardX: { status: "absent" }, hist: { status: "absent", why: "not-covered" }, at });
      const got = await page.evaluate(read);
      eq(got.title, "No position", "a report five sessions away turns the idea into No position");
      ok(/earnings report 5 sessions away/.test(got.idea) && /No option chain was read/.test(got.idea), "with the reason and the same plain limit");
      eq(got.slots, 0, "and no priced slots");
      const conflict = lite("CNFL", { vrp: 0.06, rv20: 0.41, ivp: 12, gexAdv: 0.03 });
      await mount(page, conflict, { neuron: shape(conflict), cardX: { status: "absent" }, hist: { status: "absent", why: "not-covered" }, at, ticker: "CNFL" });
      const c = await page.evaluate(read);
      ok(c.title === "No position" && /disagree/.test(c.idea), `and a rich premium at the 12th percentile of its own year is a conflict: No position, with the disagreement named (${c.idea})`);
      const bare = lite("BARE", { px: 10, gexAdv: null, dex: null, vanna: null, charm: null, vrp: null, ivp: null, ts: null, im5: null, im30: null, ed: null, tilt: null, dDelta: null });
      const shaped = shape(bare, { status: "unavailable", tier: "unpriceable", code: "screen.no-inputs", why: "The screener row carries none of the inputs a reading is built on.", summary: null });
      await mount(page, bare, { neuron: shaped, cardX: { status: "absent" }, hist: { status: "absent", why: "not-covered" }, at, ticker: "BARE" });
      const b = await page.evaluate(read);
      ok(!b.hidden && b.head === "No read" && b.ideas === 1, `an unpriceable name says No read, with the idea card (${b.head})`);
      const quote = { v: 1, ticker: "GLD", status: "ok", lite: true, depth: "quote", sessionDate: session, generatedAt: full.generatedAt, nm: "SPDR Gold Shares", type: "ETF", sector: null,
        u: { px: 391.66, prev: 392.88, chg: -0.0031, iv30: 0.182, ivRank: 41.5, im: 0.021, pcr: 0.8, net: 1.2e6, lean: 0.2, rvol: 1.1 }, why: "not-covered" };
      const none = { status: "absent", scope: "GLD", tier: "none", code: "not-covered", why: "This name is not in the nightly universe, so no dealer positioning or option chain is held for it; the ticker page can read a quote for it on demand and nothing more.",
        summary: null, ideas: [], engine: false, verdict: null, verdictWord: null, claims: [], refused: [], context: null, llm: false, model: null, guard: null, generatedAt: null, provenance: null };
      await mount(page, quote, { neuron: none, cardX: { ticker: "GLD", status: "absent", why: "not-covered" }, hist: { status: "absent" }, at, ticker: "GLD" });
      const q = await page.evaluate(read);
      const qt = await infoText(page, "#ftVerdict .ft-v-meta");
      ok(!q.hidden && q.head === "No read" && /not in the nightly universe/.test(qt || ""), `a name outside the universe says so on its quote page (${qt})`);
      eq(errors.length, 0, `the No position, conflict, unpriceable and none pages throw nothing (${errors.join("; ")})`);
      await page.close();
    }
    {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      const stem = "Expired: this card describes 2026-08-10, 9 sessions before the last close (" + session + "), so no idea is offered from it.";
      const gone = { status: "ok", scope: full.ticker, tier: "expired", code: "expired.sessions", why: stem, summary: stem + " What it recorded then: the card scored 61 with conviction 70 of 100.",
        ideas: [], engine: false, verdict: null, verdictWord: null, claims: [], refused: [], context: null, llm: false, model: null, guard: null, generatedAt: full.generatedAt,
        provenance: "Deterministic: no model was asked about a card this old." };
      await mount(page, clone(full), { neuron: gone });
      const got = await page.evaluate(read);
      ok(!got.hidden && /^Expired: this card describes 2026-08-10/.test(got.head), `EXPIRED: an engine card the Worker calls expired shows the facts (${got.head})`);
      eq(got.ideas, 0, "and none of its ideas, whatever its engine block still holds");
      const aside = clone(full);
      aside.engine.ideas = [];
      aside.engine.noTrade = { code: "candidates.none", closest: null };
      const standing = { status: "ok", scope: aside.ticker, tier: "stand-aside", code: "candidates.none", why: "No structure family fits this name's expiries and state.", summary: "One read.",
        ideas: [], engine: true, verdict: "stand-aside", verdictWord: "Stand aside", claims: [], refused: [], context: null, llm: false, model: null, guard: null, generatedAt: full.generatedAt, provenance: null };
      await mount(page, aside, { neuron: standing });
      const st = await page.evaluate(() => { const el = document.querySelector("#ftVerdict .ft-aside"); return el ? { code: el.dataset.code, text: el.innerText.replace(/\s+/g, " ") } : null; });
      ok(st && st.code === standing.code && /Stand aside/.test(st.text) && /No candidates/.test(st.text), `STAND ASIDE carries the engine's own code and its words (${st && st.text})`);
      eq(errors.length, 0, `the expired and stand-aside pages throw nothing (${errors.join("; ")})`);
      await page.close();
    }
  }

  {
    const base = clone(withChain.find((c) => c.engine) || withChain[0]);
    const expected = base.sessionDate;
    const old = { ...clone(base), sessionDate: "2026-08-10" };
    const at = Date.parse(base.generatedAt || expected + "T21:00:00Z") + 3600e3;
    const readAt = new Date(at).toISOString();
    const now = { serverNow: at, phase: { phase: "closed", session: expected, trading: false, endsAt: null }, keys: {},
      quote: { ticker: old.ticker, status: "ok", readAt, price: 123.45, prevClose: 120, changePct: 0.02875, open: 121, high: 124, low: 120.5, volume: 1e6, marketTime: "r", tapeTime: readAt } };
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, old, { now, cardX: { ticker: old.ticker, status: "absent", why: "not-covered" }, hist: { status: "absent", why: "not-covered" }, at });
    await page.waitForFunction(() => /Close/.test(document.getElementById("ftLast").textContent), null, { timeout: 8000 }).catch(() => {});
    const got = await page.evaluate(() => ({ px: document.querySelector("#ftPxV .visually-hidden").textContent, last: document.getElementById("ftLast").innerText.replace(/\s+/g, " ").trim(),
      chip: (document.querySelector("#ftHeroFlags .ft-stale") || {}).innerText, day: window.FlowsUI.F.day("2026-08-10"),
      waiting: [...document.querySelectorAll("#ftGrid [data-state=pending], #ftVerdict [data-state=pending]")].filter((n) => n.getClientRects().length).length,
      worlds: !!document.getElementById("m-worlds") }));
    ok(got.chip && /Stale/.test(got.chip) && got.chip.includes(got.day), `T5: a card behind the expected session shows a visible Stale chip with its date (${got.chip})`);
    eq(got.px, "123.45", "and the headline price is the feed's last price, not the old card's");
    ok(/^Close /.test(got.last), `labelled Close with its day (${got.last})`);
    eq(got.waiting, 0, "T6: missing card-x and hist on a stale card are unavailable, never pending");
    eq(errors.length, 0, `the stale card throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    const next = new Date(Date.parse(card.sessionDate + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
    const cx = { ...(cardXOf(card.ticker) || {}), earnings: fs.readdirSync(EMIT_DIR).filter((f) => /^-card-x-/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(EMIT_DIR, f), "utf8")))
      .map((x) => x.earnings).find((e) => e && e.status === "ok"), sessionDate: next };
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { cardX: cx, hist: { ...(histOf(card.ticker) || {}), sessionDate: next }, at: Date.parse(card.generatedAt) + WEEKS_LATER });
    const got = await page.evaluate((s) => ({ pill: document.getElementById("fxFresh").innerText, mine: window.FlowsUI.F.day(s[0]), other: window.FlowsUI.F.day(s[1]),
      chip: (document.querySelector("#m-events .ui-mod-t .ui-tag") || {}).textContent }), [card.sessionDate, next]);
    ok(got.pill.includes(got.mine) && !got.pill.includes(got.other), `T8: companions from another session never lift the page pill off the card's own (${got.pill})`);
    eq(got.chip, got.other, "and the earnings history they carry is shown dated on its own module");
    eq(errors.length, 0, `the mixed-session page throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    const prev = new Date(Date.parse(card.sessionDate + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { cardX: { ...(cardXOf(card.ticker) || {}), sessionDate: prev }, hist: { ...(histOf(card.ticker) || {}), sessionDate: prev }, at: Date.parse(card.generatedAt) + WEEKS_LATER });
    const got = await page.evaluate(async (s) => {
      const tags = (id) => [...document.querySelectorAll("#" + id + " .ui-mod-t .ui-tag")].map((n) => n.textContent);
      const b = [...document.querySelectorAll("#m-gamma .ui-seg-i")].find((n) => n.textContent === "1Y");
      if (b) b.click();
      await new Promise((r) => setTimeout(r, 300));
      return { pill: document.getElementById("fxFresh").innerText, mine: window.FlowsUI.F.day(s[0]), other: window.FlowsUI.F.day(s[1]),
        gamma: tags("m-gamma"), vol: tags("m-vol"), oneYear: !!b && !b.disabled && !document.querySelector("#m-gamma .ft-cbox .ui-silent") };
    }, [card.sessionDate, prev]);
    ok(got.gamma.includes(got.other) && got.vol.includes(got.other), `T8: an older card-x and hist are kept and dated on the modules that draw from them (${got.gamma} / ${got.vol})`);
    ok(got.oneYear, "so the one-year dealer-gamma view draws the history that exists, rather than saying Unavailable");
    ok(got.pill.includes(got.mine) && !got.pill.includes(got.other), `and the pill stays on the card's own session (${got.pill})`);
    eq(errors.length, 0, `the older-companion page throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    const label = card.regime && card.regime.label === "short" ? "short" : "long";
    card.regime = { ...card.regime, label, labelFrom: "book", bookGamma: label === "long" ? 4.2e7 : -4.2e7, bookGammaRaw: label === "long" ? 1.3e5 : -1.3e5 };
    const other = label === "long" ? "short" : "long";
    const read = async (regime) => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, card, { cardX: { ...(cardXOf(card.ticker) || {}), gex: { status: "ok", asOf: card.sessionDate, persist: 7, regime, z: 1.1, pct: 0.8, adv: 0.02, flips: 3 } },
        hist: histOf(card.ticker) || { status: "absent" } });
      await page.waitForSelector("#m-gamma .ui-metric", { timeout: 5000 });
      const got = await page.evaluate(() => {
        const m = [...document.querySelectorAll("#m-gamma .ui-metric")].find((n) => /Dealer/.test(n.textContent));
        return { text: m ? m.textContent : "" };
      });
      eq(errors.length, 0, `the tile page throws nothing (${errors.join("; ")})`);
      await page.close();
      return got.text;
    };
    ok(/7d/.test(await read(label)), "UW-F16: the tile keeps the run of sessions the daily series reports when that series reads the same sign as the book beside it");
    ok(!/7d/.test(await read(other)),
       "and drops it when the series' last day reads the other sign, because the series counts contracts expiring that day and the book above it does not: one tile, one definition of the book");
  }

  {
    const base = clone(withChain.find((c) => c.engine) || withChain[0]);
    const old = { ...base, sessionDate: "2026-09-16" };
    const sat = Date.parse("2026-09-26T15:00:00Z");
    const q = (tapeTime) => ({ ticker: old.ticker, status: "ok", readAt: new Date(sat).toISOString(), price: 123.45, prevClose: 120, changePct: 0.02875, open: 121, high: 124, low: 120.5, volume: 1e6, marketTime: "po", tapeTime });
    for (const [tapeTime, want, why] of [["2026-09-25T20:00:00Z", "2026-09-25", "the quote's own tape time, a Friday, while it is read on the Saturday"],
      ["2026-09-26T14:59:00Z", "2026-09-25", "a tape stamp past the last close is held to the last closed session"], [null, null, "no tape time hides the day rather than guessing it from the read"]]) {
      const now = { serverNow: sat, phase: { phase: "closed", session: null, day: "2026-09-26", lastClosed: "2026-09-25", trading: false, endsAt: null }, keys: {}, quote: q(tapeTime) };
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, old, { now, cardX: { ticker: old.ticker, status: "absent", why: "not-covered" }, hist: { status: "absent", why: "not-covered" }, at: sat });
      await page.waitForFunction(() => /Close/.test(document.getElementById("ftLast").textContent), null, { timeout: 8000 }).catch(() => {});
      const got = await page.evaluate((w) => ({ last: document.getElementById("ftLast").innerText.replace(/\s+/g, " ").trim(), want: w ? window.FlowsUI.F.day(w) : null,
        sat: window.FlowsUI.F.day("2026-09-26"), aria: (document.querySelector("#ftHeroFlags .ft-stale") || { getAttribute: () => null }).getAttribute("aria-label"), card: window.FlowsUI.F.day("2026-09-16") }), want);
      got.last = got.last.replace(/ Session close [\d,.]+$/, "");
      if (want) eq(got.last, "Close " + got.want, `T5: the close is dated by ${why} (${got.last})`);
      else eq(got.last, "Close", `T5: ${why} (${got.last})`);
      ok(!got.last.includes(got.sat), "never by the Saturday the quote was read on");
      ok(got.aria && got.aria.includes(got.card), `the Stale chip's accessible name carries the date it shows (${got.aria})`);
      eq(errors.length, 0, `the weekend close throws nothing (${errors.join("; ")})`);
      await page.close();
    }
  }

  {
    const lite = { v: 1, ticker: "OLDL", status: "ok", lite: true, depth: "universe", sessionDate: "2026-08-10", generatedAt: "2026-08-10T23:00:00Z", sector: "Technology", n: 695, rank: 40,
      u: { px: 50.1, chg: 0.01, iv30: 0.4, ivp: 20 }, pct: {}, why: "not-covered", gate: null };
    const page = await browser.newPage({ viewport: { width: 390, height: 900 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, lite, { neuron: { status: "unavailable" }, cardX: { status: "absent" }, hist: { status: "absent" }, at: Date.parse("2026-08-24T22:00:00Z") });
    const got = await page.evaluate(() => ({ chip: (document.querySelector("#ftHeroFlags .ft-stale") || {}).innerText, flags: document.getElementById("ftHeroFlags").innerText, day: window.FlowsUI.F.day("2026-08-10") }));
    ok(got.chip && /Stale/.test(got.chip) && got.chip.includes(got.day), `a lite page from a universe behind the expected session shows the Stale chip with its date (${got.chip})`);
    ok(/Screen/.test(got.flags), "beside its depth word");
    eq(errors.length, 0, `the stale lite page throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const spy = cards.find((c) => c.depth === "index");
    const fund = { ...clone(spy), ticker: "GLD", depth: "fund", nm: "SPDR Gold Shares" };
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, fund, { cardX: { ...(cardXOf(spy.ticker) || {}), ticker: "GLD", insiders: { status: "ok", net90: 1e6, dots: [["2026-08-01", 1e6, "P"]] } }, hist: histOf(spy.ticker) || { status: "absent" } });
    const got = await page.evaluate(() => ({ sub: document.getElementById("ftHeroSub").innerText, mods: [...document.querySelectorAll("#ftGrid > section")].map((m) => m.id).filter((id) => id !== "m-ideas"),
      pos: [...document.querySelectorAll("#m-pos .ui-seg-i, #m-pos .ui-metric-l")].map((n) => n.textContent.trim()) }));
    ok(/ETF/.test(got.sub), `T2: a fund dossier carries an ETF tag (${got.sub})`);
    ok(!got.mods.includes("m-signal") && !got.mods.includes("m-events"), `and, like an index, no Signal and no Events module (${got.mods.join(" ")})`);
    ok(!got.pos.some((t) => /Insiders/.test(t)), "and no insider view or figure, even when a block is present: funds have no insiders");
    eq(errors.length, 0, `the fund dossier throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const cross = clone(withChain[0]);
    delete cross.engine;
    cross.depth = "cross";
    const deepNoEngine = { ...clone(cross), depth: "board" };
    const gated = { ...clone(cross), score: null, gate: { earnings: "2026-09-30", dte: 5 } };
    const read = async (card) => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      await mount(page, card);
      const got = await page.evaluate(() => ({ worlds: document.getElementById("m-worlds") ? [document.getElementById("m-worlds").querySelector(".ui-silent") ? document.querySelector("#m-worlds .ui-silent-t").textContent : "drawn"] : null,
        waiting: [...document.querySelectorAll("#ftVerdict [data-state=pending], #m-worlds [data-state=pending]")].filter((n) => n.getClientRects().length).length,
        chips: [...document.querySelectorAll("#ftChips .ui-gchip .ui-chip-l")].map((n) => n.textContent),
        order: null }));
      got.order = page._requested.map((u) => u.split("?")[0]);
      await page.close();
      return got;
    };
    const a = await read(cross);
    eq(a.worlds, null, "T6: a cross-section card the engine never prices draws no Two worlds module at all");
    eq(a.waiting, 0, "and no Ideas or Two worlds waiting sign");
    ok(a.order.indexOf("tape") > a.order.indexOf("card"), `T9: the tape is read only after the card resolves (${a.order.join(", ")})`);
    const b = await read(deepNoEngine);
    eq(b.worlds && b.worlds[0], "Unavailable", "a deep card with no engine block says Unavailable, since no later run will price it");
    eq(b.waiting, 0, "and never Pending");
    const c = await read(gated);
    ok(c.chips[0] === "Earnings" && !c.chips.includes("Score"), `T1: a gated card leads with an Earnings chip instead of a score (${c.chips.join(", ")})`);
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const card = withChain[0];
    await mount(page, card, { query: "?t=" + String(card.ticker).toLowerCase() });
    ok(page._requested.some((u) => u.includes("t=" + card.ticker)), "a lowercase ?t= is uppercased and fetched, not sent to the picker");
    await page.close();
    for (const bad of ["../etc", "!!!", "A".repeat(12)]) {
      const p2 = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
      await mount(p2, withChain[0], { query: "?t=" + encodeURIComponent(bad), boards: { long: { rows: [] } } });
      eq(p2._requested.filter((u) => u.startsWith("card")).length, 0, `?t=${JSON.stringify(bad)} is rejected before any fetch`);
      await p2.close();
    }
  }
  {
    const legacy = clone(withChain[0]);
    delete legacy.panels.ivSurface;
    legacy.panels.aggressor = { status: "unavailable", reason: "the feed reported no aggressor split." };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, legacy, { cardX: { status: "pending" } });
    await pickView(page, "m-vol", "Surface");
    const ivs = await infoText(page, "#m-vol .ft-cbox .ui-silent");
    ok(/before the option chain leg/.test(ivs || ""), `an absent panel key says the card predates the panel (${(ivs || "").slice(0, 90)})`);
    ok(/no aggressor split/.test(await modInfo(page, "m-flow")), "an unavailable panel prints the builder's own reason verbatim");
    eq(errors.length, 0, "neither absence throws");
    await page.close();
  }

  {
    const base = withChain.find((c) => c.panels.darkpool.status === "ok" && c.panels.oiDeltas.status === "ok" && c.panels.volContext.status === "ok");
    ok(base, "an emitted card carries the darkpool, open-interest and volatility-context panels with data");
    const card = clone(base);
    card.panels.darkpool.rows[0].canceled = true;
    card.panels.oiDeltas.rows[0].oiUpDays = null;
    card.panels.oiDeltas.rows[1].diff = null;
    const dp = card.panels.darkpool, oi = card.panels.oiDeltas;
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card);
    const rowsOf = async (view) => {
      await pickView(page, "m-tape", view);
      await page.evaluate(() => { for (const b of document.querySelectorAll("#m-tape .ui-list button")) if (/^All\b/.test(b.textContent.trim())) b.click(); });
      await page.waitForTimeout(100);
      return page.evaluate(() => [...document.querySelectorAll("#m-tape .ft-cbox .ui-row")].map((r) => ({ text: r.innerText.replace(/\s+/g, " "), title: r.title || "",
        time: r.dataset.time || null, quote: r.dataset.quote || null, canceled: r.dataset.canceled === "true", tags: [...r.querySelectorAll(".ui-tag")].map((t) => t.textContent),
        signed: (r.querySelector(".ui-row-s, [data-signed]") || r.lastElementChild || {}).textContent || "",
        dashes: [...r.querySelectorAll(".ui-row-v")].filter((v) => v.textContent.trim().startsWith("\u2014")).map((v) => (v.querySelector(".ui-state") || {}).dataset ? v.querySelector(".ui-state") && v.querySelector(".ui-state").dataset.state : null) })));
    };
    const prints = await rowsOf("Prints");
    eq(prints.length, dp.rows.filter((r) => typeof r.prem === "number").length, "the tape draws one row per published priced print");
    ok(prints.every((r) => /^\d{2}:\d{2}$/.test(r.time) || r.time === "—"), `every print carries its time off the tape's own timestamp (${prints[0] && prints[0].time})`);
    eq(prints.filter((r) => r.tags.includes("canceled")).length, dp.rows.filter((r) => r.canceled === true && typeof r.prem === "number").length, "exactly the canceled prints carry the tag, and the tag says what the flag says");
    ok(prints.slice(-1)[0].canceled && prints.filter((r) => r.canceled).length === 1 && !prints.slice(0, -1).some((r) => r.canceled), "and a canceled print is listed after every live one, never ranked among them");
    const listed = dp.rows.filter((r) => r.canceled !== true).concat(dp.rows.filter((r) => r.canceled === true));
    const iBoth = listed.findIndex((r) => typeof r.bid === "number" && typeof r.ask === "number");
    if (iBoth >= 0) ok(/^\d+\.\d{2} \/ \d+\.\d{2}$/.test(prints[iBoth].quote), `a quoted print carries bid and ask side by side (${prints[iBoth].quote})`);
    const iNone = listed.findIndex((r) => r.bid === null || r.ask === null);
    if (iNone >= 0) eq(prints[iNone].quote, "—", "a print missing either side of the quote carries the dash, never half a spread");
    const tapeInfo = await modInfo(page, "m-tape");
    if (dp.shed > 0) ok(tapeInfo.includes(dp.rows.filter((r) => r.canceled !== true).length + " kept of " + dp.seen), `the disclosure states ${dp.rows.filter((r) => r.canceled !== true).length} kept of ${dp.seen}`);
    if (dp.unpriced > 0) ok(tapeInfo.includes("+" + dp.unpriced + " unpriced print"), "and counts the unpriced prints out rather than seating them");
    ok(tapeInfo.includes(dp.note.slice(0, 60)), "the payload's own darkpool note is rendered, not paraphrased");
    const ois = await rowsOf("OI");
    eq(ois.length, oi.rows.length, "the tape draws one row per published open-interest change — a change with no difference is still a row");
    ok(/^[CP]/.test(ois[0].text), `the contract is built from cp, strike and expiry (${ois[0].text.slice(0, 40)})`);
    const iNeg = oi.rows.findIndex((r) => typeof r.diff === "number" && r.diff < 0);
    const iPos = oi.rows.findIndex((r) => typeof r.diff === "number" && r.diff > 0);
    ok(iNeg !== -1 || iPos !== -1, "the emitted corpus carries at least one signed open-interest difference");
    if (iNeg !== -1) ok(/−[\d.]+K?/.test(ois[iNeg].text) && !/-\d/.test(ois[iNeg].text), `a negative difference leads with U+2212 (${ois[iNeg].text})`);
    if (iPos !== -1) ok(/\+[\d.]+/.test(ois[iPos].text), `a positive difference leads with its sign (${ois[iPos].text})`);
    ok(/—$/.test(ois[1].text.trim()) || ois[1].text.includes("—"), "a row with no difference shows the dash, never a zero");
    ok(ois.every((r) => r.dashes.every((st) => st && st !== "ok")), `and every dash in the list carries the state that explains it — a bare dash is a silence with no reason (${ois.map((r) => r.dashes.join("/")).filter(Boolean).join(", ")})`);
    ok(!/\b0d ↑OI\b/.test(ois[0].text) && /\d+d V>OI/.test(ois[0].text), `a null counter is left out rather than printed as zero, while its sibling still renders (${ois[0].text})`);
    ok(ois.every((r) => /growth [+−]\d+%|^Open interest/.test(r.title)), "every row's detail carries its growth with its unit or says nothing");
    if (oi.shed > 0) ok(tapeInfo.includes(oi.rows.length + " kept of " + oi.seen), "the disclosure states the capped list");
    ok(tapeInfo.includes("selection rule") && tapeInfo.includes(oi.note.slice(0, 60)), "the vendor-selection caveat reaches the reader verbatim from the payload's note");
    const oiText = tapeInfo.slice(tapeInfo.indexOf("Open interest"), tapeInfo.indexOf("Alerts", tapeInfo.indexOf("Open interest")));
    ok(!/\bprint|bought|sold|buyer|seller|whale|institutional|smart money/i.test(oiText + ois.map((r) => r.text).join(" ")), "the open-interest reading never borrows the tape's vocabulary or attributes a side");
    ok(!/stuck overnight/i.test(tapeInfo) && /spacing of the two counts is unstated/.test(tapeInfo), "ΔOI is never said to be what stuck overnight: the spacing of the two counts is stated as unstated");
    eq(errors.length, 0, `the tape renders without throwing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const base = withChain.find((c) => c.panels.topContracts.oiBasis) || withChain[0];
    const staged = (verdict, seen, exceeded) => { const c = clone(base); c.panels.topContracts.oiBasis = { seen, exceeded, exceedShare: seen ? exceeded / seen : null, verdict, minVolume: 250 }; return c; };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const read = async (c) => { await mount(page, c); const t = await modInfo(page, "m-tape"); return t.slice(t.indexOf("Contracts"), t.indexOf("Open interest")); };
    const fals = await read(staged("falsified", 105, 4));
    ok(/\b4\b/.test(fals) && /\b105\b/.test(fals) && /250/.test(fals) && /NOT/.test(fals) && !/inconclusive/i.test(fals), "a falsified basis check carries both counts, the volume floor, and says plainly the counts are NOT the same span");
    const inc = await read(staged("inconclusive", 105, 0));
    ok(/INCONCLUSIVE/.test(inc) && /not evidence/i.test(inc) && !/aligned\.|confirm|verified/i.test(inc), "a zero count is INCONCLUSIVE and refuses the reassuring reading");
    const nd = await read(staged("no-data", 0, 0));
    ok(/^Quiet — /m.test(nd) && /could not be checked/i.test(nd), "a check that could not run is the measured silence and says which");
    const nc = await read(staged("falsified", 105, null));
    ok(/Unavailable — /.test(nc) && !/none of/i.test(nc), "a verdict with no count is a publisher fault, never a claim that none exceeded");
    const cx = await read(staged("falsified", 105, 0));
    ok(/Unavailable — /.test(cx) && !/none of/i.test(cx), "and so is a falsified verdict carrying zero exceeding rows");
    await page.close();
  }

  {
    const legacy = clone(withChain[0]);
    delete legacy.panels.darkpool;
    legacy.panels.oiDeltas = { status: "unavailable", reason: "the feed could not be read this run", note: legacy.panels.oiDeltas.note };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, legacy);
    const t = await modInfo(page, "m-tape");
    ok(/before the per-name deep feeds/.test(t), "an absent stock key dates the card by ITS wave, not the chain leg's");
    ok(/the feed could not be read this run/i.test(t), "an unavailable stock panel prints the builder's reason verbatim");
    await pickView(page, "m-tape", "Prints");
    eq(await page.evaluate(() => (document.querySelector("#m-tape .ft-cbox .ui-silent") || {}).dataset && document.querySelector("#m-tape .ft-cbox .ui-silent").dataset.state), "unavailable", "and the view draws the designed silence, tagged as an absence");
    eq(errors.length, 0, "none of the silences throws");
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const card = withChain.find((c) => c.panels.ivSurface && c.panels.ivSurface.status === "ok");
    await mount(page, card);
    const iv = await modInfo(page, "m-vol");
    const lead = (iv.match(/The steepest quote on this surface is [^\n]+/) || [""])[0];
    ok(/volatility points (above|below)/.test(lead) && /[−+]\d+\.\d volatility points/.test(lead), `the surface reads its steepest cell with its direction in words and its sign as a glyph (${lead.slice(0, 90)})`);
    const pts = /([−+]\d+\.\d) volatility points/.exec(lead);
    ok(pts && iv.includes(pts[1] + " pts"), "and the reading and the Steepest cell statistic are the same number, measured once");
    const flat = clone(card);
    let zeroed = 0;
    flat.panels.ivSurface.skew = flat.panels.ivSurface.skew.map((row) => row.map((v) => (typeof v === "number" ? (zeroed++, 0) : v)));
    ok(zeroed > 0, `the flat fixture really carries ${zeroed} measured zeros`);
    await mount(page, flat);
    const a = await modInfo(page, "m-vol");
    ok(/measured flat smile/.test(a) && !/steepest quote/.test(a) && !/No cell on this surface/.test(a), "a surface measured flat says so, claims no direction, and is never told as an absence");
    const gone = clone(card);
    gone.panels.ivSurface.skew = gone.panels.ivSurface.skew.map((row) => row.map(() => null));
    await mount(page, gone);
    const b = await modInfo(page, "m-vol");
    ok(/No cell on this surface carries a measured distance/.test(b) && !/flat smile/.test(b) && !/Steepest cell/.test(b), "an unmeasured surface reads the absence, never the flat word, and publishes no steepest cell");
    const trunc = cards.find((c) => c.panels && c.panels.ivSurface && c.panels.ivSurface.coverage && c.panels.ivSurface.coverage.truncated === true);
    const tc = clone(trunc || card);
    if (!trunc) tc.panels.ivSurface.coverage = { truncated: true, rowsReturned: 500, filter: "contracts with no open interest are excluded upstream by the feed" };
    await mount(page, tc);
    ok(/arbitrary subset of the book/.test(await modInfo(page, "m-vol")), "a truncated surface still says the picture may be an arbitrary slice of the book");
    const sk = clone(card);
    sk.panels.skewTerm.skew = null; sk.panels.skewTerm.skewBasis = null; sk.panels.skewTerm.skewReason = "no listed strike sat within 0.04 of either wing on an expiry past the day floor";
    await mount(page, sk);
    const s1 = await modInfo(page, "m-vol");
    const withheld = (s1.match(/The wing-to-wing skew is not published for this name[^\n]*/) || [""])[0];
    ok(withheld && !/\d/.test(withheld), "a withheld skew leads with its absence and carries no digit");
    ok(s1.includes("The wing-to-wing skew is not published: no listed strike sat within 0.04"), "and the reason it was withheld is stated verbatim beside it");
    ok(/\nSkew\n+The wing-to-wing skew is not published for this name/.test(s1), "an absence is a finding and is placed first in its section, like one");
    const atm = clone(card);
    atm.panels.skewTerm.atmIv = null; atm.panels.skewTerm.atmReason = "no expiry past the floor carried an at-the-money contract that traded today"; delete atm.panels.skewTerm.atmBand;
    await mount(page, atm);
    const s2 = await modInfo(page, "m-vol");
    ok(/At-the-money level\n— quiet: no expiry past the floor carried an at-the-money contract that traded today/.test(s2), "a chain that levelled nothing withholds the level as quiet, with the chain's own reason verbatim");
    ok(/Moneyness band\n— unavailable: /.test(s2), "and a card that never published the band says so as unavailable, a different fact");
    const odd = clone(card);
    odd.panels.skewTerm.atmIv = "n/a"; odd.panels.skewTerm.atmReason = null;
    await mount(page, odd);
    ok(/At-the-money level\n— withheld: /.test(await modInfo(page, "m-vol")), "a level that is not a number is withheld rather than printed, under its own mark");
    const ivr = (v) => { const c = clone(card); c.panels.pricedMove.ivRank = v; return c; };
    await mount(page, ivr(0.52));
    ok(/IV rank\n52\b/.test(await page.evaluate(() => document.querySelector("#m-vol .ui-metrics").innerText)), "a 0–1 rank reads as 52 of 100");
    ok(/where today sits between its 1-year low and high/.test(await modInfo(page, "m-vol")), "and says what the rank measures: today's place between the year's low and high");
    await mount(page, ivr(52.15));
    const w1 = await page.evaluate(() => { const m = [...document.querySelectorAll("#m-vol .ui-metric")].find((n) => /IV rank/.test(n.innerText)); const b = m && m.querySelector(".ui-state"); return b ? [b.dataset.state, (window.FlowsUI.openInfo(b), document.getElementById("fxPop").innerText)] : null; });
    ok(w1 && w1[0] === "withheld" && /52\.15/.test(w1[1]) && /fraction of one/.test(w1[1]), "a rank in the wrong unit is withheld under its own mark, never multiplied into a percentage");
    await mount(page, ivr(null));
    const w2 = await page.evaluate(() => { const m = [...document.querySelectorAll("#m-vol .ui-metric")].find((n) => /IV rank/.test(n.innerText)); const b = m && m.querySelector(".ui-state"); return b ? b.dataset.state : null; });
    eq(w2, "unavailable", "and an absent rank is unavailable, not the bottom of the year");
    const seller = async (over) => {
      const cx = clone(cardXOf(full.ticker));
      cx.vrp = { ...cx.vrp, status: "ok", n: 252, hitRate: 0.5, ...over };
      await mount(page, full, { cardX: cx });
      return ((await modInfo(page, "m-vol")).match(/Seller won\n+([^\n]+)/) || [])[1] || "";
    };
    const sw = await seller({ nEff: 12, hitCi: [0.327, 0.673] });
    ok(/^50% of 252 overlapping windows, about 12 independent \(80% range 33% to 67%\)$/.test(sw), `the seller's record names its overlap, its effective sample and its interval (${sw})`);
    ok(!/completed windows/.test(sw), "and no longer calls 252 overlapping windows 252 completed ones");
    const sold = await seller({ nEff: undefined, hitCi: undefined });
    ok(/^50% of 252 overlapping windows$/.test(sold), `a card written before the effective sample was published prints the overlap and invents no interval (${sold})`);
    const half = await seller({ nEff: 12, hitCi: [null, 0.7] });
    ok(/^50% of 252 overlapping windows$/.test(half), "an interval with a missing end is not printed");
    const band = async (over) => { const c = clone(card); for (const k of ["vrpTrailing", "vrpTrailingVar", "rvForward", "rvForwardGrade", "vrpForward", "vrpForwardVar", "vrpForwardRel", "richnessFrom", "richnessRel"]) delete c.panels.pricedMove[k]; Object.assign(c.panels.pricedMove, over); await mount(page, c); const t = await modInfo(page, "m-vol"); return (t.match(/\nBand\n([^\n]+)/) || [])[1]; };
    eq(await band({ richness: "rich", vrp: 0.03087, rv30: 0.49813 }), "fair", "A CARD BUILT BEFORE THE THREE-WAY BAND still stores 'rich' for +6% of realised; the page derives the band at the shared line");
    eq(await band({ richness: "cheap", vrp: 0.1, rv30: 0.5 }), "rich", "the derivation wins in either direction");
    eq(await band({ richness: "fair", vrp: -0.05, rv30: 0.5 }), "cheap", "and exactly at the line the band is cheap, as the card builder rules it");
    eq(await band({ richness: "rich", vrp: null, rv30: 0.5 }), "rich", "with no premium to divide, the stored band is shown, not a guess");
    eq(await band({ richness: "rich", richnessFrom: "forward", iv30: 0.419, rv30: 0.356, rvForward: 0.46, vrpTrailing: 0.063, vrpForward: -0.041 }), "fair", "a schema-3 card derives the band from the forward premium against the GARCH forecast");
    eq(await band({ richness: "event-pinned", vrp: 0.1, rv30: 0.5 }), "event-pinned", "a withheld verdict the builder published is never overwritten by the arithmetic it withheld");
    eq(await band({ richness: null, vrp: null, rv30: null }), "—", "and no band at all is an em dash");
    const sq = clone(card);
    sq.panels.ivSurface.iv[0][0] = null;
    await mount(page, sq);
    ok(await pickView(page, "m-vol", "Surface"), "the volatility module offers the Surface view");
    await page.waitForFunction(() => document.querySelector("#m-vol svg rect"), null, { timeout: 5000 });
    const nq = await page.evaluate(() => {
      const mod = document.getElementById("m-vol");
      const key = [...mod.querySelectorAll(".ui-key")].find((k) => /Not quoted/.test(k.textContent));
      const cell = mod.querySelector("svg rect.void");
      if (!key || !cell) return { key: !!key, cell: !!cell };
      const ki = getComputedStyle(key.querySelector("i")), cs = getComputedStyle(cell);
      return { key: true, cell: true, bg: ki.backgroundColor, style: ki.borderTopStyle, color: ki.borderTopColor, cellFill: cs.fill, cellStroke: cs.stroke, cellDash: cell.getAttribute("stroke-dasharray") };
    });
    ok(nq.key && nq.cell, `SURFACE: an unquoted cell is drawn as a void and the legend keys it (key ${nq.key}, void ${nq.cell})`);
    ok(nq.bg === "rgba(0, 0, 0, 0)" && nq.cellFill === "none", `SURFACE: the "Not quoted" key has no fill, as the void cell has none (${nq.bg})`);
    ok(nq.style === "dashed" && !!nq.cellDash, "SURFACE: and a dashed outline, as the void cell has");
    eq(nq.color, nq.cellStroke, "SURFACE: in the void's own colour, so the key shows the mark the chart draws");
    eq(errors.length, 0, `the volatility readings throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const base = withChain.find((c) => c.panels.marketRank && c.panels.marketRank.status === "ok" && c.panels.marketRank.feeds.oiChange.status === "ok" && c.panels.marketRank.feeds.darkpool.status === "ok")
      || withChain.find((c) => c.panels.marketRank && c.panels.marketRank.status === "ok");
    ok(base, "an emitted card carries the market-wide join");
    const page = await browser.newPage({ viewport: { width: 320, height: 1000 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, base);
    const t = await modInfo(page, "m-context");
    for (const f of Object.values(base.panels.marketRank.feeds)) {
      const head = f.label.replace(/^the /, "");
      ok(t.toLowerCase().includes(head.toLowerCase()), `each market-wide feed gets its own heading (${head})`);
      if (f.status === "ok") {
        ok(t.includes("Ranks " + f.rank + " of " + f.population), "the rank is printed with the population it sits inside");
        ok(f.sameSession ? /Dated the same session this card describes/.test(t) : t.includes("Dated " + f.asOf + " — NOT the session this card describes"), "and says outright which session the ranking is from");
      }
    }
    ok(!/\b(whale|institution|smart money|insider|buyer|seller)\b/i.test(t.slice(t.indexOf("Market lists"))), "the market-wide lists never attribute a side, an identity or an intent");
    const quiet = withChain.map((c) => c.panels.marketRank && c.panels.marketRank.feeds.oiChange).find((f) => f && f.status === "quiet");
    ok(quiet, "the emitted corpus contains a name that is in no market-wide list");
    const q = clone(base);
    q.panels.marketRank.feeds.oiChange = clone(quiet);
    q.panels.marketRank.feeds.darkpool = { status: "unavailable", present: null, feed: "darkpool", label: "the market-wide off-exchange print feed", reason: "the market-wide off-exchange print feed did not come back this run (timeout)" };
    await mount(page, q);
    const qt = await modInfo(page, "m-context");
    ok(/Not in this list — /.test(qt) && /is not in the market-wide open-interest change feed/.test(qt) && /rows covering/.test(qt), "a name the feed was READ without finding leads on the reading itself, with the publisher's sentence and the population");
    ok(/last place in the list held|fewer rows than/.test(qt), "and the cut it did not clear");
    ok(/Unavailable — the market-wide off-exchange print feed did not come back this run \(timeout\)/i.test(qt), "a feed that did not come back is unavailable with the reason verbatim");
    const m = await page.evaluate(() => { const r = [...document.querySelectorAll("#m-context .ft-crow")].find((n) => /Market lists/.test(n.innerText)); const b = r && r.querySelector(".ui-state"); return b ? b.dataset.state : null; });
    eq(m, "quiet", "the row itself wears the quiet glyph, never the unavailable one, when the name was simply not listed");
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(sideways <= 0, `at 320px the page does not scroll sideways with the lists mounted (${sideways}px)`);
    const legacy = clone(base);
    delete legacy.panels.marketRank;
    await mount(page, legacy);
    ok(/before the market-wide join shipped/.test(await modInfo(page, "m-context")), "a card built before the join is dated by ITS OWN wave");
    eq(errors.length, 0, `the market-wide lists throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const base = withChain.find((c) => ["vanna", "charm", "deltaExposure"].every((k) => c.panels[k] && c.panels[k].status === "ok" && c.panels[k].rows.length >= 2));
    ok(base, "an emitted card carries all three second-order Greek ladders with data");
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, base);
    await pickView(page, "m-hedge", "Greeks");
    await page.waitForFunction(() => { const rows = [...document.querySelectorAll("#m-hedge .ft-greek")]; return rows.length === 3 && rows.every((row) => row.querySelector(".ft-greek-c svg, .ft-greek-c .ui-silent")); }, null, { timeout: 10000 });
    const got = await page.evaluate(() => [...document.querySelectorAll("#m-hedge .ft-greek")].map((row) => {
      const bars = [...row.querySelectorAll("rect.ft-gl")];
      const z = row.querySelector(".ft-glz");
      const zy = z ? Number(z.getAttribute("y1")) : null;
      return { name: row.querySelector(".ft-greek-l").textContent, bars: bars.length, calls: bars.filter((b) => b.classList.contains("is-call")).length, puts: bars.filter((b) => b.classList.contains("is-put")).length,
        negBelow: bars.filter((b) => b.classList.contains("is-neg")).every((b) => Number(b.getAttribute("y")) >= zy - 0.5), posAbove: bars.filter((b) => b.classList.contains("is-pos")).every((b) => Number(b.getAttribute("y")) + Number(b.getAttribute("height")) <= zy + 0.5),
        flats: bars.filter((b) => b.classList.contains("is-flat")).map((b) => Number(b.getAttribute("height"))) };
    }));
    const info = await modInfo(page, "m-hedge");
    for (const [key, name] of [["vanna", "Vanna"], ["charm", "Charm"], ["deltaExposure", "Delta"]]) {
      const p = base.panels[key];
      const g = got.find((x) => x.name === name);
      let legs = 0;
      for (const r of p.rows) { if (typeof r.call === "number") legs++; if (typeof r.put === "number") legs++; }
      eq(g && g.bars, legs, `${key}: one bar per PRESENT leg (${legs}), never one per expiry — each leg drawn as the feed signed it`);
      ok(g && g.calls > 0 && g.puts > 0, `${key}: both legs are drawn and told apart by class`);
      ok(g && g.negBelow && g.posAbove, `${key}: every negative leg is drawn BELOW the zero line — sign lives in position, so it survives greyscale`);
      ok(info.includes(p.unit), `${key}: the panel's own published unit is in the disclosure verbatim`);
      ok(info.includes(p.signConvention), `${key}: and its sign convention`);
    }
    ok(/Gross size/.test(info), "the gross total is labelled a SIZE, never a direction");
    ok(/Dealer net, drawn \(call (−|\+) put\)/.test(info), "and the dealer net across the drawn expiries is printed with the rule that made it");
    const zeroed = clone(base);
    zeroed.panels.charm.rows[0].call = 0;
    zeroed.panels.charm.rows[0].put = null;
    await mount(page, zeroed);
    await pickView(page, "m-hedge", "Greeks");
    await page.waitForFunction(() => { const row = [...document.querySelectorAll("#m-hedge .ft-greek")].find((r) => /Charm/.test(r.textContent)); return !!row && !!row.querySelector("rect.ft-gl.is-flat"); }, null, { timeout: 10000 }).catch(() => {});
    const flats = await page.evaluate(() => { const row = [...document.querySelectorAll("#m-hedge .ft-greek")].find((r) => /Charm/.test(r.textContent)); return [...row.querySelectorAll("rect.ft-gl.is-flat")].map((b) => Number(b.getAttribute("height"))); });
    eq(flats.length, 1, "a leg measured at exactly zero is still drawn");
    ok(flats.every((h) => h >= 1), "as a visible hairline, because a zero-height bar is indistinguishable from the leg the feed never sent");
    eq(errors.length, 0, `the Greek ladders render without throwing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = withChain.find((c) => c.panels.variation && c.panels.variation.status === "ok" && c.panels.variation.grid);
    ok(card, "an emitted card carries a hedging panel with its scenario grid");
    const V = card.panels.variation;
    for (const width of [320, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 1200 }, hasTouch: width < 800, isMobile: width < 800 });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, card);
      await pickView(page, "m-hedge", "Grid");
      const got = await page.evaluate((inputs) => {
        const s = document.getElementById("m-hedge");
        const table = s.querySelector("table");
        return { caption: table && table.caption ? table.caption.textContent : null, colHeads: table ? table.querySelectorAll("thead th[scope=col]").length : 0,
          rowHeads: table ? table.querySelectorAll("tbody th[scope=row]").length : 0, cells: table ? table.querySelectorAll("tbody td").length : 0,
          silentCells: table ? table.querySelectorAll("tbody td[data-empty]").length : 0, split: s.querySelectorAll(".ft-shares .ui-split, .ft-shares [role=img]").length,
          sideways: document.documentElement.scrollWidth - innerWidth,
          note: (s.querySelector(".ft-view .ft-note") || {}).textContent || null, noteHidden: !!s.querySelector(".ft-view .ft-note") && !!s.querySelector(".ft-view .ft-note").closest(".visually-hidden"),
          want: "Next session. 1 SD = " + window.FlowsUI.F.pct(inputs.sigmaDaily, 2) + " ($" + window.FlowsUI.F.px(inputs.sigmaDollars) + ")." };
      }, V.inputs);
      const info = await modInfo(page, "m-hedge");
      ok(got.want.includes("%") && got.want.includes("($"), `${width}px: the fixture carries a daily SD in percent and dollars (${got.want})`);
      eq(got.note, got.want, `${width}px: the Grid view says what one SD is: the next session's, in percent and dollars`);
      ok(got.note !== null && !got.noteHidden, `${width}px: and the line is visible, not a screen-reader-only caption`);
      ok(/hedge flow over the next session/.test(got.caption || ""), `${width}px: the scenario grid is a real table with a caption`);
      eq(got.colHeads, 4, `${width}px: a corner header and three vol columns, each scope=col`);
      eq(got.rowHeads, 5, `${width}px: five price rows, each a scope=row header`);
      eq(got.cells, 15, `${width}px: fifteen cells`);
      eq(got.silentCells, V.grid.cells.flat().filter((c) => c === null).length, `${width}px: a silent cell is drawn as a silence, not as zero`);
      ok(/dealer-signed under the feed's convention/.test(info), `${width}px: the disclosure states the dealer assumption every figure rests on`);
      ok(info.includes(V.lead.say), `${width}px: the hedging lead is the publisher's sentence verbatim`);
      const negative = V.variance && Object.values(V.variance.shares).some((x) => x !== null && x < 0);
      ok(negative ? /channels offset/.test(info) : got.split >= 1, `${width}px: a part-of-whole bar is drawn only when every share is a part of the whole, and the offset is said otherwise`);
      ok(got.sideways <= 0, `${width}px: the page does not scroll sideways`);
      eq(errors.length, 0, `${width}px: the hedging module draws without throwing (${errors.join("; ")})`);
      await page.close();
    }
    {
      const noteOf = async (c, patch) => {
        const pg = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
        await mount(pg, c, patch ? { patch } : {});
        await pickView(pg, "m-hedge", "Grid");
        const t = await pg.evaluate(() => (document.querySelector("#m-hedge .ft-view .ft-note") || {}).textContent || null);
        await pg.close();
        return t;
      };
      const noDollars = clone(card);
      noDollars.panels.variation.inputs.sigmaDollars = null;
      const nd = await noteOf(noDollars);
      const full = await noteOf(card);
      ok(/\(\$[\d,.]+\)\.$/.test(full), `the note with both figures reads ${full}`);
      eq(nd, full.replace(/ \(\$[\d,.]+\)/, ""), "a daily SD with no dollar figure prints the percent alone, no dollar part and no null");
      const noSd = clone(card);
      noSd.panels.variation.inputs.sigmaDaily = null;
      eq(await noteOf(noSd), null, "no daily SD, no line");
      const plants = [
        ["the note is never drawn", [['host.append(h("p", { class: "ft-note" }, "Next session. 1 SD = "', 'host.append(h("i", { class: "ft-nope" }, "Next session. 1 SD = "']]],
        ["the dollars printed as a percent", [['" ($" + F.px(sd.sigmaDollars) + ")"', '" (" + F.pct(sd.sigmaDollars, 2) + ")"']]],
      ];
      for (const [why, patch] of plants) {
        let failed = false;
        try { const t = await noteOf(card, { "flows-ticker.js": patch }); failed = t === null || !/\(\$\d/.test(t); } catch { failed = true; }
        ok(failed, `the planted build "${why}" is caught by the note assertions`);
      }
    }
    const silent = clone(card);
    silent.panels.variation.silences = [
      { channel: "book", kind: "unavailable", code: "no-book", reason: "the open-interest book is not on this card" },
      { channel: "vannaSize", kind: "quiet", code: "few-iv-changes", reason: "3 daily implied-volatility changes on the card; a vol-of-vol needs 20" },
      { channel: "charm", kind: "pending", code: "kc-unmeasured", reason: "the charm scale is not yet published" },
      { channel: "vanna", kind: "unreadable", code: "vanna-absent", reason: "the vanna leg could not be read" },
    ];
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    await mount(page, silent);
    const t = await modInfo(page, "m-hedge");
    ok(/Unavailable — the open-interest book/.test(t) && /Quiet — 3 daily implied-volatility changes/.test(t) && /Pending — the charm scale/.test(t) && /Unreadable — the vanna leg/.test(t), "each silence keeps its own kind and says which one it is in words, with the publisher's reason verbatim");
    const dead = clone(card);
    dead.panels.variation = { status: "unavailable", reason: "neither the open-interest gamma book nor the day's flow ladder is on this card" };
    await mount(page, dead);
    ok(/neither the open-interest gamma book/i.test(await modInfo(page, "m-hedge")), "a silent model draws its reason and no number");
    const zg = clone(card);
    const live = [];
    zg.panels.variation.grid.cells.forEach((row, r) => (row || []).forEach((c, j) => { if (c && typeof c.flow === "number") live.push([r, j]); }));
    ok(live.length >= 2, "the hedge grid fixture has two measured cells to set to zero and to an unmeasured flow");
    const [zr, zj] = live[0], [nr, nj] = live[1];
    zg.panels.variation.grid.cells[zr][zj].flow = 0;
    zg.panels.variation.grid.cells[nr][nj].flow = null;
    const absentBefore = zg.panels.variation.grid.cells.flat().filter((c) => !c).length;
    await mount(page, zg);
    await pickView(page, "m-hedge", "Grid");
    const g = await page.evaluate(() => {
      const svg = [...document.querySelectorAll("#m-hedge svg")].find((x) => x.querySelector("rect.is-absent, rect.is-zero"));
      if (!svg) return null;
      const rect = (r) => ({ fill: r.getAttribute("fill"), stroke: r.getAttribute("stroke"), op: r.getAttribute("fill-opacity") });
      return { zero: [...svg.querySelectorAll("rect.is-zero")].map(rect), absent: [...svg.querySelectorAll("rect.is-absent")].map(rect),
        fill4: window.FlowsUI.cssVar("--fill-4"), label3: window.FlowsUI.cssVar("--label-3") };
    });
    ok(g, "the hedge grid is drawn with its zero and absent cells marked");
    eq(g.zero.length, 1, "HEDGE GRID: a flow of exactly zero is its own cell");
    eq(g.zero[0].fill, g.fill4, "HEDGE GRID: a fixed neutral --fill-4, not a magnitude-scaled tint of --label-3");
    ok(g.zero[0].stroke === g.label3 && g.zero[0].op === null, `HEDGE GRID: outlined in --label-3 at full opacity (${g.zero[0].stroke})`);
    eq(g.absent.length, absentBefore + 1, "HEDGE GRID: a present cell whose flow is null is drawn as absent, beside the cells that were never sent, not as zero");
    ok(g.absent.every((c) => c.stroke === null && c.fill === g.fill4), "HEDGE GRID: and an absent cell carries no outline, so zero and absence differ without the text");
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const long = clone(withChain[0]);
    const members = Array.from({ length: 40 }, (_, i) => `Representative Number ${i + 1}`);
    long.panels.congress = { status: "ok", asOf: "2026-08-24", total: 40, buys: 20, sells: 20, medianLagDays: 31,
      trades: members.map((member, i) => ({ member, chamber: i % 2 ? "senate" : "house", issuer: "Synthetic Holdings Inc", side: i % 2 ? "buy" : "sell",
        txnDate: "2026-07-0" + ((i % 9) + 1), filedDate: "2026-08-0" + ((i % 9) + 1), lagDays: 30 + i, amountLow: 1000 * (i + 1), amountHigh: 15000 * (i + 1) })) };
    await mount(page, long);
    const info = await modInfo(page, "m-context");
    eq(members.filter((m) => !info.includes(m)).length, 0, "every disclosed trade is in the Context disclosure — bounded by the popover, never truncated, every member findable");
    const h40 = await page.evaluate(() => document.getElementById("m-context").getBoundingClientRect().height);
    const short = clone(withChain[0]);
    short.panels.congress = { ...long.panels.congress, total: 2, buys: 1, sells: 1, trades: long.panels.congress.trades.slice(0, 2) };
    await mount(page, short);
    const h2 = await page.evaluate(() => document.getElementById("m-context").getBoundingClientRect().height);
    ok(Math.abs(h40 - h2) <= 2, `a filing count cannot set the module's height (${Math.round(h40)}px for 40, ${Math.round(h2)}px for 2)`);
    const ctxOf = (patch) => { const c = clone(withChain[0]); c.panels.context = { ...c.panels.context, ...patch }; return c; };
    await mount(page, ctxOf({ dropped: 0, sessions: 42, datedSessions: 42 }));
    const clean = await modInfo(page, "m-context");
    ok(/42 consecutive closes, none dropped/.test(clean), "a gapless window says so, counts its sessions, and states the absence of gaps as a measurement");
    await mount(page, ctxOf({ dropped: 3, sessions: 39, datedSessions: 39 }));
    const gappy = await modInfo(page, "m-context");
    ok(/3 session\(s\) dropped/.test(gappy) && /ORDER, not on a time axis/.test(gappy), "a window with gaps names how many were dropped and warns that the axis is order rather than time");
    const legacyCard = clone(withChain[0]);
    for (const k of ["dropped", "sessions", "datedSessions", "closeDates"]) delete legacyCard.panels.context[k];
    await mount(page, legacyCard);
    const lg = await modInfo(page, "m-context");
    ok(!/dropped/.test(lg), "a card that predates these fields says NOTHING about gaps — none dropped would be a confident zero about a filter that never ran");
    ok(await page.evaluate(() => document.querySelectorAll("#m-context .ft-ret b").length >= 1), "and the module still draws its returns");
    eq(errors.length, 0, `the Context module throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const { buildLevels, buildContext, buildDisplacement, buildPath, buildCalendar, buildPricedMove } = await import("../shared/flows-card.js");
    const led = clone(withChain[0]);
    led.panels.levels = buildLevels({ spot: 180, atr: 4.2, zeroGamma: 182.5, strikeSumCrossing: 181, maxPain: 175, callWall: 195, putWall: 165 });
    led.panels.context = { ...led.panels.context, ...buildContext({ closes: Array.from({ length: 40 }, (_, i) => 150 + i * 0.8), r5: 0.012, r21: 0.084, r42: 0.11, week52Pos: 0.91, changePct: 0.004 }) };
    led.panels.displacement = buildDisplacement([{ strike: 180, call_gamma_oi: 1e6, put_gamma_oi: 0, call_gamma_vol: 0, put_gamma_vol: 0 }, { strike: 186, call_gamma_oi: 0, put_gamma_oi: 0, call_gamma_vol: 1e6, put_gamma_vol: 0 }], { atr: 4, spot: 183 });
    led.panels.path = buildPath(Array.from({ length: 5 }, (_, i) => ({ tape_time: new Date(Date.UTC(2026, 7, 24, 13, 31 + i)).toISOString(), net_delta: 250000, net_call_premium: 2500000, net_put_premium: 0 })), { sessionDate: "2026-08-24" });
    led.panels.calendar = buildCalendar([{ expiry: "2026-08-28", call_gamma: 100, put_gamma: 50 }, { expiry: "2026-09-04", call_gamma: 60, put_gamma: 40 }, { expiry: "2026-10-16", call_gamma: 30, put_gamma: 20 }], { asOf: "2026-08-24" });
    led.panels.pricedMove = buildPricedMove({ spot: 180, iv30: 0.32, rv30: 0.21, impliedMovePerc: 0.025 });
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, led);
    const said = await allInfo(page);
    const withLead = Object.entries(led.panels).filter(([, p]) => p && p.status === "ok" && p.lead && typeof p.lead.say === "string");
    ok(withLead.length >= 15, `the fixture publishes a lead on ${withLead.length} panels to check`);
    for (const [key, p] of withLead) {
      ok(said.includes(p.lead.say), `${key}: the publisher's sentence is in a disclosure VERBATIM — a renderer that composed or edited it would be a second author for one reading ("${p.lead.say.slice(0, 60)}")`);
      const quotedNums = new Set(), quotedText = new Set();
      for (const v of Object.values(p.lead.n || {})) { if (typeof v === "number") quotedNums.add(String(v)); else if (typeof v === "string" && /\D/.test(v)) quotedText.add(v); }
      let stripped = p.lead.say;
      for (const v of quotedText) stripped = stripped.split(v).join(" ");
      for (const lit of stripped.match(/-?\d+(?:\.\d+)?/g) || []) ok(quotedNums.has(lit) || quotedNums.has(String(Number(lit))), `${key}: "${lit}" in the lead is pinned in n — an unpinned figure is one a rephrasing could change silently`);
    }
    const bad = await page.evaluate(() => {
      const out = [];
      const numeric = /^[−+\-]?\$?[\d.,]+[KMB%]?\s*(?:%|d|ATR|pts|Γ)?$/;
      const nodes = [...document.querySelectorAll("#ftHero .ui-chip-v, #ftGrid .ui-metric-v, #ftGrid .ui-metric-s, #ftGrid .ui-row-v, #ftGrid .ui-row span, .ft-slot-v, #ftGrid svg text, #ftHc svg text, .ft-idea svg text")];
      for (const n of nodes) { const t = (n.textContent || "").trim(); if (t && numeric.test(t) && t.includes("-")) out.push(t); }
      return out;
    });
    eq(bad.length, 0, `every numeric figure uses U+2212, never a hyphen (${bad.slice(0, 5).join(", ")})`);
    eq(errors.length, 0, `the lead walk throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, null, { ticker: "ZZZ", boards: { long: { deep: 1, rows: [{ t: "QQQ", r: 1, s: 5, dp: 1 }] } },
      events: { gateOrigin: "2026-09-03", gateDays: 12, rows: [{ t: "ZZZ", d: "2026-09-08", dte: 5, st: "gated", s: null }] } });
    await page.waitForFunction(() => document.getElementById("ftStatus").textContent.length > 8, null, { timeout: 5000 });
    const got = await page.evaluate(() => ({ text: document.getElementById("ftStatus").textContent,
      why: (() => { const b = document.querySelector("#ftPx .ui-silent [data-info]"); if (!b) return ""; window.FlowsUI.openInfo(b); return document.getElementById("fxPop").innerText; })() }));
    ok(/tonight's run/.test(got.text) && /tonight's run/.test(got.why), `a pending card is a key tonight's run will write, and says so in the status line and behind Why (${got.text})`);
    eq(page._requested.filter((u) => u.startsWith("events")).length, 0,
       "and the page no longer reconstructs the funnel from the earnings calendar: the Worker classifies a missing card (gated, not covered, unknown) and serves the gated name a lite card with its report date, which flows-worker-contract proves");
    eq(errors.length, 0, `the pending branch throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    for (const [hash, want] of [["m-gamma", "m-gamma"], ["panel-vanna", "m-hedge"], ["panel-darkpool", "m-tape"], ["m-worlds", "m-worlds"]]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, full, { hash, settle: 600 });
      const got = await page.evaluate((want) => {
        const t = document.getElementById(want);
        const bar = document.getElementById("fxBar");
        return { scrolled: scrollY, top: t.getBoundingClientRect().top, bar: bar ? bar.getBoundingClientRect().bottom : 0, focused: document.activeElement === t };
      }, want);
      ok(got.scrolled > 100, `#${hash} scrolls the page to ${want} (${Math.round(got.scrolled)}px)`);
      ok(got.top >= got.bar - 1, `and lands below the sticky bar rather than under it (module ${Math.round(got.top)}, bar ${Math.round(got.bar)})`);
      ok(got.focused, "and focus follows the jump, so a keyboard reader continues from the module");
      eq(errors.length, 0, `a deep link throws nothing (${errors.join("; ")})`);
      await page.close();
    }
    {
      const page = await browser.newPage({ viewport: { width: 1440, height: 820 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, full, { hash: "ftGrid", glance: true });
      await page.waitForTimeout(200);
      const got = await page.evaluate(() => ({ shown: !document.getElementById("ftGrid").hidden, dive: !document.getElementById("ftDive").hidden, label: document.querySelector("#ftDock .ft-dock-a").textContent }));
      ok(got.shown && got.dive && /Back to one screen/.test(got.label), "a shared #ftGrid link opens the page with every module shown and the toggle reading back to one screen");
      eq(errors.length, 0, `and throws nothing (${errors.join("; ")})`);
      await page.close();
    }
    {
      const dteOf = new Map(full.engine.expiries.map((e) => [e.expiry, (e.dte || "?") + "d"]));
      const run = async (patch, expiry) => {
        const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        await mount(page, full, { glance: true, patch: patch ? { "flows-ticker.js": patch } : undefined });
        const open = async (mod) => {
          if (await page.evaluate(() => !!document.querySelector(".ft-sheet-tab"))) await page.locator('.ft-sheet-tab[data-mod="' + mod + '"]').evaluate((b) => b.click());
          else await page.click('#ftDock [data-mod="' + mod + '"]');
          await page.waitForFunction((mod) => { const t = document.querySelector('.ft-sheet-tab[aria-selected="true"]'); return t && t.dataset.mod === mod; }, mod, { timeout: 5000 });
          await settleMotion(page);
        };
        const drawn = () => page.waitForFunction(() => document.querySelector("#m-worlds svg[role=img]"), null, { timeout: 15000 }).catch(() => {});
        const seen = () => page.evaluate(() => ({ segs: [...document.querySelectorAll("#m-worlds .ui-seg-i")].map((b) => b.textContent.trim()), on: (document.querySelector("#m-worlds .ui-seg-i[aria-selected=true]") || {}).textContent, svg: !!document.querySelector("#m-worlds svg[role=img]") }));
        await open("m-worlds");
        const fresh = await seen();
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => !document.querySelector(".ft-sheet-tab"), null, { timeout: 5000 }).catch(() => {});
        const other = fresh.segs.find((l) => l !== fresh.on && [...dteOf.values()].includes(l));
        const iso = expiry === undefined ? [...dteOf].find(([, l]) => l === other)[0] : expiry;
        await page.evaluate((iso) => document.dispatchEvent(new CustomEvent("ft:expiry", { bubbles: true, detail: { expiry: iso, source: "surface" } })), iso);
        await open("m-worlds");
        await drawn();
        const jumped = await seen();
        let kept = null;
        if (expiry === undefined) {
          const third = jumped.segs.find((l) => l !== jumped.on && l !== other);
          if (third) {
            await page.locator("#m-worlds .ui-seg-i", { hasText: new RegExp("^" + third + "$") }).evaluate((b) => b.click());
            await page.waitForFunction((l) => { const v = document.querySelector("#m-worlds .ft-view"); return v && v.dataset.view === l; }, third, { timeout: 15000 });
            await settleMotion(page);
            await open("m-hedge");
            const at = await page.evaluate(() => { document.querySelector('.ft-sheet-tab[data-mod="m-worlds"]').click(); return (document.querySelector("#m-worlds .ui-seg-i[aria-selected=true]") || {}).textContent; });
            await settleMotion(page);
            kept = { want: third, at, got: (await seen()).on };
          }
        }
        await page.close();
        return { fresh, other, jumped, kept, errors };
      };
      const good = await run(null);
      ok(good.fresh.segs.length >= 2 && good.other, `Two worlds offers two horizons or more on the engine card (${good.fresh.segs.join(",")})`);
      ok(good.fresh.on && good.fresh.on !== good.other, `a sheet opened with no page expiry picked starts on its own default horizon (${good.fresh.on})`);
      eq(good.jumped.on, good.other, `a sheet opened after the reader picked an expiry on the page starts on that expiry's horizon (${good.jumped.on})`);
      ok(good.jumped.svg, "and the chart is drawn for it");
      eq([good.kept.at, good.kept.got].join(), [good.kept.want, good.kept.want].join(), `a horizon the reader picks inside the sheet is kept when the sheet is left and opened again, as it opens and once it is still (${good.kept.at}, ${good.kept.got})`);
      eq(good.errors.length, 0, `the jump throws nothing (${good.errors.join("; ")})`);
      const outside = await run(null, "2031-01-17");
      eq(outside.jumped.on, outside.fresh.on, "an expiry that is not one of the kept horizons leaves the lead horizon selected");
      eq(outside.errors.length, 0, "and throws nothing");
      const SEAT = 'if (id === "m-worlds" && GLANCE.worlds && GLANCE.expiry) GLANCE.worlds(GLANCE.expiry);';
      const GO = 'if (seg) seg.pick(i); show(i, true);';
      const PICK = ' && !PICKED.has("Horizon")';
      for (const [why, patch, check] of [
        ["the sheet never asks Two worlds to follow the page", [[SEAT, ""]], (r) => r.jumped.on === r.other],
        ["the redraw that leaves the segmented knob where it was", [[GO, "show(i, true);"]], (r) => r.jumped.on === r.other],
        ["a jump that overrides the reader's own horizon", [[PICK, ""]], (r) => r.kept && r.kept.at === r.kept.want && r.kept.got === r.kept.want],
      ]) {
        const r = await run(patch);
        ok(!check(r), `the planted build "${why}" fails the Two worlds assertions`);
      }
    }
    for (const bad of ["<img src=x onerror=alert(1)>", "panel-", "%E0%A4%A", "m-nothing"]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, full, { hash: bad });
      ok(await page.evaluate((n) => document.querySelectorAll("#ftGrid > section:not(#m-ideas)").length === n, MODULES.length), `a hash of ${JSON.stringify(bad)} paints the page anyway`);
      eq(errors.length, 0, `and throws nothing (${errors.join("; ")})`);
      await page.close();
    }
  }

  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, full);
    const used = await page.evaluate(() => {
      const out = new Set();
      for (const el of document.querySelectorAll("#ftHero *, #ftVerdict *, #ftGrid *, #ftPicker *")) if (!(el instanceof SVGElement)) for (const c of el.classList) out.add(c);
      return [...out];
    });
    const has = (css, c) => new RegExp("\\." + c.replace(/[-]/g, "\\-") + "(?![\\w-])").test(css);
    const ftMissing = used.filter((c) => c.startsWith("ft-") && !has(TICKER_CSS, c) && !/^ft-(lg|md)\d+$/.test(c));
    eq(ftMissing.length, 0, `every ft- class the page's HTML carries resolves to a rule in the route stylesheet — SVG marks are styled by their own presentation attributes, so their classes are identity hooks (${ftMissing.join(", ")})`);
    const spans = used.filter((c) => /^ft-(lg|md)\d+$/.test(c));
    ok(spans.every((c) => has(TICKER_CSS, c)), `and every span class the modules carry is one the grid actually lays out (${spans.join(", ")})`);
    const uiHooks = new Set([...UI_SRC.matchAll(/querySelector(?:All)?\("\.(ui-[\w-]+)"\)/g)].map((m) => m[1]));
    const uiMissing = used.filter((c) => c.startsWith("ui-") && !has(FLOWS_CSS, c) && !has(TICKER_CSS, c) && !uiHooks.has(c));
    eq(uiMissing.length, 0, `every ui- class the page emits resolves to a rule in the shared stylesheet, or is a hook the foundation itself queries (${uiMissing.join(", ")})`);
    ok(!/#[0-9a-fA-F]{3,8}\b/.test(TICKER_CSS.replace(/url\([^)]*\)/g, "")), "the route stylesheet carries no raw hex colour: tokens only");
    ok(/@container/.test(TICKER_CSS), "and lays its modules out with container queries");
    const sheets = await page.evaluate(() => ({ styles: document.querySelectorAll("style").length, adopted: (document.adoptedStyleSheets || []).length }));
    eq(sheets.adopted, 0, "the controller adopts no stylesheet at runtime");
    const hits = await page.evaluate(() => {
      const hit = (el) => {
        const r = el.getBoundingClientRect();
        const after = getComputedStyle(el, "::after");
        const ext = after && after.content !== "none" && after.position === "absolute" ? { t: -parseFloat(after.top) || 0, b: -parseFloat(after.bottom) || 0, l: -parseFloat(after.left) || 0, r: -parseFloat(after.right) || 0 } : { t: 0, b: 0, l: 0, r: 0 };
        return [Math.round(r.height + Math.max(0, ext.t) + Math.max(0, ext.b)), Math.round(r.width + Math.max(0, ext.l) + Math.max(0, ext.r))];
      };
      const pick = (sel) => [...document.querySelectorAll(sel)].filter((n) => n.getBoundingClientRect().width > 0).map((n) => [sel, n.textContent.trim().slice(0, 12), ...hit(n)]);
      return [...pick("#ftGrid .ui-seg-i"), ...pick("#ftHero .ui-gchip"), ...pick("#ftGrid .ui-mod-h .ui-info"), ...pick(".ft-more"), ...pick("#ftHc .ui-seg-i")];
    });
    ok(hits.length > 20, `the 44px sweep measured the page's primary controls (${hits.length})`);
    for (const [sel, text, hgt, wid] of hits) ok(hgt >= 44 && wid >= 24, `${sel} "${text}": at least 44px of hit height on a coarse pointer (${hgt}×${wid})`);
    const ground = await page.evaluate(() => {
      const raw = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
      const hex = raw.replace("#", "");
      const n = hex.length === 3 ? [...hex].map((c) => parseInt(c + c, 16)) : [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2];
    });
    ok(ground > 0 && ground < 40, `--bg resolves to a dark ground (${ground.toFixed(2)} of 255)`);
    const strip = async () => page.evaluate(() => {
      const el = document.querySelector(".ft-ideas");
      const cs = getComputedStyle(el);
      return { hides: el.scrollWidth - el.clientWidth, left: el.scrollLeft, cls: el.className, mask: cs.maskImage || cs.webkitMaskImage || "none" };
    });
    const at0 = await strip();
    ok(at0.hides > 40, `at 390px the ideas row is a carousel that hides ${at0.hides}px`);
    ok(/is-cut-end/.test(at0.cls) && !/is-cut-start/.test(at0.cls) && /gradient/.test(at0.mask), "at its start it fades ONLY the end, where content is hidden — a reader is told to swipe, and told which way");
    await page.evaluate(() => { const el = document.querySelector(".ft-ideas"); el.scrollLeft = el.scrollWidth; el.dispatchEvent(new Event("scroll")); });
    await page.waitForTimeout(150);
    const atEnd = await strip();
    ok(/is-cut-start/.test(atEnd.cls) && !/is-cut-end/.test(atEnd.cls), "at its end it fades ONLY the start — a permanent fade over the last card would tell a reader to swipe toward nothing");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(300);
    const wide = await strip();
    ok(wide.hides <= 1 && !/gradient/.test(wide.mask), "at desktop width the three ideas sit side by side with no fade at all");
    eq(errors.length, 0, `the chrome sweep throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const { fitGarch } = await import("../shared/flows-garch.js");
    let seed = 0x9E3779B9 ^ 3;
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const base = withChain[0];
    const ivr = base.panels.volContext && base.panels.volContext.ivRank && Array.isArray(base.panels.volContext.ivRank.rows) ? base.panels.volContext.ivRank.rows.map((r) => r.date).sort() : [];
    ok(ivr.length > 4, `the fixture carries an implied-volatility history for the fit to sit on (${ivr.length} rows)`);
    const end = Date.parse(ivr[ivr.length - 1] + "T00:00:00Z");
    const dayOf = (i) => new Date(end - (1500 - i) * 86400000).toISOString().slice(0, 10);
    const px = [100], dates = [dayOf(0)];
    let s2 = 1;
    for (let i = 1; i <= 1500; i++) {
      const u1 = rnd() || 1e-9, u2 = rnd();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * (rnd() < 0.08 ? 3 : 1) / Math.sqrt(0.92 + 0.08 * 9);
      const e = Math.sqrt(s2) * z;
      px.push(px[px.length - 1] * Math.exp(e / 100));
      s2 = 0.05 + 0.1 * e * e + 0.85 * s2;
      dates.push(dayOf(i));
    }
    const fitted = clone(withChain[0]);
    fitted.panels.context = { ...(fitted.panels.context || {}), status: "ok", garch: fitGarch(px, dates) };
    const g0 = fitted.panels.context.garch;
    ok(g0.status === "ok" && g0.dist === "skewt" && g0.converged === true, `the fixture carries a converged skewed-t fit (${g0.status}, ${g0.dist})`);
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, fitted);
    const t = await modInfo(page, "m-vol");
    ok(/GARCH\(1,1\), Hansen skewed t/.test(t) && !/GED/.test(t), "the volatility disclosure names the density fitted, and carries no trace of the GED");
    const cells = ["GARCH vol last session", "GARCH vol next session", "GARCH vol long run", "Tail shape ν", "Skew λ", "α + β", "α", "β", "ω"];
    let last = -1;
    for (const c of cells) { const at = t.indexOf("\n" + c + "\n"); ok(at > last, `the fit's cell "${c}" is stated, in the fixed order: levels, then shape, then the recursion's own`); last = at; }
    ok(t.includes("\nTail shape ν\n" + g0.nu.toFixed(1) + "\n"), "the tail shape prints to one decimal");
    ok(t.includes("\nSkew λ\n" + (g0.lambda > 0 ? "+" : g0.lambda < 0 ? "−" : "") + Math.abs(g0.lambda).toFixed(2) + "\n"), "the skew prints to two decimals with a real minus sign");
    ok(/penalised maximum likelihood with variance targeting/.test(t) && /winsorised at 10 robust standard deviations/.test(t), "the disclosure names the method and the winsorising");
    ok(/next-session cell is the recursion's own state/.test(t) && /RiskMetrics EWMA at 0\.94/.test(t) && /long-run cell is a measurement/.test(t), "and explains the next-session cell and the reference path");
    await pickView(page, "m-vol", "History");
    await page.waitForFunction(() => document.querySelectorAll("#m-vol .ft-cbox path[stroke-dasharray]").length >= 1, null, { timeout: 10000 }).catch(() => {});
    const hist = await page.evaluate(() => ({ dashed: document.querySelectorAll("#m-vol .ft-cbox path[stroke-dasharray]").length, legend: document.querySelector("#m-vol .ft-leg-row").innerText }));
    ok(hist.dashed >= 1 && /EWMA\(0\.94\)/.test(hist.legend) && /GARCH vol/.test(hist.legend), `the history view draws the conditional-volatility path and its EWMA reference, dashed, and names both (${JSON.stringify(hist)})`);
    const broken = clone(fitted);
    broken.panels.context.breaks = [{ date: "2026-04-06", ratio: 0.0426, before: 117, volumeRatio: 20.5, shape: "split" }];
    await mount(page, broken);
    const brk = /The feed’s history steps on 2026-04-06 \(close ×0\.0426, volume ×21 against the sessions before, the shape of an unadjusted split\), so the 117 sessions before it are cut/;
    ok(brk.test(await modInfo(page, "m-vol")), "a history break is named on the volatility disclosure with its date, the price and volume steps, its shape and the sessions cut");
    const older = clone(fitted);
    delete older.panels.context.garch.dist; delete older.panels.context.garch.lambda; delete older.panels.context.garch.nextVol;
    older.panels.context.garch.nu = 1.3;
    await mount(page, older);
    const pre = await modInfo(page, "m-vol");
    ok(!/\nTail shape ν\n|\nSkew λ\n|\nGARCH vol next session\n/.test(pre), "a card fitted before the skewed t shows no shape, skew or next-session figure");
    ok(/fitted before the skewed t/.test(pre) && /predates the skewed-t/.test(pre) && !/Hansen/.test(pre), "and says so instead of naming a density that was not fitted");
    eq(errors.length, 0, `the GARCH readings throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(withChain.find((c) => !c.engine) || withChain[0]);
    delete card.engine;
    const neuron = {
      status: "ok", scope: "X", llm: true, model: "m", generatedAt: "2026-09-22T09:41:00.000Z", summary: "A summary sentence without figures. And a second one for the disclosure.",
      provenance: "Wording by m; figures measured by the pipeline.",
      ideas: [
        { title: "Put wall credit", structure: "put credit spread", direction: "bullish", thesis: "Thesis one.", invalidation: "a close below the put wall", horizon: "ten sessions", restsOn: ["gamma", "levels"], robustness: 3, robustnessWord: "robust", fromState: true },
        { title: "Front straddle", structure: "long straddle", direction: "neutral", thesis: "Thesis two.", invalidation: "the range holding", horizon: "the front expiry", restsOn: ["volContext", "calendar"], robustness: 2, robustnessWord: "fair" },
      ],
      context: { version: 2, sessionDate: "2026-09-21", expectedSession: "2026-09-21", stale: false, coverage: { features: 24, read: 20, quiet: 1, withheld: 3, robust: 8, fair: 10, weak: 3 },
        state: { version: 1, state: "amplifying", word: "Amplifying", direction: "bullish", flow: "bullish", confidence: 2, premium: "rich", chip: "Amplifying · short gamma, flow bullish, to the flip 44.59",
          preferred: ["put credit spread", "call debit spread"], avoid: ["iron condor", "call credit spread"], invalidation: { kind: "max_pain", px: 42.5, label: "Max pain" }, target: null,
          bound: { kind: "gamma_flip", px: 44.59, label: "Gamma flip" }, horizon: { kind: "priced_sessions", value: 10, low: 39.63, high: 46.83, days: null }, stale: false, notes: [], drivers: [] },
        features: [{ key: "gamma", title: "Gamma convexity" }, { key: "levels", title: "Key levels & distance to spot" }, { key: "volContext", title: "Volatility context" }, { key: "calendar", title: "Gamma roll-off" }] },
    };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { neuron });
    const got = await page.evaluate(() => ({
      line: document.getElementById("ftVerdictT").textContent,
      ideas: [...document.querySelectorAll("#ftVerdict .ft-idea")].map((a) => ({ title: a.querySelector(".ft-idea-t").textContent, on: a.querySelectorAll(".ui-bars i.is-on").length, dots: a.querySelectorAll(".ui-bars i").length,
        dir: a.querySelector(".ft-dir").getAttribute("aria-label"), tags: [...a.querySelectorAll(".ui-tag")].map((t) => t.textContent), slots: [...a.querySelectorAll(".ft-slots .ft-slot")].filter((x) => x.querySelector(".ui-dash .ui-state[data-state=unavailable]") && !/\d/.test(x.querySelector(".ft-slot-v").textContent)).length })),
      lit: [...document.querySelectorAll("#ftVerdict .ui-bars i.is-on")].every((i) => { const bg = getComputedStyle(i).backgroundColor; return bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent"; }),
      chip: (document.getElementById("ftStateChip") || {}).textContent, cov: (document.getElementById("ftNeuronCov") || {}).textContent,
      meta: [...document.querySelectorAll("#ftStateMeta dt")].map((d, i) => [d.textContent, document.querySelectorAll("#ftStateMeta dd")[i].textContent]),
      tag: [...document.querySelectorAll("#ftVerdict .ft-v-meta .ui-tag")].map((t) => t.textContent) }));
    eq(got.line, "A summary sentence without figures.", "the verdict is ONE sentence; the rest waits behind More");
    eq(got.ideas.length, 2, "both vetted ideas are drawn");
    eq(got.ideas.map((i) => i.title).join(" | "), "Put credit spread | Long straddle", "in the order the server ranked them, titled by structure");
    ok(got.ideas[0].on === 3 && got.ideas[0].dots === 3 && got.ideas[1].on === 2, "a robust idea lights all three bars, a fair one two of three");
    ok(got.lit, "and every lit bar has a painted background, so the grade is visible and not a token that never resolved");
    eq(got.ideas[0].dir, "Bullish", "the direction is carried by the idea's badge, with its word for a screen reader");
    ok(got.ideas[0].tags.includes("Implied state"), "the state's own idea says where it came from");
    ok(got.ideas.every((i) => i.slots === 3), `an unpriced idea shows the unavailable glyph in each of its three price slots, never a figure from nowhere and never a wait for a pricing that will not come (${got.ideas.map((i) => i.slots).join(", ")})`);
    ok(got.tag.includes("Amplifying"), "the implied state is named beside the stance");
    eq(got.chip, "Amplifying · short gamma, flow bullish, to the flip 44.59", "and More quotes the chip the server wrote");
    assert.deepEqual(got.meta, [["Flow", "bullish"], ["Premium", "rich"], ["Prefer", "put credit spread · call debit spread"], ["Avoid", "iron condor · call credit spread"], ["Ends past", "max pain 42.50"], ["Horizon", "10 sessions"]],
      "with the flow, the premium, the structures it prefers and rules out, where it ends and how long it runs"); checks++;
    ok(/Neuron read 20 of 24 features/.test(got.cov) && /nothing here is advice/.test(got.cov) && /8 robust · 10 fair · 3 weak · 3 withheld/.test(got.cov), "the coverage line states what was read, counts each grade and disclaims advice");
    const ideaInfo = await infoText(page, "#ftVerdict .ft-idea .ft-idea-t");
    ok(/Gamma convexity · Key levels & distance to spot/.test(ideaInfo), "the features an idea rests on are named by their titles, joined by a middle dot");
    await page.click("#ftVerdict .ft-more");
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => document.getElementById("ftVerdictX").classList.contains("is-open") && /second one/.test(document.getElementById("ftVerdictX").innerText)), "More opens the rest of the summary");
    eq(errors.length, 0, `the Neuron paints throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    const st = card.engine.structures.find((s) => new Set((s.legs || []).map((l) => l.expiry)).size === 1) || card.engine.structures[0];
    const facts = card.engine.facts.filter((f) => typeof f.v === "number" && f.g > 0).slice(0, 2);
    const neuron = { status: "ok", scope: card.ticker, llm: true, model: "m", generatedAt: "2026-09-22T09:41:00.000Z", engine: true, verdict: "harvest-rich-premium", verdictWord: "Harvest rich premium", claims: [], refused: [],
      summary: "A summary sentence without figures.", provenance: "Figures, facts and structures computed by the engine; the summary is deterministic.",
      ideas: [{ structure: st.id, verdict: "harvest-rich-premium", word: "Harvest rich premium", because: facts.map((f) => f.id), grade: 2, from: "model" }, { structure: "S99", verdict: null, word: null, because: [], grade: 1, from: "engine" }],
      context: { version: 3, sessionDate: card.sessionDate, expectedSession: card.sessionDate, stale: false, coverage: { features: 24, read: 20, quiet: 1, withheld: 3, robust: 8, fair: 10, weak: 3 }, state: null, features: [] } };
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { neuron });
    const got = await page.evaluate(() => [...document.querySelectorAll("#ftVerdict .ft-idea")].map((a) => ({ title: (a.querySelector(".ft-idea-t") || {}).textContent, tags: [...a.querySelectorAll(".ui-tag")].map((t) => t.textContent),
      on: a.querySelectorAll(".ui-bars i.is-on").length, legs: a.querySelectorAll(".ft-leg").length, pay: !!a.querySelector(".ft-idea-pay svg"), silent: !!a.querySelector(".ui-silent"), text: a.innerText })));
    const pc = (v) => (v >= 0.995 ? ">99%" : v < 0.005 ? "<1%" : Math.round(v * 100) + "%");
    const usd = (v) => (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(Math.abs(v) < 10 ? 2 : 0);
    ok(await page.evaluate(() => [...document.querySelectorAll("#ftVerdict .ft-v-meta .ui-tag")].some((t) => t.textContent === "Harvest rich premium")), "the verdict word the server attached heads the verdict");
    eq(got[0].title, st.family.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()), "an engine idea is titled by its structure family, read off the card's own structure");
    ok(got[0].tags.includes("Harvest rich premium"), "and carries the verdict word the server vetted");
    eq(got[0].on, 2, "and lights the grade the server vetted");
    eq(got[0].legs, st.legs.length, "every leg of the priced structure is listed with its strike, expiry and delta");
    ok(got[0].pay, "and its priced payoff is drawn from the engine's own points");
    ok(got[0].text.includes(pc(st.prob.popQ)) && got[0].text.includes(pc(st.prob.popP)), "the chance of profit on the smile (Q) and in the real world (P) are the engine's own figures");
    const meta = await infoText(page, "#ftVerdict .ft-idea .ft-idea-t");
    ok(meta.includes("Q " + pc(st.prob.popQ) + " · P " + pc(st.prob.popP)), "its disclosure states both chances of profit");
    ok(meta.includes(usd(st.ev.p) + " real world · " + usd(st.ev.q) + " on the smile"), "and the expected P&L in both worlds");
    ok(meta.includes(st.lossUnbounded ? "unbounded" : usd(st.maxLoss)), "and the max loss");
    ok(facts.every((f) => meta.includes(f.id)), "and names the facts it rests on by id with their values");
    ok(/model's pick/i.test(meta), "and who picked it");
    ok(got[1].silent && /engine ranking/i.test(got[1].text), "an id the card no longer carries is drawn as a silence tagged by who ranked it");
    ok(/not on the card this page holds/.test(await infoText(page, "#ftVerdict .ft-idea:nth-child(2) .ui-silent")), "and says the structure is missing rather than drawing it with figures from nowhere");
    const src = TICKER_SRC.slice(TICKER_SRC.indexOf("  function clipTo(pts, a, b) {"));
    let depth = 0, end = 0, seen = 0;
    for (let i = 0; i < src.length; i++) { if (src[i] === "{") { depth++; seen++; } else if (src[i] === "}") { depth--; if (!depth && seen > 1 && src.slice(i + 1, i + 40).includes("function ideaFacts")) { end = i + 1; break; } } }
    const exact = await page.evaluate(({ code, st }) => {
      const num = window.FlowsUI.num, numOr = (...a) => { for (const v of a) if (num(v) !== null) return v; return null; }, LOT = 100;
      const pp = new Function("num", "numOr", "LOT", code + "\nreturn payoffPoints;")(num, numOr, LOT);
      const S = st.legs[0].k;
      const r = pp(st, S);
      if (!r) return null;
      const ys = r.points.map((p) => p[1]);
      return { exact: r.exact, max: Math.max(...ys), min: Math.min(...ys), cross: r.points.filter((p, i) => i && Math.sign(p[1]) !== Math.sign(r.points[i - 1][1])).length };
    }, { code: src.slice(0, end), st });
    ok(exact && exact.exact, "a single-expiry structure's payoff is the exact piecewise expiry value, not a sampled curve");
    if (exact && !st.profitUnbounded) ok(Math.abs(exact.max - st.maxProfit) <= 1, `and its top is the engine's own max profit ($${exact.max.toFixed(0)} against $${st.maxProfit.toFixed(0)})`);
    if (exact && !st.lossUnbounded) ok(Math.abs(exact.min - st.maxLoss) <= 1, `and its floor the engine's own max loss, which the engine signs as the payoff's minimum ($${exact.min.toFixed(0)} against $${st.maxLoss.toFixed(0)})`);
    const worlds = await page.evaluate(() => {
      const m = [...document.querySelectorAll("#m-worlds .ui-metric")].map((n) => n.innerText.split("\n").filter(Boolean));
      return { metrics: m, svg: !!document.querySelector("#m-worlds svg[role=img]"), seg: [...document.querySelectorAll("#m-worlds .ui-seg-i")].map((b) => [b.textContent, b.getAttribute("aria-selected")]) };
    });
    ok(worlds.svg, "Two worlds draws the implied and real-world distributions on one price axis");
    const sel = worlds.seg.find((s) => s[1] === "true");
    ok(sel && sel[0] === (card.engine.expiries.find((e) => e.expiry === st.expiry) || {}).dte + "d", `it opens on the lead idea's own expiry (${sel && sel[0]})`);
    const lead = worlds.metrics.find((m) => m[0] === "Lead PoP");
    ok(lead && lead[1] === pc(st.prob.popP), `and the lead idea's real-world chance of profit is the engine's own figure (${lead && lead[1]})`);
    eq(errors.length, 0, `the engine ideas and Two worlds throw nothing (${errors.join("; ")})`);
    await page.close();

    const popLine = TICKER_SRC.split("\n").find((l) => l.includes("const popText = "));
    ok(!!popLine, "the page has one formatter for a chance of profit");
    const popBuild = (line) => new Function("num", "DASH", line + "\nreturn popText;")((v) => (typeof v === "number" && Number.isFinite(v) ? v : null), "\u2014");
    const popFails = (line) => {
      const f = popBuild(line);
      const table = [[1, ">99%"], [0.996, ">99%"], [0.995, ">99%"], [0.9949, "99%"], [0.5, "50%"], [0.004, "<1%"], [0.005, "1%"], [0, "<1%"], [NaN, "\u2014"], [null, "\u2014"], [1.2, "\u2014"], [-0.1, "\u2014"]];
      return table.filter(([v, want]) => f(v) !== want);
    };
    eq(popFails(popLine).length, 0, "a chance of profit of 0.995 or more reads >99% and under 0.005 reads <1%: a model probability is never printed as certain or impossible");
    for (const [why, from, to] of [
      ["the plain rounding it replaced", "v >= 0.995 ? \">99%\" : v < 0.005 ? \"<1%\" : Math.round(v * 100) + \"%\"", "Math.round(v * 100) + \"%\""],
      ["the upper edge at 0.999", "v >= 0.995 ?", "v >= 0.999 ?"],
      ["the lower edge at 0.001", "v < 0.005 ?", "v < 0.001 ?"],
      ["a probability above one printed", "|| v < 0 || v > 1 ?", "?"],
    ]) {
      ok(popLine.includes(from), `the planted build "${why}" targets text that exists`);
      ok(popFails(popLine.replace(from, to)).length > 0, `and the table fails the planted build "${why}"`);
    }
    const edge = clone(full);
    const eSt = edge.engine.structures.find((x) => new Set((x.legs || []).map((l) => l.expiry)).size === 1) || edge.engine.structures[0];
    eSt.prob.popQ = 0.9961;
    eSt.prob.popP = 0.0032;
    const epage = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    await mount(epage, edge, { neuron: { status: "ok", scope: edge.ticker, llm: false, engine: true, verdict: null, claims: [], refused: [], summary: "s", ideas: [{ structure: eSt.id, verdict: null, word: null, because: [], grade: 2, from: "engine" }], context: { version: 3, sessionDate: edge.sessionDate, expectedSession: edge.sessionDate, stale: false, coverage: { features: 1, read: 1, quiet: 0, withheld: 0, robust: 1, fair: 0, weak: 0 }, state: null, features: [] } } });
    const edgeText = await epage.evaluate(() => (document.querySelector("#ftVerdict .ft-idea .ft-slot-v") || {}).innerText || "");
    ok(/>99%/.test(edgeText) && /<1%/.test(edgeText) && !/100%|\b0%/.test(edgeText), `a 99.61% and a 0.32% chance of profit print as >99% and <1% on the idea card (${edgeText.replace(/\s+/g, " ")})`);
    await epage.close();
  }

  {
    const lead = "This card describes an earlier session than the last closed one, so every grade is capped at weak.";
    ok(TICKER_SRC.includes(JSON.stringify(lead)), "the page recognises the Neuron's staleness lead-in by its exact wording");
    ok(NEURON.deterministicSummary({ stale: true, features: [{ key: "gamma", say: "A reading.", robustness: 1 }] }).startsWith(lead + " "),
      "and that wording is the one the Neuron writes, so a rephrasing on either side fails here rather than painting the caveat as the verdict");
    const card = clone(full);
    const back = new Date(Date.parse(card.sessionDate + "T12:00:00Z") - 7 * 864e5).toISOString().slice(0, 10);
    card.sessionDate = back;
    const graded = card.engine.structures.find((s) => card.engine.ideas.includes(s.id) && s.grade > 1);
    ok(graded, "an emitted engine idea grades above 1, so the cap has something to cap");
    card.engine.ideas = [graded.id].concat(card.engine.ideas.filter((id) => id !== graded.id));
    const lp = card.engine.structures.find((s) => s.id === card.engine.ideas[0]);
    lp.ev = { ...(lp.ev || {}), p: null };
    lp.prob = { ...(lp.prob || {}), popP: null };
    const neuron = { status: "ok", scope: card.ticker, llm: false, model: null, generatedAt: card.generatedAt, engine: true, verdict: null, verdictWord: null, claims: [], refused: [], ideas: [],
      summary: lead + " Dealers are short gamma above the flip. A second sentence.", provenance: "Figures, facts and structures computed by the engine; the summary is deterministic.",
      context: { version: 3, sessionDate: back, expectedSession: card.sessionDate, stale: true, coverage: null, state: null, features: [] } };
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { neuron });
    const got = await page.evaluate(() => ({
      line: document.getElementById("ftVerdictT").textContent,
      stale: [...document.querySelectorAll("#ftVerdict .ft-v-meta .ui-state")].map((b) => b.dataset.state),
      more: document.getElementById("ftVerdictX").textContent,
      bars: [...document.querySelectorAll("#ftVerdict .ft-idea")].map((a) => a.querySelectorAll(".ui-bars i.is-on").length),
      slots: [...document.querySelectorAll("#ftVerdict .ft-idea")][0] ? [...[...document.querySelectorAll("#ftVerdict .ft-idea")][0].querySelectorAll(".ft-slot-v")].map((v) => ({ text: v.textContent, dash: [...v.querySelectorAll(".ui-state")].map((b) => b.dataset.state) })) : [],
      key: (document.querySelector("#ftVerdict .ft-ideas-k") || {}).innerText || "",
    }));
    eq(got.line, "Dealers are short gamma above the flip.", "a stale card's verdict is the reading, not the staleness caveat in front of it");
    ok(got.stale.includes("stale"), "the caveat becomes the stale glyph beside the stance, its sentence one tap away");
    ok(got.more.includes(lead), "and the sentence itself still stands in More, verbatim");
    ok(got.bars.length && got.bars.every((n) => n <= 1), `a card a session behind caps every idea's grade at 1, as the Neuron's caveat says (${got.bars.join(", ")})`);
    const gi = await infoText(page, "#ftVerdict .ft-idea .ft-idea-t");
    ok(/\nGrade\n1 of 3, capped at 1 because this card describes an earlier session/.test(gi), "and the idea's disclosure says why its grade is 1");
    ok(!got.slots.some((s) => /\+—|\+—/.test(s.text)), `a null expected P&L is never printed as a signed dash (${got.slots.map((s) => s.text).join(" | ")})`);
    ok(got.slots[0] && got.slots[0].dash.includes("unavailable"), "an unpublished real-world chance of profit is a dash carrying its state");
    ok(got.slots[1] && got.slots[1].dash.includes("unavailable") && !/\d/.test(got.slots[1].text), "and so is an unpublished expected P&L, with no figure beside it");
    ok(/At expiry/.test(got.key) && /Today/.test(got.key) && /Implied/.test(got.key) && /Real world/.test(got.key), `the ideas carry one key for their two payoff lines and their two worlds (${got.key.replace(/\n/g, " | ")})`);
    eq(errors.length, 0, `the stale engine verdict throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card);
    const usd = (v) => (v > 0 ? "+" : "") + (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(Math.abs(v) < 10 ? 2 : 0);
    const pays = await page.evaluate(() => [...document.querySelectorAll("#ftVerdict .ft-idea[data-structure]")].map((a) => ({ id: a.dataset.structure,
      labels: [...a.querySelectorAll(".ft-idea-pay svg text.tx-b")].map((t) => t.textContent) })));
    ok(pays.length > 0, "the engine ideas draw priced payoffs");
    for (const p of pays) {
      const st = card.engine.structures.find((s) => s.id === p.id);
      if (!st.profitUnbounded && typeof st.maxProfit === "number") ok(p.labels.includes(usd(st.maxProfit)), `${st.family}: the payoff's top label is the engine's max profit (${p.labels.join(", ")} against ${usd(st.maxProfit)})`);
      if (!st.lossUnbounded && typeof st.maxLoss === "number") ok(p.labels.includes(usd(st.maxLoss)), `${st.family}: and its floor label the engine's max loss, the same figure as the Risk slot, even where the curve is a grid`);
    }
    const w = await page.evaluate(() => {
      const q = document.querySelector("#m-worlds .ft-wq"), p = document.querySelector("#m-worlds .ft-wp");
      const n = (el) => (el ? (el.getAttribute("d").match(/[MLC]/g) || []).length : 0);
      return { q: n(q), p: n(p), segs: document.querySelectorAll("#m-worlds .ui-seg-i").length, hl: [...document.querySelectorAll(".ui-chart .cell-hl")].map((r) => getComputedStyle(r).visibility) };
    });
    ok(w.q > 10 && w.p === w.q, `the implied and real-world curves stand on the same price cells (${w.q} and ${w.p} vertices)`);
    ok(w.segs <= 5, `Two worlds offers at most five horizons, so its header never wraps (${w.segs})`);
    let heads = 0;
    for (const v of ["Contracts", "OI", "Alerts", "Prints"]) {
      if (!(await pickView(page, "m-tape", v))) continue;
      const got = await page.evaluate(() => { const hd = document.querySelector("#m-tape .ft-cbox .ft-lh"); return { list: !!document.querySelector("#m-tape .ft-cbox .ui-list"), head: hd ? hd.innerText.replace(/\s+/g, " ").trim() : null }; });
      if (got.list) { heads++; ok(got.head && got.head.split(" ").length >= 2, `the ${v} list names its columns (${got.head})`); }
    }
    ok(heads >= 2, `at least two tape lists were drawn to check their column names (${heads})`);
    if (await pickView(page, "m-gamma", "Grid")) {
      const hv = await page.evaluate(() => [...document.querySelectorAll("#m-gamma .cell-hl")].map((r) => [r.getAttribute("x"), getComputedStyle(r).visibility]));
      if (hv.length) ok(hv.every(([x, v]) => x !== "-99" || v === "hidden"), "a parked cell highlight is hidden rather than drawn outside the chart, where an overflowing SVG would show it");
    }
    if (await pickView(page, "m-gamma", "Roll-off")) {
      await page.waitForSelector("#m-gamma .ft-cbox svg rect.grow", { state: "attached", timeout: 8000 });
      const ro = await page.evaluate(() => { const svg = document.querySelector("#m-gamma .ft-cbox svg"); const r = svg.querySelector("rect.grow"); const pth = svg.querySelector("path.ln"); const y = pth ? Number(pth.getAttribute("d").split(/[ML ]+/).filter(Boolean)[1]) : null; return { bar: r ? Number(r.getAttribute("y")) : null, step: y }; });
      const sch = (card.panels.calendar && card.panels.calendar.schedule || []).filter((r) => typeof r.share === "number");
      if (sch.length && Math.abs(sch[0].share - sch[0].cumShare) < 1e-9) ok(Math.abs(ro.bar - ro.step) <= 1.5, `the roll-off bars share the cumulative line's scale: the first bar tops out at the first step (${ro.bar} against ${ro.step})`);
    }
    eq(errors.length, 0, `the priced payoffs, worlds and tape heads throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const off = (d) => { const z = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "longOffset" }).formatToParts(new Date(d + "T12:00:00Z")).find((x) => x.type === "timeZoneName").value; return -Number(z.slice(3, 6)); };
    const trtAt = (d, mm) => { const t = ((9 * 60 + 30 + off(d) * 60 + 180 + mm) % 1440 + 1440) % 1440; return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); };
    for (const day of [full.sessionDate, "2026-12-15"]) {
      const card = clone(full);
      card.sessionDate = day;
      const cx = { ...(cardXOf(card.ticker) || {}), ticker: card.ticker, gexPath: { status: "ok", asOf: day, m: [0, 30, 150, 270, 360, 390], g: [1, 2, 3, 2, 1, 0], f: null }, alerts: { status: "ok", n: 1, prem: 5e6, complete: true, dots: [{ k: 100, e: day, cp: "C", m: 60, p: 5e6, a: 0.7, sw: false, op: false }] } };
      await mount(page, card, { cardX: cx });
      ok(await pickView(page, "m-hedge", "Clock"), "the gamma clock view is offered");
      await page.waitForFunction(() => [...document.querySelectorAll("#m-hedge .ft-cbox svg text")].some((t) => /^\d{1,2}:\d{2}/.test(t.textContent.trim())), null, { timeout: 10000 }).catch(() => {});
      const ticks = await page.evaluate(() => [...document.querySelectorAll("#m-hedge .ft-cbox svg text")].map((t) => t.textContent.trim()).filter((t) => /^\d{1,2}:\d{2}/.test(t)));
      const want = [30, 150, 270, 360].map((mm) => trtAt(day, mm));
      eq(ticks.filter((t) => want.includes(t)).sort().join(" "), want.slice().sort().join(" "), `${day}: the gamma clock ticks are Türkiye clock times, 24-hour, of the minutes after the open (${ticks.join(", ")} against ${want.join(", ")})`);
      ok(!ticks.some((t) => /AM|PM/.test(t)), `${day}: and none is a 12-hour Eastern clock`);
      ok(await pickView(page, "m-tape", "Alerts"), "the alerts list is offered");
      const row = await page.evaluate(() => (document.querySelector("#m-tape .ft-cbox .ui-list .ui-row") || document.querySelector("#m-tape .ft-cbox .ui-list")).innerText.replace(/\s+/g, " "));
      ok(row.includes(trtAt(day, 60) + " TRT"), `${day}: an alert row names its time in Türkiye time (${row})`);
    }
    eq(errors.length, 0, `the clock and alert rows throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    card.engine.ideas = [];
    const close = card.engine.structures[0];
    card.engine.noTrade = { code: "ev.none-positive", closest: close.id };
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { neuron: { status: "ok", scope: card.ticker, summary: "One read.", ideas: [], engine: true, context: null } });
    const a = await page.evaluate(() => { const el = document.querySelector("#ftVerdict .ft-aside"); return el ? { text: el.innerText.replace(/\s+/g, " "), code: el.dataset.code, silent: !!el.querySelector(".ui-silent") } : null; });
    ok(a && /Stand aside/.test(a.text) && /priced · No positive edge/.test(a.text), `a card the engine stands aside on says so as a verdict with its count and reason (${a && a.text})`);
    ok(a && !a.silent, "and draws no silence box inside a card: standing aside is a finding");
    ok(a && a.text.includes(close.family.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase())), "the closest structure is named");
    const t = await infoText(page, "#ftVerdict .ft-aside > .ui-info");
    ok(/no structure it priced has a positive expected P&L/.test(t) && t.includes(close.id), "and the disclosure states the rule it failed and the closest structure's figures");
    const idx = clone(full);
    idx.depth = "index"; idx.score = null; idx.conviction = null; idx.fam = {};
    await mount(page, idx);
    const sig = await page.evaluate(() => ({ signal: !!document.getElementById("m-signal"), worlds: !!document.getElementById("m-worlds"), chips: document.querySelectorAll("#ftChips .ui-gchip").length }));
    ok(!sig.signal, "an index dossier carries no score, conviction or family reading, so its Signal module is left out rather than drawn as a silence");
    ok(sig.worlds, "while an index card that does carry an engine block still draws its two worlds");
    eq(sig.chips, 3, "and the hero strip drops the score and conviction chips an index never carries");
    eq(errors.length, 0, `the stand-aside and index paints throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const spy = cards.find((c) => c.depth === "index");
    ok(spy, "the emitter wrote an index dossier to test against");
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const pend = { ...neuronFor(spy), status: "pending", summary: null, ideas: [], note: "Neuron is reading this card now." };
    await mount(page, spy, { neuron: pend, hist: { status: "pending" } });
    const got = await page.evaluate(() => {
      const vis = (n) => n && n.getClientRects().length > 0;
      const segs = (id) => [...document.querySelectorAll("#" + id + " .ui-seg-i")].map((b) => b.textContent.trim());
      return {
        mods: [...document.querySelectorAll("#ftGrid > section")].map((m) => m.id).filter((id) => id !== "m-ideas"),
        read: document.getElementById("ftVerdict").dataset.read,
        line: document.getElementById("ftVerdictT").textContent,
        vStates: [...document.querySelectorAll("#ftVerdict [data-state]")].filter(vis).map((n) => n.dataset.state),
        ideas: document.querySelectorAll("#ftVerdict .ft-idea").length,
        chips: [...document.querySelectorAll("#ftChips .ui-gchip")].map((c) => c.innerText.replace(/\s+/g, " ")),
        gamma: segs("m-gamma"), hedge: segs("m-hedge"), flow: segs("m-flow"), tape: segs("m-tape"),
        tiles: document.querySelectorAll("#m-flow .ui-tile").length,
        flowMets: [...document.querySelectorAll("#m-flow .ui-metric-l")].map((n) => n.textContent),
        rows: [...document.querySelectorAll("#m-context .ft-crow-l")].map((n) => n.textContent),
        unavailable: [...document.querySelectorAll("#ftGrid .ui-silent[data-state=unavailable], #ftGrid .ui-tile [data-state=unavailable], #ftGrid .ft-crow [data-state=unavailable]")].filter(vis).map((n) => (n.closest("[id]") || {}).id + ":" + ((n.closest(".ui-metric") || n).innerText || "").replace(/\s+/g, " ").trim()),
      };
    });
    eq(got.mods.join(" "), "m-worlds m-gamma m-hedge m-vol m-flow m-tape m-context m-volmap m-network", "an index dossier draws the two worlds the engine now prices for an index, leaves out every module an index card never carries (the score, earnings, insiders and short interest), and keeps the volatility map, which reads the fitted expiries an index card carries, and the Flow network, which reads the name's own flagged windows");
    eq(got.read, "card", "a verdict still being worded by the Neuron shows the card's own reading at once");
    ok(/^The greeks imply an? [a-z -]+ state/.test(got.line) && !/No read/.test(got.line), `and it is the implied-state reading the card carries, not a bare wait (${got.line})`);
    eq(got.vStates.filter((x) => x === "pending").length, 0, "with no pending pill on the verdict");
    ok(got.ideas > 0, `an index dossier draws the structures the engine priced for it while the Neuron words its verdict (${got.ideas})`);
    ok(got.chips.length === 3 && !got.chips.some((c) => /Score|Agreement/.test(c)), `the hero strip carries no score or conviction chip (${got.chips.join(" | ")})`);
    ok(!got.gamma.includes("1Y") && got.gamma.includes("Book"), `Gamma offers the book the engine now profiles for an index and no view the card cannot fill (${got.gamma.join(", ")})`);
    ok(!got.hedge.includes("Clock"), `nor does Hedging (${got.hedge.join(", ")})`);
    ok(!got.flow.includes("Tenor") && !got.flow.includes("Days"), `nor Flow (${got.flow.join(", ")})`);
    ok(!got.tape.includes("Alerts") && !got.tape.includes("Shelves"), `nor Tape (${got.tape.join(", ")})`);
    eq(got.tiles, 0, "Flow draws no alert or structure tile for an index");
    ok(!got.flowMets.includes("NOPE"), `and no NOPE metric (${got.flowMets.join(", ")})`);
    ok(!got.rows.includes("Sector"), `Context names no sector for an index (${got.rows.join(", ")})`);
    eq(got.unavailable.length, 0, `and no silence box, tile or context row on the index dossier reads unavailable: what an index never carries is left out, not drawn as missing (${got.unavailable.join(", ")})`);
    eq(errors.length, 0, `the index dossier throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { neuron: { status: "pending", scope: card.ticker, summary: null, ideas: [], context: null } });
    const first = await page.evaluate(() => ({ read: document.getElementById("ftVerdict").dataset.read, line: document.getElementById("ftVerdictT").textContent,
      states: [...document.querySelectorAll("#ftVerdict .ft-v-meta [data-state]")].map((n) => n.dataset.state) }));
    eq(first.read, "card", "a pending Neuron with no context still gets a reading from the engine block the card carries");
    ok(/^The greeks imply /.test(first.line) && first.line.includes(card.ticker), `and it names the engine's implied state (${first.line})`);
    ok(!first.states.includes("pending"), "without a pending pill beside it");
    await page.route("**/api/flows/summary*", (route) => route.fulfill({ contentType: "application/json",
      body: JSON.stringify({ ...neuronFor(card), summary: "The landed wording. A second sentence." }) }));
    await page.waitForFunction(() => document.getElementById("ftVerdict").dataset.read === "neuron", null, { timeout: 12000 });
    eq(await page.evaluate(() => document.getElementById("ftVerdictT").textContent), "The landed wording.", "and the Neuron's wording replaces the card's reading when it lands, without a reload");
    eq(errors.length, 0, `the pending and landed verdicts throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    const cx = clone(cardXOf(card.ticker));
    ok(cx && cx.cone && cx.cone.status === "ok" && cx.cone.tenors.length > 1, "the emitted card-x carries a cone to stretch");
    cx.cone.tenors[0].max = 6.258;
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await mount(page, card, { cardX: cx });
    ok(await pickView(page, "m-vol", "Cone"), "the Volatility module offers the cone");
    const c = await page.evaluate(() => {
      const svg = document.querySelector("#m-vol .ft-cbox svg");
      const ticks = [...svg.querySelectorAll("text")].map((t) => t.textContent).filter((t) => /%$/.test(t)).map((t) => Number(t.replace("%", "").replace("−", "-")));
      return { top: Math.max(...ticks), off: svg.querySelectorAll(".ft-off").length, whisker: Math.min(...[...svg.querySelectorAll("rect")].map((r) => Number(r.getAttribute("y")))) };
    });
    ok(c.top < 200, `one tenor's 626% extreme does not flatten the cone: the scale tops out at ${c.top}%`);
    eq(c.off, 1, "the whisker that runs past the scale is marked where it leaves");
    ok(c.whisker >= 15, `and the whisker stops at the top of the plot instead of running out of it (${c.whisker})`);
    await page.close();
  }

  {
    const card = clone(full);
    ok(card.engine && card.engine.state, "the emitted engine card carries an implied state to rewrite");
    card.engine.state = { ...card.engine.state, state: "transitional", direction: "bearish", confidence: 1 };
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { neuron: { status: "unavailable" } });
    const v = await page.evaluate(() => ({ read: document.getElementById("ftVerdict").dataset.read, line: document.getElementById("ftVerdictT").textContent,
      cap: document.querySelector("#ftVerdict .ft-v-meta .ui-capsule").textContent.trim(), src: document.getElementById("ftVerdictSrc").textContent }));
    eq(v.read, "card", "an unreadable Neuron answer still leaves the engine block's reading");
    ok(!/\ba on\b/.test(v.line) && v.line.startsWith("The greeks imply a transitional state on the flip for " + card.ticker), `a transitional state is worded as the deterministic brief words it (${v.line})`);
    ok(v.line.includes("with flow bearish"), `and the engine block's direction is read as the flow (${v.line})`);
    eq(v.cap, "Bearish", "the capsule agrees with the sentence beside it");
    ok(!/replaces it/.test(v.src), `nothing promises wording that is not being generated (${v.src})`);
    eq(errors.length, 0, `the transitional engine read throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const spy = bare(cards.find((c) => c.depth === "index"));
    const base = neuronFor(spy);
    const idea = { title: "Range", structure: "iron condor", direction: "neutral", invalidation: "The state ends past the put wall at 760.00", horizon: "5 sessions",
      robustness: 2, robustnessWord: "fair", restsOn: ["state", "gamma", "levels"], fromState: true, thesis: "The range holds." };
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, spy, { neuron: { ...base, status: "ok", summary: "SPY holds its range. More.", ideas: [idea] } });
    const v = await page.evaluate(() => ({ ideas: document.querySelectorAll("#ftVerdict .ft-idea").length, slots: document.querySelectorAll("#ftVerdict .ft-slots").length,
      bad: [...document.querySelectorAll("#ftVerdict [data-state]")].filter((n) => n.dataset.state === "unavailable" || n.dataset.state === "pending").length,
      snug: getComputedStyle(document.getElementById("m-context")).alignSelf }));
    eq(v.ideas, 1, "an index dossier whose chain could not be fitted, so it carries no engine block, draws the Neuron's idea with an ok Neuron");
    eq(v.slots, 0, "without the priced PoP, EV and Risk row that only an engine block fills");
    eq(v.bad, 0, "so its verdict carries no unavailable or pending mark");
    eq(v.snug, "start", "and Context on an index sits at its own height beside Tape instead of stretching to an empty card");
    eq(errors.length, 0, `the index idea throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const spy = bare(cards.find((c) => c.depth === "index"));
    const base = neuronFor(spy);
    const ctx = clone(base.context);
    ctx.state = { ...ctx.state, state: "pinned", direction: null, flow: "bearish", brief: null };
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await mount(page, spy, { neuron: { status: "pending", scope: spy.ticker, summary: null, ideas: [], context: ctx } });
    const v = await page.evaluate(() => ({ line: document.getElementById("ftVerdictT").textContent, cap: document.querySelector("#ftVerdict .ft-v-meta .ui-capsule").textContent.trim() }));
    ok(v.line.includes("with flow bearish"), `the pinned reading names its flow (${v.line})`);
    eq(v.cap, "Bearish", "and a pinned state with no direction takes its capsule from that flow, not a contradicting Neutral");
    await page.close();
    const other = clone(full);
    const p2 = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await mount(p2, other, {});
    eq(await p2.evaluate(() => getComputedStyle(document.getElementById("m-context")).alignSelf), "auto", "a single-name Context keeps the grid's row height");
    await p2.close();
  }

  {
    const card = clone(full);
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { neuron: { status: "pending", scope: card.ticker, summary: null, ideas: [], context: null } });
    const first = await page.evaluate(() => ({ cov: !!document.getElementById("ftNeuronCov"), src: document.getElementById("ftVerdictSrc").textContent }));
    ok(!first.cov && /replaces it/.test(first.src), `a pending first answer reads the engine block and says the wording is on its way (${first.src})`);
    let calls = 0;
    await page.route("**/api/flows/summary*", (route) => {
      calls++;
      const body = calls === 1 ? { ...neuronFor(card), status: "pending", summary: null, ideas: [] } : { status: "unavailable", scope: card.ticker };
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
    });
    await page.waitForFunction(() => !!document.getElementById("ftNeuronCov"), null, { timeout: 12000 });
    const mid = await page.evaluate(() => ({ read: document.getElementById("ftVerdict").dataset.read, src: document.getElementById("ftVerdictSrc").textContent }));
    eq(mid.read, "card", "a later pending answer that brings the Neuron's context upgrades the card read at once");
    ok(/replaces it/.test(mid.src), "while the wording is still being generated");
    await page.waitForFunction(() => !/replaces it/.test(document.getElementById("ftVerdictSrc").textContent), null, { timeout: 15000 });
    const last = await page.evaluate(() => ({ read: document.getElementById("ftVerdict").dataset.read, cov: !!document.getElementById("ftNeuronCov") }));
    ok(last.read === "card" && last.cov, "when the poll ends without wording, the card read stays and drops its promise");
    eq(errors.length, 0, `the polled verdicts throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const trace = [];
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, full, { trace, delay: { card: after(["card-x", "asked"], ["hist", "asked"], ["summary", "asked"]), "card-x": after(["tape", "asked"]), hist: after(["tape", "asked"]) } });
    const when = (k, ph) => { const e = trace.find((x) => x[0] === k && x[1] === ph); return e ? e[2] : Infinity; };
    ok(["card", "card-x", "hist", "summary", "tape"].every((k) => when(k, "asked") < Infinity), `the full page asks for the card, its two companions, the Neuron summary and the tape (${trace.map((x) => x[0] + ":" + x[1]).join(" ")})`);
    ok(when("card-x", "asked") < when("card", "answered") && when("hist", "asked") < when("card", "answered") && when("summary", "asked") < when("card", "answered"),
       "card-x, hist and the summary are asked before the card answers: the companions are read in parallel with the card, not after it");
    ok(when("tape", "asked") > when("card", "answered"), "the tape is asked only once the card has answered, so a name with no card never costs an on-demand tape read");
    ok(when("tape", "asked") < when("card-x", "answered") && when("tape", "asked") < when("hist", "answered"), "but before the companions answer: it waits on neither them nor the paint");
    const got = await page.evaluate(() => ({ mods: [...document.querySelectorAll("#ftGrid > section")].map((m) => m.id).filter((id) => id !== "m-ideas"), px: document.querySelector("#ftPxV .visually-hidden").textContent, flows: document.querySelectorAll("#m-flow").length }));
    eq(got.mods.join(" "), MODULES.join(" "), "and every module is mounted once the slow companions land");
    eq(got.flows, 1, "with one Flow module, not one per tape arrival");
    eq(errors.length, 0, `the parallel read throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const session = full.sessionDate;
    const at = Date.parse(session + "T23:00:00Z");
    const tape = { v: 1, key: "tape", ticker: "LITE", session, units: { nd: "delta", net: "USD" },
      prem: { status: "ok", readAt: new Date(at).toISOString(), t: ["13:35", "14:00", "15:00", "16:00"].map((x) => session + "T" + x + ":00Z"), nd: [0, 1200, 3400, 2100], net: [0, 2e5, 5.5e5, 4e5], ncp: [0, 3e5, 7e5, 6e5], npp: [0, 1e5, 1.5e5, 2e5] } };
    const lite = { v: 1, ticker: "LITE", status: "ok", lite: true, depth: "universe", sessionDate: session, generatedAt: full.generatedAt, sector: "Basic Materials", n: 695, rank: 115,
      u: { px: 72.52, chg: -0.0009, iv30: 0.47, ivp: 39, rsi: 51 }, pct: { iv30: 40 }, why: "not-covered", gate: null };
    const trace = [];
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, lite, { neuron: { status: "unavailable" }, cardX: { status: "absent" }, hist: { status: "absent" }, tape, at, trace, delay: { "card-x": after(["tape", "answered"]), hist: after(["tape", "answered"]) } });
    const when = (k, ph) => { const e = trace.find((x) => x[0] === k && x[1] === ph); return e ? e[2] : Infinity; };
    ok(when("tape", "asked") > when("card", "answered") && when("tape", "answered") < when("card-x", "answered"), "on a lite card the tape is asked after the card and answers before the companions do");
    const got = await page.evaluate(() => ({ mods: [...document.querySelectorAll("#ftGrid > section")].map((m) => m.id).filter((id) => id !== "m-ideas"), flows: document.querySelectorAll("#m-flow").length }));
    eq(got.mods.join(" "), "m-screen m-flow", `so the lite paint itself draws the Flow module from the tape that landed first (${got.mods.join(" ")})`);
    eq(got.flows, 1, "exactly once");
    eq(errors.length, 0, `the early lite tape throws nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    const at = Date.parse(card.sessionDate + "T15:30:00Z");
    const quote = (price, t) => ({ ticker: card.ticker, status: "ok", readAt: t, price, prevClose: 120, changePct: price / 120 - 1, open: 121, high: 124, low: 120.5, volume: 1e6, marketTime: "r", tapeTime: t });
    let now = at;
    const nowOf = (q) => ({ serverNow: now, phase: { phase: "rth", session: card.sessionDate, trading: true, endsAt: new Date(now + 3600e3).toISOString() }, keys: {}, quote: q });
    const t1 = new Date(at - 150e3).toISOString(), t2 = new Date(at - 30e3).toISOString();
    let served = quote(123.45, t1);
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await mount(page, card, { now: nowOf(served), at });
    await page.waitForFunction(() => document.querySelector("#ftLast .ft-live"), null, { timeout: 8000 });
    await page.evaluate(() => new Promise((done) => setTimeout(done, 1600)));
    await page.route("**/api/flows/now*", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(nowOf(served)) }));
    const beat = async () => {
      const done = page.waitForResponse((r) => r.url().includes("/api/flows/now"));
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await done;
      await page.waitForTimeout(200);
    };
    const snap = () => page.evaluate(({ t1, t2 }) => {
      const w = window;
      if (!w.__px) {
        w.__px = { muts: [], nodes: [document.getElementById("ftPxV"), document.querySelector("#ftChg > *"), document.querySelector("#ftLast .ui-info"), document.getElementById("ftHero")] };
        const mo = new MutationObserver((l) => { for (const m of l) w.__px.muts.push(m.type + ":" + (m.target.id || m.target.nodeName) + (m.attributeName ? "@" + m.attributeName : "")); });
        for (const id of ["ftPx", "ftLast", "fxFresh"]) mo.observe(document.getElementById(id), { subtree: true, childList: true, attributes: true, characterData: true });
      }
      const same = [document.getElementById("ftPxV"), document.querySelector("#ftChg > *"), document.querySelector("#ftLast .ui-info"), document.getElementById("ftHero")].map((n, i) => n === w.__px.nodes[i]);
      const muts = w.__px.muts.slice();
      w.__px.muts.length = 0;
      return { same, muts, px: document.querySelector("#ftPxV .visually-hidden").textContent, chg: document.querySelector("#ftChg > *").textContent, chgLabel: document.querySelector("#ftChg > *").getAttribute("aria-label"),
        last: document.getElementById("ftLast").innerText.replace(/\s+/g, " ").trim(), pill: document.getElementById("fxFresh").innerText.trim(), F: { chg: window.FlowsUI.F.signed(4.56, 2) + "  " + window.FlowsUI.F.pct(0.038, 2, true), label: "Change against the previous close " + window.FlowsUI.F.px(4.56) + ", " + window.FlowsUI.F.pct(0.038, 2, true), t1: window.FlowsUI.F.time(t1), t2: window.FlowsUI.F.time(t2) } };
    }, { t1, t2 });
    const before = await snap();
    eq(before.px, "123.45", `the first beat's quote is the headline price (${before.px})`);
    ok(before.last.includes(before.F.t1) && before.pill === "Fresh \u00b7 2 min", `read at its own time, with the pill Fresh at the age of that read: a quote 150 s old is outside its 20 s window and nothing on the page is streaming (${before.last} / ${before.pill})`);
    await beat();
    await beat();
    const quiet = await snap();
    eq(quiet.muts.length, 0, `two beats that carry the same quote write nothing to the price, the last-read line or the pill (${quiet.muts.slice(0, 6).join(" ")})`);
    ok(quiet.same.every(Boolean), `and leave the price, the change capsule, the info trigger and the hero in place (${quiet.same.join(",")})`);
    eq(quiet.px + "|" + quiet.chg + "|" + quiet.last, before.px + "|" + before.chg + "|" + before.last, "reading exactly as before");
    served = quote(124.56, t2);
    await beat();
    const moved = await snap();
    eq(moved.px, "124.56", `a beat whose quote moved rolls the price (${moved.px})`);
    eq(moved.chg, moved.F.chg, `and rewrites the change capsule's text in place (${moved.chg})`);
    eq(moved.chgLabel, moved.F.label, "with its exact label");
    ok(moved.last.includes(moved.F.t2) && !moved.last.includes(moved.F.t1), `and the read time (${moved.last})`);
    ok(moved.same[1] && moved.same[2] && moved.same[3], `keeping the capsule, the info trigger and the hero, so an open tooltip stays anchored and no closure is left behind (${moved.same.join(",")})`);
    ok(moved.muts.length > 0 && !moved.muts.some((m) => /^childList:(ftLast|ftChg)$/.test(m)), `the writes are text and attribute updates, never a rebuild of the last-read line or the capsule (${moved.muts.slice(0, 8).join(" ")})`);
    const shown = () => page.evaluate(() => [...document.querySelectorAll("#ftPxV > .ui-roll-d, #ftPxV > .ui-roll-c")].map((n) => {
      if (n.classList.contains("ui-roll-c")) return n.textContent;
      const top = n.getBoundingClientRect().top, d = [...n.firstElementChild.children].find((c) => Math.abs(c.getBoundingClientRect().top - top) < 1);
      return d ? d.textContent : "?";
    }).join(""));
    const capsule = () => page.evaluate(() => document.querySelector("#ftChg > *").textContent);
    await page.waitForTimeout(1500);
    const landed = await shown();
    eq(landed, "124.56", `THE DIGITS ON SCREEN land on the quote the capsule measures: the visible strips read ${landed}`);
    ok((await capsule()).startsWith("+" + (124.56 - 120).toFixed(2)), "and the price on screen less the previous close is the change the capsule prints, with its plus");
    await page.evaluate(() => { window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; });
    served = quote(125.67, t2);
    await beat();
    await page.waitForTimeout(1500);
    const frameless = await shown();
    eq(frameless, "125.67", `with no animation frame at all (a hidden tab, a headless capture) the strips still land on the new quote (${frameless}), never on the one before it`);
    ok((await capsule()).startsWith("+" + (125.67 - 120).toFixed(2)), "matching the capsule's change");
    await page.evaluate(() => { window.requestAnimationFrame = window.__raf; });
    served = quote(115.5, t2);
    await beat();
    await page.waitForTimeout(1500);
    const fell = await capsule();
    ok(fell.startsWith("\u2212" + "4.50") && fell.includes("\u2212" + "3.75%"), `a fall prints its minus on both figures of the capsule, as the chart readout does (${fell})`);
    served = quote(124.56, t2);
    await beat();
    await page.waitForTimeout(1500);
    eq(await shown(), "124.56", "and once frames run again the next roll animates and lands as before");
    const pop = await infoText(page, "#ftLast");
    ok(/Live price/.test(pop) && /124\.56/.test(pop) && !/123\.45/.test(pop), `the kept trigger's tooltip reads the current quote, not the one it was built with (${(pop || "").replace(/\s+/g, " ").slice(0, 120)})`);
    await page.click("#ftLast .ui-info");
    const opened = await page.evaluate(() => { const p = document.getElementById("fxPop"); return { open: p.matches(":popover-open"), anchored: !!document.querySelector('#ftLast [aria-expanded="true"]'), focusIn: p.contains(document.activeElement), text: p.innerText.replace(/\s+/g, " ").slice(0, 40) }; });
    ok(opened.open && opened.anchored && opened.focusIn && /Live price/.test(opened.text), `a click on the live trigger opens its tooltip on the line and focuses it (${JSON.stringify(opened)})`);
    now = at + 6 * 60e3;
    await page.clock.setFixedTime(new Date(now));
    await beat();
    const flipped = await page.evaluate(() => { const p = document.getElementById("fxPop"), b = document.querySelector("#ftLast .ui-info"); return { open: p.matches(":popover-open"), live: !!document.querySelector("#ftLast .ft-live"), cells: document.querySelectorAll("#ftLast [data-c]").length, expanded: document.querySelectorAll('[data-info][aria-expanded="true"]').length, focused: !!b && document.activeElement === b, text: document.getElementById("ftLast").innerText.replace(/\s+/g, " ").trim() }; });
    ok(!flipped.live && flipped.cells === 3, `six minutes on, the same quote is past the live window and the line flips to last-read mode (${flipped.text})`);
    ok(!flipped.open, "the tooltip that was open on the live trigger closes with it, instead of staying open on a button the rebuild detached");
    eq(flipped.expanded, 0, "no info trigger on the page claims to be expanded");
    ok(flipped.focused, "and focus, which was inside the tooltip, returns to the line's new trigger as closing the tooltip returns it to the old one");
    const pop2 = await infoText(page, "#ftLast");
    ok(/Last read/.test(pop2) && !/Live price/.test(pop2), `the new trigger's tooltip describes the mode the line now shows (${(pop2 || "").replace(/\s+/g, " ").slice(0, 60)})`);
    ok(/vs session close/.test(flipped.text) && !/vs close/.test(flipped.text), `a last read that differs from the card close names the close it is measured against (${flipped.text})`);
    const closePx = Number(((pop2 || "").match(/Session close\s*([\d.]+)/) || [])[1]);
    ok(Number.isFinite(closePx) && closePx > 0, `the card close is read from the tooltip (${closePx})`);
    await page.evaluate(() => { window.__lastNodes = [...document.querySelectorAll("#ftLast [data-c]")]; });
    const lastState = () => page.evaluate(() => { const s = [...document.querySelectorAll("#ftLast [data-c]")]; return { text: document.getElementById("ftLast").innerText.replace(/\s+/g, " ").trim(), cells: s.length, tone: s[1] && s[1].dataset.tone, same: s.every((n, i) => n === window.__lastNodes[i]) }; });
    served = quote(closePx, t2);
    await beat();
    const equal = await lastState();
    ok(/same as close/.test(equal.text) && equal.text.includes(moved.F.t2) && !/%/.test(equal.text) && !/0\.00/.test(equal.text), `a last read equal to the card close to the cent says so and prints no percent (${equal.text})`);
    eq(equal.cells, 3, "the line keeps its three cells");
    eq(equal.tone, "flat", "and the second cell is flat");
    ok(equal.same, "and the cells are the same elements as before");
    served = quote(closePx + 0.004, t2);
    await beat();
    const within = await lastState();
    ok(/same as close/.test(within.text), `a last read within half a cent of the close is the same as the close (${within.text})`);
    served = quote(closePx + 0.01, t2);
    await beat();
    const above = await lastState();
    ok(/%/.test(above.text) && /vs session close/.test(above.text) && !/same as close/.test(above.text), `a last read a cent above the close shows the percent again (${above.text})`);
    ok(above.same && above.cells === 3, "without rebuilding the line");
    eq(errors.length, 0, `the live beats throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const card = clone(full);
    card.panels.pricedMove = { ...card.panels.pricedMove, status: "ok", spot: 50 };
    const at = Date.parse(card.sessionDate + "T15:30:00Z");
    const t1 = new Date(at - 150e3).toISOString(), t2 = new Date(at - 30e3).toISOString();
    let now = at;
    const quote = (price, t = t2) => ({ ticker: card.ticker, status: "ok", readAt: t, price, prevClose: 49, changePct: price / 49 - 1, open: 49.5, high: 51, low: 48.5, volume: 1e6, marketTime: "r", tapeTime: t });
    let served = quote(50, t1);
    const nowOf = (q) => ({ serverNow: now, phase: { phase: "rth", session: card.sessionDate, trading: true, endsAt: new Date(at + 3600e3).toISOString() }, keys: {}, quote: q });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await mount(page, card, { now: nowOf(served), at });
    await page.waitForFunction(() => document.querySelector("#ftLast .ft-live"), null, { timeout: 8000 });
    await page.route("**/api/flows/now*", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(nowOf(served)) }));
    const beat = async () => {
      const done = page.waitForResponse((r) => r.url().includes("/api/flows/now"));
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await done;
      await page.waitForTimeout(200);
    };
    const lastState = () => page.evaluate(() => { const s = [...document.querySelectorAll("#ftLast [data-c]")]; return { text: document.getElementById("ftLast").innerText.replace(/\s+/g, " ").trim(), tone: s[1] && s[1].dataset.tone }; });
    {
      now = at + 6 * 60e3;
      await page.clock.setFixedTime(new Date(now));
      served = quote(50.004);
      await beat();
      const low = await lastState();
      ok(/same as close/.test(low.text) && low.tone === "flat", `on a close of 50 a last read 0.4 cent above says same as close and its tone is flat, not up (${low.text} / ${low.tone})`);
      served = quote(50.01);
      await beat();
      const up = await lastState();
      ok(/vs session close/.test(up.text) && up.tone === "up", `a cent above the close shows the percent in the up tone (${up.text} / ${up.tone})`);
    }
    await page.close();
  }

  {
    const card = clone(full);
    const at = Date.parse(card.sessionDate + "T15:30:00Z");
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page._clocked = true;
    await page.clock.install({ time: new Date(at) });
    const phase = { phase: "rth", session: card.sessionDate, trading: true, endsAt: new Date(at + 6 * 3600e3).toISOString() };
    const quote = { ticker: card.ticker, status: "ok", readAt: new Date(at).toISOString(), price: 123.45, prevClose: 120, changePct: 0.02875,
      open: 121, high: 124, low: 120.5, volume: 1e6, marketTime: "r", tapeTime: new Date(at).toISOString() };
    await mount(page, card, { now: { serverNow: at, phase, keys: {}, quote }, at });
    const count = () => {
      const r = page._requested;
      return { now: r.filter((u) => /^now(\?|$)/.test(u)), tape: r.filter((u) => /^tape(\?|$)/.test(u)).length };
    };
    const base = count();
    eq(base.now.length, 1, "A TICKER IN SESSION: the page opens with one beat");
    for (let i = 0; i < 60; i++) { await page.clock.runFor(10000); await page.waitForTimeout(40); }
    const ten = count();
    eq(ten.now.length - base.now.length, 30, `and beats every 20 s after it: 30 more /api/flows/now requests in ten minutes, where the 10 s beat sent 60 (${ten.now.length - base.now.length})`);
    ok(ten.now.every((u) => /[?&]t=/.test(u)), "each carrying the quote, so the price refreshes every 20 s as it did when every other 10 s beat asked for it");
    eq(ten.tape - base.tape, 10, `the tape is re-read every third beat, once a minute as before (${ten.tape - base.tape} reads in ten minutes)`);
    eq(errors.length, 0, `the 20 s beats throw nothing (${errors.join("; ")})`);
    await page.close();
  }

  {
    const session = full.sessionDate;
    const at = Date.parse(session + "T23:00:00Z");
    const back = new Date(Date.parse(session + "T12:00:00Z") - 5 * 86400e3).toISOString().slice(0, 10);
    const tapeOf = (day, last, read = at) => ({ v: 1, key: "tape", ticker: "LITE", session: day, units: { nd: "delta", net: "USD" },
      prem: { status: "ok", readAt: new Date(read).toISOString(), t: ["13:35", "14:00", "14:58", "16:00", "18:00", "20:00"].filter((x) => x <= last).map((x) => day + "T" + x + ":00Z"),
        nd: [0, 1200, 3400, 2100, 5200, 6100].slice(0, ["13:35", "14:00", "14:58", "16:00", "18:00", "20:00"].filter((x) => x <= last).length),
        net: [0, 2e5, 5.5e5, 4e5, 8e5, 9.1e5].slice(0, ["13:35", "14:00", "14:58", "16:00", "18:00", "20:00"].filter((x) => x <= last).length),
        ncp: [0, 3e5, 7e5, 6e5, 1.1e6, 1.3e6].slice(0, ["13:35", "14:00", "14:58", "16:00", "18:00", "20:00"].filter((x) => x <= last).length),
        npp: [0, 1e5, 1.5e5, 2e5, 3e5, 3.9e5].slice(0, ["13:35", "14:00", "14:58", "16:00", "18:00", "20:00"].filter((x) => x <= last).length) } });
    const verdict = (state, reason, day = session) => ({ "X-Fresh-State": state, "X-Fresh-Reason": reason, "X-Fresh-Class": "tape", "X-Fresh-Read-At": new Date(at).toISOString(), "X-Fresh-Session": day,
      "X-Fresh-Phase": "closed", "X-Server-Now": String(at) });
    const lite = { v: 1, ticker: "LITE", status: "ok", lite: true, depth: "universe", sessionDate: session, generatedAt: full.generatedAt, sector: "Basic Materials", n: 695, rank: 115,
      u: { px: 72.52, chg: -0.0009, mcap: 1.041e11, iv30: 0.47, ivp: 39, ts: 0.013, fs: -0.026, dIv1w: 0.019, rv20: 0.41, vrp: 0.06, gexAdv: 0.0219, gexRatio: 0.64, dDelta: -0.0232,
        si: null, ed: 20, rsi: 51, adx: 13, bb: 0.46, atr: 0.039, sma50: 0.046, rvol: 0.7 },
      pct: { iv30: 40, ts: 55, vrp: 60, gexAdv: 70, si: null }, why: "not-covered", gate: null };
    const now = { serverNow: at, expected: session, phase: { phase: "closed", session, lastClosed: session, trading: false, endsAt: null }, keys: {} };
    const flow = (page) => page.evaluate(() => { const m = document.getElementById("m-flow"); return m ? { text: m.innerText.replace(/\s+/g, " "), info: (m.querySelector(".ui-mod-h .ui-info") ? (window.FlowsUI.openInfo(m.querySelector(".ui-mod-h .ui-info")), document.getElementById("fxPop").innerText) : "") } : null; });
    const open = async (tape, headers, extra = {}) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, extra.card || lite, { neuron: { status: "unavailable" }, cardX: extra.cardX || { status: "absent" }, hist: { status: "absent", why: "not-covered" }, tape, headers: { tape: headers }, now, at, delay: extra.delay, patch: extra.patch });
      return { page, errors };
    };

    {
      const { page, errors } = await open(tapeOf(session, "20:00"), verdict("live", "cadence"));
      const got = await flow(page);
      ok(got && /Net premium.*live.*Net delta.*live prints/.test(got.text), `T10: a tape the server calls live is labelled live (${got && got.text.slice(0, 90)})`);
      ok(got && /Drawn from this session's live prints/.test(got.info), `and its disclosure says the path is the live prints (${got && got.info.slice(0, 160)})`);
      eq(errors.length, 0, "and throws nothing");
      await page.close();
    }
    {
      const { page } = await open(tapeOf(session, "20:00"), null);
      const got = await flow(page);
      ok(got && /Net premium.*live.*Net delta.*live prints/.test(got.text), "with no freshness headers at all the label is what it always was");
      await page.close();
    }
    {
      const { page } = await open(tapeOf(session, "20:00"), verdict("closed", "session-final"));
      const got = await flow(page);
      ok(got && /to 23:00 TRT/.test(got.text) && !/\blive\b/.test(got.text),
        `A TAPE THAT HAS CLOSED IS NOT 'LIVE': it says how far it runs (${got && got.text.slice(0, 120)})`);
      ok(got && /Drawn from this session's prints, read to 23:00 TRT/.test(got.info) && !/live prints/.test(got.info),
        `and the disclosure still says the drawn path is the prints', with how far it was read, instead of going silent once the tape is final (${got && got.info.slice(0, 200)})`);
      await page.close();
    }
    {
      const card = clone(full);
      const tape = tapeOf(session, "20:00");
      tape.ticker = card.ticker;
      const { page } = await open(tape, verdict("closed", "session-final"), { card });
      const got = await flow(page);
      ok(got && /Read from the prints at/.test(got.info) && !/live prints/.test(got.info),
        `a full card's Session section says where the drawn path was read from once the tape is final (${got && got.info.slice(0, 240)})`);
      await page.close();
    }
    {
      const card = clone(full);
      const tape = tapeOf(session, "20:00");
      tape.ticker = card.ticker;
      const { page } = await open(tape, verdict("live", "cadence"), { card });
      const got = await flow(page);
      ok(got && /Read from the live prints at/.test(got.info), `and a live prints keeps its old wording (${got && got.info.slice(0, 240)})`);
      await page.close();
    }
    {
      const calls = [];
      const tape = (n) => { calls.push(n); return n === 1 ? { body: tapeOf(session, "14:58"), headers: verdict("stale", "missed-close") } : { body: tapeOf(session, "20:00", at + 5000), headers: verdict("closed", "session-final") }; };
      const { page, errors } = await open(tape, undefined);
      const first = await flow(page);
      ok(first && /to 17:58 TRT/.test(first.text) && !/\blive\b/.test(first.text),
        `A TAPE THE SERVER CALLS STALE IS NEVER LABELLED LIVE: a complete row read at 17:58 TRT and shown at 02:00 TRT said 'live prints' (${first && first.text.slice(0, 120)})`);
      ok(first && !/live prints/.test(first.info), "and its disclosure does not claim to be the live prints");
      eq(page._requested.filter((u) => /^tape/.test(u)).length, 1, "it is asked for once on load");
      await page.waitForFunction(() => /to 23:00 TRT/.test((document.getElementById("m-flow") || {}).innerText || ""), null, { timeout: 12000 }).catch(() => {});
      const healed = await flow(page);
      eq(page._requested.filter((u) => /^tape/.test(u)).length, 2, "A STALE ANSWER IS ASKED AGAIN ONCE THE SERVER HAS HAD TIME TO REFRESH (about 5 s), with no reload and outside the session too, where no beat re-reads the tape");
      ok(healed && /to 23:00 TRT/.test(healed.text), `and the module redraws from the refreshed tape (${healed && healed.text.slice(0, 100)})`);
      eq(page._requested.filter((u) => /^tape/.test(u)).length, 2, "which is final, so it is not asked for a third time");
      eq(errors.length, 0, `the retry throws nothing (${errors.join("; ")})`);
      await page.close();
    }
    {
      const card = clone(full);
      const calls = [];
      const tape = (n) => {
        calls.push(n);
        const body = tapeOf(session, n === 1 ? "18:00" : "20:00", at + (n - 1) * 5000);
        body.ticker = card.ticker;
        return { body, headers: verdict(n === 1 ? "stale" : "closed", n === 1 ? "missed-close" : "session-final") };
      };
      const { page, errors } = await open(tape, undefined, { card });
      await page.waitForSelector("#m-flow .ui-seg-i", { timeout: 10000 });
      const labels = await page.evaluate(() => [...document.querySelectorAll("#m-flow .ui-seg-i")].map((b) => ({ t: b.textContent.trim(), on: b.getAttribute("aria-selected") === "true" })));
      const start = (labels.find((l) => l.on) || {}).t;
      let picked = null;
      for (const l of labels.filter((x) => !x.on).reverse()) {
        if (!(await pickView(page, "m-flow", l.t))) continue;
        if (await page.evaluate((t) => !!document.querySelector(`#m-flow .ft-view[data-view="${t}"]`), l.t)) { picked = l.t; break; }
      }
      ok(picked && picked !== start, `VIEW KEPT: the reader moves the Flow module off its default view (${start} → ${picked})`);
      const before = await page.evaluate(() => {
        const m = document.getElementById("m-flow"), b = m.querySelector(".ui-seg-i[aria-selected=true]"), n = m.querySelector('[data-metric="flow-net"] .ui-metric-n');
        b.focus();
        m.dataset.old = "1";
        m.querySelector(".ft-view").dataset.old = "1";
        window.__held = new Set(m.querySelector(".ft-view").getAnimations({ subtree: true }));
        return n.dataset.value || n.textContent;
      });
      await page.waitForFunction((was) => { const n = document.querySelector('#m-flow [data-metric="flow-net"] .ui-metric-n'); return n && (n.dataset.value || n.textContent) !== was; }, before, { timeout: 15000 });
      const got = await page.evaluate(() => {
        const m = document.getElementById("m-flow");
        const view = m.querySelector(".ft-view");
        const sel = m.querySelector(".ui-seg-i[aria-selected=true]");
        const running = view ? view.getAnimations({ subtree: true }).filter((a) => { const t = a.effect && a.effect.getComputedTiming(); return t && Number.isFinite(t.endTime) && (a.playState === "running" || !window.__held.has(a)); }).length : -1;
        return { same: m.dataset.old === "1", viewSame: !!(view && view.dataset.old === "1"), view: view && view.dataset.view, sel: sel && sel.textContent.trim(),
          focus: document.activeElement === sel, running };
      });
      ok(calls.length >= 2, `the stale tape was read again and the module took the new read (${calls.length} reads)`);
      ok(got.same, "a tape refresh patches the Flow module in place, so nothing on it is rebuilt");
      ok(got.viewSame, "and the reader's view, which does not show the tape, is not redrawn");
      eq(got.view, picked, `a tape refresh keeps the view the reader chose (data-view ${got.view}), where it used to fall back to ${start}`);
      eq(got.sel, picked, "and the segmented control still marks that view");
      ok(got.focus, "focus stays on the segmented control the reader was on, instead of falling to the page body");
      eq(got.running, 0, "so no chart in it replays its entrance on the refresh");
      eq(errors.length, 0, `and the refresh throws nothing (${errors.join("; ")})`);
      await page.close();
    }
    {
      const refreshed = async (patch) => {
        const tape = (n) => {
          const body = tapeOf(session, n === 1 ? "18:00" : "20:00", at + (n - 1) * 5000);
          body.ticker = full.ticker;
          return { body, headers: verdict(n === 1 ? "stale" : "closed", n === 1 ? "missed-close" : "session-final") };
        };
        const { page, errors } = await open(tape, undefined, { card: clone(full), patch });
        await page.waitForSelector('#m-flow .ft-view[data-view="Session"] path', { timeout: 10000 });
        const read = () => page.evaluate(() => {
          const m = document.getElementById("m-flow"), view = m.querySelector('.ft-view[data-view="Session"]'), n = m.querySelector('[data-metric="flow-net"] .ui-metric-n');
          return { net: n.dataset.value || n.textContent, drawn: [...view.querySelectorAll("path")].map((p) => p.getAttribute("d")).join(" "), kept: view.dataset.old === "1" };
        });
        const first = await read();
        await page.evaluate(() => { document.querySelector('#m-flow .ft-view[data-view="Session"]').dataset.old = "1"; });
        await page.waitForFunction((was) => { const n = document.querySelector('#m-flow [data-metric="flow-net"] .ui-metric-n'); return n && (n.dataset.value || n.textContent) !== was; }, first.net, { timeout: 15000 });
        const second = await read();
        await page.close();
        return { first, second, errors };
      };
      const real = await refreshed();
      ok(real.second.kept && real.first.drawn.length > 0 && real.second.drawn !== real.first.drawn, "VIEW KEPT: the session path the reader is on is drawn again, in place, from the new read");
      eq(real.errors.length, 0, `and drawing it throws nothing (${real.errors.join("; ")})`);
      for (const [why, from, to] of [
        ["a refresh that leaves the session view alone", 'vw.refresh("Session");', ""],
        ["a refresh that reads the new path and never draws it", "handle.set(p.draw, false); return p.legend;", "return p.legend;"],
      ]) {
        const r = await refreshed({ "flows-ticker.js": [[from, to]] });
        ok(r.second.kept && r.second.drawn === r.first.drawn, `the planted build "${why}" leaves the old path under the new figures`);
      }
    }
    {
      const card = clone(full);
      let release;
      const held = new Promise((r) => { release = r; });
      const { page, errors } = await open(tapeOf(session, "20:00"), verdict("closed", "session-final"), { card, cardX: cardXOf(card.ticker), delay: { "card-x": () => held } });
      await page.waitForSelector("#m-flow .ft-view", { timeout: 10000 });
      await page.evaluate(() => { document.getElementById("m-flow").dataset.old = "1"; });
      release();
      await page.waitForFunction(() => { const m = document.getElementById("m-flow"); return m && !m.dataset.old; }, null, { timeout: 15000 });
      const got = await page.evaluate(() => {
        const view = document.querySelector("#m-flow .ft-view");
        const running = view ? view.getAnimations({ subtree: true }).filter((a) => { const t = a.effect && a.effect.getComputedTiming(); return t && Number.isFinite(t.endTime); }).length : -1;
        return { still: !!(view && view.classList.contains("is-still")), running };
      });
      ok(got.still, "a module rebuilt by data that lands later marks its view still");
      eq(got.running, 0, "so no chart in it replays its entrance");
      eq(errors.length, 0, `and the late data throws nothing (${errors.join("; ")})`);
      await page.close();
    }
    {
      const card = clone(full);
      const rthAt = Date.parse(card.sessionDate + "T15:30:00Z");
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page._clocked = true;
      await page.clock.install({ time: new Date(rthAt) });
      const rthPhase = { phase: "rth", session: card.sessionDate, trading: true, endsAt: new Date(rthAt + 6 * 3600e3).toISOString() };
      let phase = rthPhase;
      const beat = () => ({ body: { serverNow: rthAt, phase, keys: {} } });
      await mount(page, card, { now: beat, at: rthAt, tape: tapeOf(card.sessionDate, "20:00") });
      const tapes = () => page._requested.filter((u) => /^tape(\?|$)/.test(u)).length;
      const base = tapes();
      phase = { phase: "post", session: card.sessionDate, trading: true, endsAt: new Date(rthAt + 12 * 3600e3).toISOString() };
      await page.clock.runFor(21000);
      await page.waitForTimeout(150);
      eq(tapes() - base, 1, "THE SESSION ENDS UNDER AN OPEN TAB: the first beat that reports the close reads the tape at once, so the final tape replaces the last minute-old one without a reload");
      await page.clock.runFor(5 * 60000);
      await page.waitForTimeout(150);
      eq(tapes() - base, 1, "and the beats after it, outside the session, read it no more (only the beats in session did, every third)");
      eq(errors.length, 0, `the close throws nothing (${errors.join("; ")})`);
      await page.close();
    }

    {
      const { page } = await open(tapeOf(back, "20:00"), verdict("stale", "behind", back));
      const got = await flow(page);
      ok(!got, `A PREVIOUS SESSION'S TAPE IS NOT DRAWN AS THIS ONE'S: a name last opened five days ago showed that day's premium path under 'live prints' (${got && got.text.slice(0, 100)})`);
      await page.close();
    }
    {
      const card = clone(full);
      const tape = tapeOf(back, "20:00");
      tape.ticker = card.ticker;
      const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await mount(page, card, { tape, headers: { tape: verdict("stale", "behind", back) }, now: { ...now, expected: card.sessionDate }, at });
      const got = await flow(page);
      ok(got && !/live prints/.test(got.text) && !/live prints/.test(got.info) && !/to 23:00 TRT/.test(got.text),
        `a full card falls back to its own session path rather than the old tape (${got && got.text.slice(0, 140)})`);
      eq(errors.length, 0, "without throwing");
      await page.close();
    }
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const held = TICKER_SRC.match(/const DEALER_CLAUSE = "([^"]*)";/);
    eq(held && held[1], DEALER_CLAUSE, "the ticker's dealer clause is the reading's DEALER_CLAUSE, word for word, so the page and the model's vet hold one convention");
    const chipLead = (label) => page.evaluate((label) => {
      const b = [...document.querySelectorAll("#ftChips .ui-gchip")].find((n) => n.querySelector(".ui-chip-l").textContent === label);
      if (!b) return null;
      window.FlowsUI.openInfo(b);
      const t = document.querySelector("#fxPop .ui-lead").textContent;
      window.FlowsUI.closeInfo();
      return t;
    }, label);
    const chipText = (label) => page.evaluate((label) => {
      const b = [...document.querySelectorAll("#ftChips .ui-gchip")].find((n) => n.querySelector(".ui-chip-l").textContent === label);
      if (!b) return null;
      window.FlowsUI.openInfo(b);
      const t = document.querySelector("#fxPop").innerText;
      window.FlowsUI.closeInfo();
      return t;
    }, label);
    const engineSummary = (card) => ({ status: "ok", scope: card.ticker, llm: false, model: null, generatedAt: card.generatedAt, engine: true, verdict: null, verdictWord: null, claims: [], refused: [], ideas: [],
      summary: "The engine priced this name. A second sentence.", provenance: "Figures, facts and structures computed by the engine; the summary is deterministic.", context: null });
    for (const [label, hedge] of [["short", "buys rallies and sells dips, which amplifies moves."], ["long", "sells rallies and buys dips, which dampens moves."]]) {
      const c = clone(full);
      c.regime = { ...(c.regime || {}), label };
      await mount(page, c);
      eq(await chipLead("Dealer γ"), "Dealers are " + label + " gamma " + DEALER_CLAUSE + ": their hedging " + hedge,
        `the ${label}-gamma chip asserts a hedging direction only on the feed's convention, and says so in DEALER_CLAUSE's words`);
    }
    {
      const withZero = clone(full);
      withZero.regime = { ...(withZero.regime || {}), label: "long" };
      ok(withZero.panels.levels && withZero.panels.levels.zeroGamma && typeof withZero.panels.levels.zeroGamma.px === "number", "the emitted card carries a zero-gamma level");
      await mount(page, withZero);
      const facts = await chipText("Dealer γ");
      ok(/Zero-gamma level/.test(facts || "") && /sign change/.test(facts || ""), `the dealer chip's facts name the zero-gamma level and how many sign changes lie within the grid (${String(facts || "").slice(0, 200)})`);
      eq(errors.length, 0, "and opening it throws nothing");
    }
    const flat = clone(full);
    flat.regime = { ...(flat.regime || {}), label: null };
    await mount(page, flat);
    eq(await chipLead("Dealer γ"), "No regime reading on this card.", "and a card with no regime asserts no direction, so it carries no convention clause either");
    const ranked = clone(full);
    ranked.panels.pricedMove.ivRank = 0.52;
    ranked.engine.noTrade = null;
    await mount(page, ranked, { neuron: engineSummary(ranked) });
    eq(await chipLead("IV rank"), "IV rank, 52 of 100: where today sits between its 1-year low and high. The feed does not document which tenor of implied volatility it ranks.",
      "the IV rank chip names the statistic it shows: a place between the year's low and high, not a percentile of the year");
    ok(/\nIV rank\n52 of 100: where today sits between its 1-year low and high\n/.test(await modInfo(page, "m-vol")), "and so does the volatility module's own line for it");
    {
      const withCone = clone(ranked);
      withCone.panels.pricedMove.iv30 = 0.322;
      const cxOf = (cone) => { const x = clone(cardXOf(full.ticker)); x.cone = cone; return x; };
      const coneOk = clone(cardXOf(full.ticker).cone);
      ok(coneOk && coneOk.status === "ok", "the emitted card-x carries a cone the Volatility module reads its 30-day figure from");
      coneOk.iv30 = 0.39;
      const read = async (cardX, patch) => {
        await mount(page, withCone, { neuron: engineSummary(withCone), cardX, patch: patch ? { "flows-ticker.js": patch } : undefined });
        return { chip: await chipText("IV rank"), mod: await page.evaluate(() => { const m = [...document.querySelectorAll("#m-vol .ui-metric")].find((n) => /IV 30d/.test(n.innerText)); return m ? m.innerText.replace(/\s+/g, " ") : null; }) };
      };
      const both = await read(cxOf(coneOk));
      ok(/IV 30d\s*\n?\s*39\.0%/.test(both.chip || "") && /39\.0%/.test(both.mod || ""), `the IV rank chip's IV 30d is the cone's figure the Volatility module prints, 39.0% in both (${(both.chip || "").replace(/\s+/g, " ").slice(0, 160)} / ${both.mod})`);
      const none = await read(cxOf(null));
      ok(/IV 30d\s*\n?\s*32\.2%/.test(none.chip || "") && /32\.2%/.test(none.mod || ""), `with no cone both fall back to the screener's 32.2% (${(none.chip || "").replace(/\s+/g, " ").slice(0, 160)})`);
      const plant = await read(cxOf(coneOk), [["numOr((okOf((STATE.cardX || {}).cone) || {}).iv30, pm.iv30)", "pm.iv30"]]);
      ok(!/IV 30d\s*\n?\s*39\.0%/.test(plant.chip || ""), "the planted build that reads the screener's figure for the chip fails the assertion");
      const tickerJs = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../assets/js/flows-ticker-vol.js"), "utf8");
      const popTakesCone = (src) => src.includes('facts: [["IV 30d", F.pct(iv30)]');
      ok(popTakesCone(tickerJs), "the Volatility module's information popover prints the same IV 30d as the module's own metric");
      ok(!popTakesCone(tickerJs.replace('facts: [["IV 30d", F.pct(iv30)]', 'facts: [["IV 30d", F.pct(pm.iv30)]')), "the planted build whose popover reads the screener's figure fails the check");
      await mount(page, ranked, { neuron: engineSummary(ranked) });
    }
    ok(!/percentile of its own year/.test(TICKER_SRC), "no line of the ticker calls the rank a percentile any more");
    ok(!/high, for 30-day|30-day implied volatility (sits|below)/.test(TICKER_SRC),
      "and no line states the rank's or the percentile's tenor: the screener's iv_rank and iv percentile document none (the rank's schema reference in the feed spec is a copy of the 30-day IV's), so no chip guesses it");
    eq((TICKER_SRC.match(/The feed does not document which tenor (of implied volatility )?it (ranks|reads)\./g) || []).length, 3,
      "each of the three leads that describe the screener's rank or percentile (the card's IV rank chip and the screen tier's IV rank and IV pct chips) says the tenor is undocumented");
    const ideas = await page.evaluate(() => {
      const k = document.querySelector("#ftVerdict .ft-ideas-k");
      const tag = k && k.querySelector(".ui-calib");
      if (!tag) return { ideas: document.querySelectorAll("#ftVerdict .ft-idea[data-structure]").length, tag: null };
      window.FlowsUI.openInfo(tag);
      const out = { ideas: document.querySelectorAll("#ftVerdict .ft-idea[data-structure]").length, tag: tag.textContent, title: document.getElementById("fxPopT").textContent,
        lead: document.querySelector("#fxPop .ui-lead").textContent, after: tag.previousElementSibling ? tag.previousElementSibling.textContent : null };
      window.FlowsUI.closeInfo();
      return out;
    });
    ok(ideas.ideas > 0, `the engine's ideas are drawn (${ideas.ideas})`);
    eq(ideas.tag, "Not yet calibrated", "and their key, where the real-world chance and EV are named, says the probability is not yet calibrated");
    eq(ideas.after, "Real world", "beside the real-world key itself");
    eq(ideas.title + " | " + ideas.lead, "Not yet calibrated | Model probability, not yet checked against outcomes.", "its popover is the plan's sentence");
    const worlds = await page.evaluate(() => {
      const m = document.getElementById("m-worlds");
      const keys = m ? [...m.querySelectorAll(".ui-legend .ui-key")].map((n) => n.textContent) : [];
      return { real: keys.includes("Real world"), tags: m ? m.querySelectorAll(".ui-legend .ui-calib").length : 0 };
    });
    ok(worlds.real, "the two-worlds module draws a real-world law for this card");
    eq(worlds.tags, 1, "and its legend, above the lead idea's real-world chance, carries the same note once");
    const aside = clone(full);
    aside.engine.ideas = [];
    aside.engine.noTrade = { code: "ev.none-positive", closest: aside.engine.structures[0].id };
    await mount(page, aside, { neuron: { ...engineSummary(aside), tier: "stand-aside", code: "ev.none-positive", verdict: "stand-aside", verdictWord: "Stand aside" } });
    const close = await page.evaluate(() => { const c = document.querySelector("#ftVerdict .ft-aside .ft-aside-c"); return c ? { text: c.innerText.replace(/\s+/g, " "), tag: !!c.querySelector(".ui-calib") } : null; });
    ok(close && close.tag, `a stand-aside that prints its closest structure's real-world chance and EV carries the note too (${close && close.text})`);
    const cols = ["report date", "report time", "expected move (fraction)", "1d move", "1w move", "pre 1w move", "long straddle 1d", "long straddle 1w"];
    const prior = new Date(Date.parse(full.sessionDate + "T00:00:00Z") - 120 * 864e5).toISOString().slice(0, 10);
    const rows = [[prior, "postmarket", 0.05, 0.08, 0.09, 0.01, 1.4, 0.6], [prior, "postmarket", 0.05, -0.02, -0.03, 0.0, -0.3, -0.5],
      [prior, "premarket", 0.04, 0.06, 0.04, -0.01, 0.9, null], [prior, "postmarket", 0.06, 0.03, 0.05, 0.02, null, null]];
    const earnings = { status: "ok", next: null, n: 4, beat: 0.5, ls1dHit: 2 / 3, ls1wHit: 0.5, medianRatio: 1.1, medianAbsMove: 0.045, medianExpected: 0.05,
      drift: null, runup: 0.005, events: rows, eventCols: cols, masked: 0, minEvents: 4, rules: {} };
    await mount(page, clone(full), { cardX: { ...(cardXOf(full.ticker) || {}), earnings } });
    const ev = await page.evaluate(() => {
      const m = document.getElementById("m-events");
      if (!m) return null;
      const subs = Object.fromEntries([...m.querySelectorAll(".ui-metric")].map((x) => [(x.querySelector(".ui-metric-l") || {}).textContent, (x.querySelector(".ui-metric-s") || {}).textContent || null]));
      return { subs };
    });
    ok(ev, "the Events module draws for a card-x that holds an earnings history");
    eq(ev.subs.Beat, "2 of 4 moved > priced", "D6: the beat share says how many reports it is a share of, beside the share itself, so 50% of four reports is not read as a rate");
    eq(ev.subs.Straddle, "2 of 3 hit, 1d", "and the straddle hit rate counts only the reports the feed published a straddle value for: three of the four here, not the four the beat share reads");
    const evInfo = (await modInfo(page, "m-events")).replace(/\s+/g, " ");
    ok(/Beat share 50% \(2 of 4 reports\)/.test(evInfo), `the popover's beat share carries the same count (${evInfo.slice(0, 400)})`);
    ok(/Long straddle 1d \/ 1w 67% \/ 50% profitable \(2 of 3 \/ 1 of 2 reports\)/.test(evInfo), "and the 1d and 1w straddle rates each carry their own count");
    const s0 = Date.parse(full.sessionDate + "T00:00:00Z");
    const d1 = [0.6, -0.4, 0.8, 0.3, -0.2, 0.5, -0.1, 0.9, 0.4, -0.3, 0.7, -0.5], w1 = [0.5, -0.4, 0.6, -0.3, 0.2, -0.2, -0.1, 0.4, 0.3, -0.3, 0.6, -0.5];
    const vendorRows = d1.map((v, i) => ({ report_date: new Date(s0 - (40 + 91 * i) * 864e5).toISOString().slice(0, 10), report_time: "postmarket", expected_move_perc: 0.05,
      post_earnings_move_1d: i % 2 ? -0.04 : 0.06, post_earnings_move_1w: i % 2 ? -0.05 : 0.07, pre_earnings_move_1w: 0.01, long_straddle_1d: v, long_straddle_1w: w1[i] }));
    const hist12 = earningsHistory(vendorRows, { sessionDate: full.sessionDate });
    eq(hist12.status + " " + hist12.events.length + " " + hist12.ls1dN + " " + hist12.ls1wN, "ok 12 12 12", "the nightly publishes the straddle denominators beside the shares: twelve reports, every one with a 1d and a 1w straddle value");
    eq(Math.round(hist12.ls1dHit * 12) + " " + Math.round(hist12.ls1wHit * 12), "7 6", "seven of the twelve 1d straddles and six of the twelve 1w straddles paid");
    const whole = cardXPayload(full.ticker, { earnings: hist12 }, { sessionDate: full.sessionDate });
    const cutX = cardXPayload(full.ticker, { earnings: hist12 }, { sessionDate: full.sessionDate, budgetBytes: whole.bytes - 40 });
    ok(cutX.shed.includes("earnings.events") && cutX.earnings.events.length === 8, `a card-x over its budget sheds the event rows to the eight newest while the shares stay over twelve (${cutX.shed.join(",")})`);
    const cutRows = cutX.earnings.events.filter((r) => r[6] !== null);
    eq(cutRows.filter((r) => r[6] > 0).length + " of " + cutRows.length, "5 of 8", "so a count rebuilt from the rows that are left would read 5 of 8 against a 58% share");
    const evSubs = () => page.evaluate(() => {
      const m = document.getElementById("m-events");
      return m ? Object.fromEntries([...m.querySelectorAll(".ui-metric")].map((x) => [(x.querySelector(".ui-metric-l") || {}).textContent, (x.querySelector(".ui-metric-s") || {}).textContent || null])) : null;
    });
    await mount(page, clone(full), { cardX: { ...(cardXOf(full.ticker) || {}), ...cutX } });
    const cutSubs = await evSubs();
    eq(cutSubs && cutSubs.Straddle, "7 of 12 hit, 1d", "with the denominators published, the straddle count is the nightly's own: 7 of 12, not 5 of 8");
    const cutInfo = (await modInfo(page, "m-events")).replace(/\s+/g, " ");
    ok(/Long straddle 1d \/ 1w 58% \/ 50% profitable \(7 of 12 \/ 6 of 12 reports\)/.test(cutInfo) && !/of 8/.test(cutInfo), `and the popover gives the same counts and no count over the shed rows (${cutInfo.slice(0, 600)})`);
    const oldX = clone(cutX);
    delete oldX.earnings.ls1dN;
    delete oldX.earnings.ls1wN;
    await mount(page, clone(full), { cardX: { ...(cardXOf(full.ticker) || {}), ...oldX } });
    const oldSubs = await evSubs();
    eq(oldSubs && oldSubs.Straddle, "1d hit rate", "a card-x written before the denominators were published, whose event rows were shed, prints no count rather than one over the rows that are left");
    const oldInfo = (await modInfo(page, "m-events")).replace(/\s+/g, " ");
    ok(/Long straddle 1d \/ 1w 58% \/ 50% profitable/.test(oldInfo) && !/of 8/.test(oldInfo) && !/profitable \(/.test(oldInfo), `and its popover keeps the shares and drops the count (${oldInfo.slice(0, 600)})`);
    const impliedSub = async (term, impliedNext) => {
      await mount(page, clone(full), { cardX: { ...(cardXOf(full.ticker) || {}), earnings: { ...earnings, impliedNext }, term } });
      const subs = await evSubs();
      return subs ? subs.Implied : undefined;
    };
    for (const [code, said] of [["far", "expiries far apart"], ["noisy", "within quote noise"], ["no-premium", "none in the options"]]) {
      eq(await impliedSub({ status: "ok", eventMove: { sd: null }, silent: { eventMove: code } }, null), said, `a dash on the Implied tile says why in words under the figure (${code})`);
    }
    eq(await impliedSub({ status: "ok", eventMove: { sd: null } }, null), "not on card", "and a dash with no reason on the card says it is not on the card");
    eq(await impliedSub({ status: "ok", eventMove: { sd: null }, silent: { eventMove: "far" } }, { em: 0.05 }), null, "while a priced move carries no reason");
    eq(errors.length, 0, `the honesty copy throws nothing (${errors.join("; ")})`);
    await page.close();
  }

} finally {
  await browser.close();
}
console.log(`flows-ticker-contract: ${checks} checks passed`);
