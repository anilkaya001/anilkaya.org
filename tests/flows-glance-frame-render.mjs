import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import * as F from "./dossier-fixtures.mjs";
import { dropKeeper } from "./lib/inert-keeper.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const clone = (x) => JSON.parse(JSON.stringify(x));
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
const SHOTS = process.env.GLANCE_SHOTS || "";

const card = F.card(F.T);
const T = card.ticker;
const AT = "2026-10-02T14:30:00.000Z";
const MINUS = String.fromCharCode(0x2212);
const SRC_JS = fs.readFileSync(path.join(ROOT, "assets/js/flows-ticker.js"), "utf8");
const SRC_CSS = fs.readFileSync(path.join(ROOT, "assets/css/flows-ticker.css"), "utf8");
const PAGE_HTML = FLOWS_PAGES.tickerPage({ username: "test", scenes: true });
const cite = (id, label, display, o = {}) => ({ id, label, display, asOf: "2026-10-02T14:24:00.000Z", kind: id.split(".")[0], grade: 3, ...o });

const READ = {
  version: 1, status: "ready", ticker: T, generated: true, label: "Model wording", model: "@cf/zai-org/glm-4.7-flash", modelName: "Glm 4.7 Flash", neurons: 56, tokens: { in: 5400, out: 700 },
  provenance: "Model wording by Glm 4.7 Flash. It cost 56 neurons.", note: null, why: null, fingerprint: "d1.abc", asOf: AT, session: "2026-10-01", generatedAt: "2026-10-02T14:31:00.000Z",
  coverage: { ok: 9, partial: 2, withheld: 0, pending: 1 }, tags: [],
  sections: {
    identity: null,
    now: { text: "Dealers are holding the name near $127, and option flow leans bullish into the report.", cites: [cite("price.last", "Last price", "$127.40")] },
    drivers: [
      { text: "Dealers are long gamma, +$854M per 1% move, so their hedging damps moves.", cites: [cite("options.gex", "Gamma book", "+$854M per 1%"), cite("options.hedge", "Hedging", MINUS + "$1.11B", { asOf: "2026-10-02T00:10:00.000Z" })] },
      { text: "Below the $124 flip the book turns short gamma and the pinned read breaks.", cites: [cite("options.flip", "Flip", "124.00")] },
    ],
    tensions: [{ text: "Analysts lean buy while insiders sold.", cites: [cite("analysts.buy", "Analysts", "64% buy"), cite("insiders.net", "Insiders", MINUS + "$92.9M")] }],
    unknown: [{ text: "Fundamentals are withheld, so nothing is claimed about revenue.", missing: ["fundamentals"] }],
    watch: [{ text: "Report Nov 2 after the close.", cites: [cite("events.next", "Report", "Nov 2")] }],
  },
  refused: [],
};
const CITES = 7;
const ONE_SIDED = clone(READ);
ONE_SIDED.sections.tensions = [{ text: "Flow leans to puts while price is stretched.", cites: [cite("flow.lean", "Lean", MINUS + "0.47")] }];
const ONE_SIDED_LATE = clone(ONE_SIDED);
ONE_SIDED_LATE.sections.drivers.push({ text: "The report lands inside the month the chart shows.", cites: [cite("events.next", "Report", "Nov 2")] });
ONE_SIDED_LATE.sections.tensions = [{ text: "Flow leans to puts while price is stretched far above its fifty-day line and the dealer book still damps every move it makes.", cites: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => cite("flow.f" + i, "Factor " + i, String(i))) }];
const HELD = { ...clone(READ), held: "previous", refreshing: false, retryAfterS: 900, note: "This reading was written for an earlier dossier of " + T + " and is kept until a reading of the current one is written and passes the checks." };
const HELD_SOON = { ...clone(HELD), refreshing: true, retryAfterS: undefined };
const FALLBACK = { ...clone(READ), status: "fallback", generated: false, label: "Deterministic reading", model: null, modelName: null, neurons: null, why: "cooldown", provenance: "Deterministic reading." };
const GENERATING = { ...clone(FALLBACK), status: "generating", why: "generating" };
const BOXED = { version: 1, status: "generating", ticker: T, generated: false, provenance: "The dossier is being assembled.", note: "The dossier for " + T + " is still being assembled.", why: "assembling", asOf: null, coverage: { ok: 0, partial: 0, withheld: 0, pending: 0 }, tags: [], sections: { identity: null, now: null, drivers: [], tensions: [], unknown: [], watch: [] }, refused: [] };
const ABSENT = { ...clone(BOXED), status: "absent", why: "nothing", note: "Nothing is held for " + T + " that a reading can be written from.", asOf: AT, sections: { identity: null, now: null, drivers: [], tensions: [], unknown: [{ text: "Headlines are pending.", missing: ["news"] }], watch: [] } };
const UNAVAILABLE = { ...clone(ABSENT), status: "unavailable", why: "store", note: "The reading could not be read." };
const HOSTILE = clone(READ);
HOSTILE.sections.now = { text: "Price <img src=x onerror=\"window.__pwned=1\"> <script>window.__pwned=2</script> **bold**", cites: [cite("price.last", "<b>Last</b>", "<img src=x onerror=\"window.__pwned=3\">")] };

const STUB = `(() => {
  const UI = window.FlowsUI;
  window.__glance = { mounts: [], ranges: [], destroyed: 0 };
  const mount = (card, hosts, opts) => {
    window.__glance.mounts.push({ ticker: card.ticker, keys: Object.keys(opts).sort().join(), range: opts.range, hasReading: !!opts.reading, hosts: Object.keys(hosts).sort().join() });
    hosts.chart.textContent = "chart";
    for (let i = 0; i < 6; i++) { const c = document.createElement("section"); c.className = "ui-card"; c.dataset.claims = "1 3"; c.textContent = "card " + i; hosts.cards.append(c); }
    return { setRange(r) { window.__glance.ranges.push(r); }, update(n) { (window.__glance.updates = window.__glance.updates || []).push({ keys: Object.keys(n).sort().join(), claims: (n.claims || []).map((c) => c.id).join() }); }, destroy() { window.__glance.destroyed++; } };
  };
  window.FlowsUI = Object.freeze({ ...UI, tickerGlance: Object.freeze({ mount }) });
  document.addEventListener("ft:focus", (e) => { (window.__focus = window.__focus || []).push(e.detail); });
})();`;
const LAB_STUB = `(() => { window.__labLoaded = (window.__labLoaded || 0) + 1; window.FlowsUI = Object.freeze({ ...window.FlowsUI, moveLab: Object.freeze({ mount(h) { h.dataset.mounted = "1"; } }) }); })();`;

const counts = { lab: 0 };

async function mount(page, read, o = {}) {
  counts.lab = 0;
  const queue = (o.queue || []).slice();
  const neuron = { status: "ok", scope: T, summary: "Pinned near $127, flow leaning bullish into the report.", ideas: [], tier: "priced", code: null, why: null, ...(o.neuron || {}), read };
  const api = {
    card: o.card || card, summary: neuron, "card-x": { status: "pending" }, hist: { status: "pending" }, tape: { status: "pending" }, meta: { status: "pending" }, events: { status: "pending", rows: [] },
    now: { serverNow: Date.parse(card.generatedAt || "2026-08-24T22:00:00Z"), phase: { phase: "closed", session: card.sessionDate, trading: false, endsAt: null }, keys: {} },
  };
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (await dropKeeper(route, u.pathname, o.js || o.css)) return;
    if (u.pathname === "/assets/js/flows-ticker-glance.js") return route.fulfill({ contentType: "text/javascript", body: o.noGlance ? "" : STUB });
    if (u.pathname === "/assets/js/flows-ticker-movelab.js") { counts.lab++; return route.fulfill({ contentType: "text/javascript", body: LAB_STUB }); }
    if (u.pathname === "/assets/js/flows-ticker.js" && o.js) return route.fulfill({ contentType: "text/javascript", body: o.js(SRC_JS) });
    if (u.pathname === "/assets/css/flows-ticker.css" && o.css) return route.fulfill({ contentType: "text/css", body: o.css(SRC_CSS) });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/flows/")) {
      const key = u.pathname.slice("/api/flows/".length);
      const next = key === "summary" && queue.length ? queue.shift() : null;
      const body = next ? { ...neuron, read: next } : key === "board" ? { status: "pending", rows: [] } : api[key] === undefined ? { status: "pending" } : api[key];
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
    }
    if (u.pathname.startsWith("/flows/ticker")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: o.html || PAGE_HTML });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.goto("https://example.test/flows/ticker/?t=" + encodeURIComponent(T) + (o.hash ? "#" + o.hash : ""));
  await page.waitForFunction(() => { const s = document.getElementById("ftStatus"); return s && s.textContent !== "Loading the name\u2026"; }, null, { timeout: 15000 });
  await page.waitForTimeout(250);
}

const visibleText = (sel) => (page) => page.evaluate((s) => { const c = document.querySelector(s).cloneNode(true); c.querySelectorAll(".visually-hidden").forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, " ").trim(); }, sel);
const railText = visibleText("#ftReadRail");
const frameText = visibleText("#ftGlance");

async function scenario(page) {
  const r = {};
  const vp = page.viewportSize();
  const geo = await page.evaluate(() => {
    const b = (s) => { const e = document.querySelector(s); if (!e) return null; const x = e.getBoundingClientRect(); return { top: x.top, bottom: x.bottom, height: x.height, left: x.left, right: x.right }; };
    const rail = document.getElementById("ftReadRail");
    return { strip: b("#ftStrip"), main: b("#ftGMain"), chart: b("#ftGlanceChart"), rail: b("#ftReadRail"), cards: b("#ftGlanceCards"), dock: b("#ftDock"), hero: b("#ftHero"), railFits: rail.scrollHeight <= rail.clientHeight + 1, sy: scrollY, scrollW: document.documentElement.scrollWidth };
  });
  r.geoFits = !!geo.strip && !!geo.dock && [geo.hero, geo.strip, geo.main, geo.cards, geo.dock].every((x) => x && x.bottom <= vp.height + 0.5 && x.top >= 0) && geo.sy === 0;
  r.railFits = geo.railFits;
  r.chartLeftOfRail = geo.chart.right <= geo.rail.left + 0.5 && Math.abs(geo.chart.top - geo.rail.top) < 60;
  r.noOverflow = geo.scrollW <= vp.width;

  const claims = await page.$$eval("#ftReadRail .ft-claim", (bs) => bs.map((b) => b.dataset.claim));
  r.claimIds = claims.join(",") === "1,2,3,4";
  await page.evaluate(() => { window.__focus = []; });
  await page.hover('#ftReadRail .ft-claim[data-claim="3"]');
  await page.waitForFunction(() => window.__focus.length >= 1 && !!document.querySelector(".ft-foot-cs") && document.getElementById("ftReadRail").dataset.focus === "3", null, { timeout: 15000 });
  const hov = await page.evaluate(() => ({ log: window.__focus.slice(), foot: document.querySelector(".ft-foot-cs") ? document.querySelector(".ft-foot-cs").dataset.claim : null, text: document.querySelector(".ft-foot").textContent, on: [...document.querySelectorAll(".ft-claim.is-on")].map((b) => b.dataset.claim), focus: document.getElementById("ftReadRail").dataset.focus }));
  r.hoverEmits = hov.log.length === 1 && hov.log[0].id === "3" && hov.log[0].source === "claim";
  r.footSwaps = hov.foot === "3" && /Flip/.test(hov.text) && /124\.00/.test(hov.text) && hov.on.join() === "3" && hov.focus === "3";
  await page.mouse.move(5, 400);
  await page.waitForFunction(() => window.__focus.length >= 2 && !document.querySelector(".ft-foot-cs") && document.getElementById("ftReadRail").dataset.focus === "", null, { timeout: 15000 });
  const left = await page.evaluate(() => ({ log: window.__focus.slice(), cs: !!document.querySelector(".ft-foot-cs"), text: document.querySelector(".ft-foot").textContent, focus: document.getElementById("ftReadRail").dataset.focus }));
  r.leaveEmitsNull = left.log.length === 2 && left.log[1].id === null;
  r.footReverts = !left.cs && /sources/.test(left.text) && left.focus === "";
  await page.evaluate(() => { window.__focus = []; document.querySelector('#ftReadRail .ft-claim[data-claim="2"]').focus(); });
  await page.waitForFunction(() => window.__focus.length >= 1 && !!document.querySelector(".ft-foot-cs"), null, { timeout: 15000 });
  const foc = await page.evaluate(() => ({ log: window.__focus.slice(), foot: document.querySelector(".ft-foot-cs") && document.querySelector(".ft-foot-cs").dataset.claim }));
  r.focusEmits = foc.log.length >= 1 && foc.log[0].id === "2" && foc.foot === "2";
  await page.evaluate(() => document.activeElement.blur());
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("ft:focus", { bubbles: true, detail: { id: "1", source: "mark" } })));
  const ext = await page.evaluate(() => ({ foot: document.querySelector(".ft-foot-cs") && document.querySelector(".ft-foot-cs").dataset.claim, on: [...document.querySelectorAll(".ft-claim.is-on")].map((b) => b.dataset.claim).join() }));
  r.markDrivesRail = ext.foot === "1" && ext.on === "1";
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("ft:focus", { bubbles: true, detail: { id: null, source: "mark" } })));

  await page.click("#ftAllCites");
  const pop = await page.evaluate(() => { const p = document.querySelector(".ft-pop"); return p ? { n: p.querySelectorAll("li").length, text: p.textContent, role: p.getAttribute("role"), times: [...p.querySelectorAll("li i")].map((i) => i.textContent) } : null; });
  r.allCitesPop = !!pop && pop.n === CITES && pop.times.every((t) => /^\d\d:\d\d TRT$/.test(t)) && /options\.gex/.test(pop.text) && /\+\$854M per 1%/.test(pop.text);
  await page.keyboard.press("Escape");
  const closed = await page.evaluate(() => ({ pop: !!document.querySelector(".ft-pop"), foc: document.activeElement && document.activeElement.id }));
  r.popEsc = !closed.pop && closed.foc === "ftAllCites";
  await page.click("#ftUnknown");
  const unk = await page.evaluate(() => { const p = document.querySelector(".ft-pop"); return p ? p.textContent : ""; });
  r.unknownPop = /Fundamentals are withheld/.test(unk) && /fundamentals/.test(unk);
  await page.keyboard.press("Escape");

  const rt = await railText(page), ft = await frameText(page);
  r.noModelInRail = !/Glm|glm|neurons|56|@cf/.test(rt);
  r.noAgreeWording = !/\b(agree|agrees|agreed|against|unknown)\b/i.test(ft) && !/\d+ of \d+ packets/.test(ft);
  r.noBar = (await page.$$eval("#ftStrip *", (n) => n.filter((e) => /cov|bar|segment/i.test(String(e.className)) || e.getAttribute("role") === "img" || e.getAttribute("role") === "meter" || e.tagName === "PROGRESS" || e.tagName === "METER").length)) === 0;
  r.stripParts = await page.evaluate(() => { const s = document.getElementById("ftStrip"); return !!s.querySelector(".ft-neuron") && /Neuron/.test(s.querySelector(".ft-strip-k").textContent) && /Pinned near/.test(s.querySelector(".ft-strip-line").textContent) && /Engine/.test(s.querySelector(".ft-eng").textContent) && [...s.children].filter((c) => !c.classList.contains("nn-edge")).length === 3; });
  r.oneLine = await page.evaluate(() => { const l = document.querySelector(".ft-strip-line"); return l.getBoundingClientRect().height < 24 && getComputedStyle(l).textOverflow === "ellipsis"; });

  const dockBtns = await page.$$eval("#ftDock .ft-dock-b", (b) => b.map((x) => x.dataset.mod));
  r.dockList = dockBtns.includes("m-movelab") && dockBtns.length >= 3 && dockBtns.includes("m-tape");
  r.gridHiddenByDefault = await page.evaluate(() => document.getElementById("ftGrid").hidden && document.getElementById("ftDive").hidden && document.getElementById("ftVerdict").getClientRects().length === 0 && document.querySelectorAll("#ftStrip .ft-strip-line").length === 1);
  r.ideasTab = dockBtns[0] === "m-ideas" && await page.evaluate(() => !!document.querySelector("#m-ideas #ftVerdict .ft-ideas"));
  await page.click("#ftDock .ft-dock-a");
  r.allShows = await page.evaluate(() => !document.getElementById("ftGrid").hidden && !document.getElementById("ftDive").hidden && /Back to one screen/.test(document.querySelector("#ftDock .ft-dock-a").textContent));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(1800);
  const before = await page.evaluate(() => { const g = document.getElementById("ftGrid"); const t = document.getElementById("m-tape"); const x = t.getBoundingClientRect(); return { gh: g.getBoundingClientRect().height, th: x.height, tt: x.top - g.getBoundingClientRect().top, labs: window.__labLoaded || 0, order: [...g.children].map((c) => c.id || c.className).join("|"), tops: [...g.children].map((c) => Math.round(c.getBoundingClientRect().top - g.getBoundingClientRect().top)).join() }; });
  r.labNotYet = counts.lab === 0;
  await page.click('#ftDock .ft-dock-b[data-mod="m-tape"]');
  await page.waitForTimeout(150);
  const open = await page.evaluate(() => {
    const s = document.querySelector(".ft-sheet");
    const ph = document.querySelector('.ft-ph[data-for="m-tape"]');
    const b = s && s.getBoundingClientRect();
    const fm = document.getElementById("flowsMain");
    return { dialog: !!s && s.getAttribute("role") === "dialog" && s.getAttribute("aria-modal") === "true", modIn: !!s && s.querySelector("#m-tape") !== null, ph: ph ? ph.getBoundingClientRect().height : -1, inert: fm.inert, focusIn: !!s && s.contains(document.activeElement), bottom: b && b.bottom, height: b && b.height, selected: s ? [...s.querySelectorAll('.ft-sheet-tab')].filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.dataset.mod) : [], pressed: document.querySelector('#ftDock [data-mod="m-tape"]').getAttribute("aria-pressed"), dup: document.querySelectorAll("#m-tape").length };
  });
  r.sheetOpens = open.dialog && open.modIn && open.dup === 1 && open.selected.join() === "m-tape" && open.pressed === "true";
  r.sheetGeometry = open.bottom <= vp.height && open.height <= Math.max(470, vp.height * 0.5) + 1 && open.height >= 300;
  r.placeholder = Math.abs(open.ph - before.th) < 1.5;
  r.behindInert = open.inert === true && open.focusIn;
  let trapped = true;
  for (let i = 0; i < 24; i++) { await page.keyboard.press("Tab"); const inside = await page.evaluate(() => document.querySelector(".ft-sheet").contains(document.activeElement)); trapped = trapped && inside; }
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Shift+Tab"); const inside = await page.evaluate(() => document.querySelector(".ft-sheet").contains(document.activeElement)); trapped = trapped && inside; }
  r.focusTrapped = trapped;
  await page.evaluate(() => document.querySelector('.ft-sheet-tab[aria-selected="true"]').focus());
  const tabs = await page.$$eval('.ft-sheet-tab', (t) => t.map((x) => x.dataset.mod));
  await page.keyboard.press("ArrowRight");
  const arrow = await page.evaluate(() => ({ sel: [...document.querySelectorAll('.ft-sheet-tab')].filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.dataset.mod).join(), mod: document.querySelector(".ft-sheet-b > .ft-m") && document.querySelector(".ft-sheet-b > .ft-m").id, foc: document.activeElement.dataset.mod, tape: document.querySelector("#m-tape").closest(".ft-sheet") === null }));
  const nextTab = tabs[(tabs.indexOf("m-tape") + 1) % tabs.length];
  r.arrowRight = arrow.sel === nextTab && arrow.mod === nextTab && arrow.foc === nextTab && arrow.tape;
  await page.keyboard.press("ArrowLeft");
  const back = await page.evaluate(() => document.querySelector(".ft-sheet-b > .ft-m").id);
  r.arrowLeft = back === "m-tape";
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => {
    const g = document.getElementById("ftGrid"); const t = document.getElementById("m-tape"); const x = t.getBoundingClientRect();
    return { sheet: !!document.querySelector(".ft-sheet"), scrim: !!document.querySelector(".ft-scrim"), gh: g.getBoundingClientRect().height, th: x.height, tt: x.top - g.getBoundingClientRect().top, inGrid: t.parentNode === g, ph: document.querySelectorAll(".ft-ph").length, inert: document.getElementById("flowsMain").inert, foc: document.activeElement && document.activeElement.dataset && document.activeElement.dataset.mod, order: [...g.children].map((c) => c.id || c.className).join("|"), tops: [...g.children].map((c) => Math.round(c.getBoundingClientRect().top - g.getBoundingClientRect().top)).join() };
  });
  r.escCloses = !after.sheet && !after.scrim && after.inert === false;
  r.focusReturned = after.foc === "m-tape";
  r.moduleRestored = after.inGrid && after.ph === 0 && after.order === before.order;
  r.noShift = Math.abs(after.gh - before.gh) < 2 && Math.abs(after.tt - before.tt) < 2 && Math.abs(after.th - before.th) < 3;

  await page.click('#ftDock .ft-dock-b[data-mod="m-movelab"]');
  for (let i = 0; i < 25 && counts.lab < 1; i++) await page.waitForTimeout(200);
  r.labLoadsOnOpen = counts.lab >= 1;
  await page.mouse.click(300, 60);
  await page.waitForTimeout(100);
  r.scrimCloses = (await page.evaluate(() => !document.querySelector(".ft-sheet"))) && (await page.evaluate(() => document.getElementById("m-movelab").parentNode === document.getElementById("ftGrid")));

  r.rangeNamed = await page.evaluate(() => { const host = document.getElementById("ftGRange"), list = host && host.querySelector('[role="tablist"]'); return !!list && list.getAttribute("aria-label") === "Chart range" && host.title === "Chart range" && ![...document.querySelectorAll('[role="tablist"]')].some((x) => x.getAttribute("aria-label") === "Range"); });
  await page.click('#ftGRange [role="tab"]:nth-child(3)');
  await page.waitForFunction(() => window.__glance.ranges.length > 0, null, { timeout: 4000 }).catch(() => {});
  const g = await page.evaluate(() => window.__glance);
  r.rangeWired = g.ranges.join() === "3M" && g.mounts.length >= 1 && g.mounts[0].range === "1M" && g.mounts[0].hasReading && g.mounts[0].keys === "cardX,claims,expiry,range,reading,summary,tape" && g.mounts[0].hosts === "cards,chart" && g.mounts[0].ticker === T;
  await page.click("#ftDock .ft-dock-a");
  r.allToggles = await page.evaluate(() => document.getElementById("ftGrid").hidden && document.getElementById("ftDive").hidden && /Every module, as one page/.test(document.querySelector("#ftDock .ft-dock-a").textContent));
  r.moduleGridKept = await page.evaluate(() => { const ids = [...document.querySelectorAll("#ftGrid > .ui-mod")].map((m) => m.id); return ids.length >= 6 && ids.includes("m-signal") && ids.includes("m-gamma") && document.getElementById("ftDive").textContent === "Dive" && !!document.getElementById("fxIndex"); });
  return r;
}

const browser = await chromium.launch();
try {
  const errors = [];
  const newPage = async (w, h, touch) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    return p;
  };

  const sizes = {};
  for (const [w, h] of [[1440, 820], [1024, 768], [1920, 1080]]) {
    const page = await newPage(w, h);
    await mount(page, READ);
    const r = await scenario(page);
    for (const [k, v] of Object.entries(r)) ok(v === true, `${w}x${h}: ${k}`);
    const fit = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sy: (scrollTo(0, 9999), scrollY) }));
    ok(fit.sh <= fit.ih && fit.sy === 0, `${w}x${h}: the page fits one screen with no document scroll (scrollHeight ${fit.sh} of ${fit.ih})`);
    sizes[w] = await page.evaluate(() => ({ chart: document.getElementById("ftGlanceChart").getBoundingClientRect().height, cards: document.getElementById("ftGlanceCards").getBoundingClientRect().height }));
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `glance-${w}.png`) }); }
    await page.close();
  }
  ok(sizes[1920].chart > sizes[1440].chart + 100 && sizes[1920].cards > sizes[1440].cards + 20, `1920 grows the chart (${sizes[1440].chart} to ${sizes[1920].chart}) and the cards (${sizes[1440].cards} to ${sizes[1920].cards})`);

  {
    const page = await newPage(1440, 820);
    const st = async (read, o) => { await mount(page, read, o); return page.evaluate(() => { const r = document.getElementById("ftReadRail"); const c = r.cloneNode(true); c.querySelectorAll(".visually-hidden").forEach((n) => n.remove()); return { text: c.textContent.replace(/\s+/g, " "), status: r.dataset.status || null, claims: r.querySelectorAll(".ft-claim").length, pills: r.querySelectorAll(".ui-pill").length, hidden: r.hidden, src: (document.getElementById("ftReadSrc") || {}).textContent || "" }; }); };
    let s = await st(GENERATING);
    ok(/being written/.test(s.text) && s.claims === 4 && !/Deterministic reading/.test(s.text), "generating: a quiet being-written line over the deterministic text");
    s = await st(FALLBACK);
    ok(/Deterministic reading/.test(s.text) && s.claims === 4 && !/Model wording/.test(s.text), "fallback: the Deterministic reading label sits in the footnote line");
    ok(await page.evaluate(() => /Deterministic reading/.test(document.querySelector(".ft-foot").textContent)), "fallback: the label is in the footnote line only");
    s = await st(BOXED);
    ok(/still being assembled/.test(s.text) && s.claims === 0 && s.pills === 1, "generating with no sections: the note and a state pill");
    s = await st(ABSENT);
    ok(/Nothing is held/.test(s.text) && s.claims === 0 && s.pills === 1 && /What is not known/.test(s.text), "absent: a quiet state chip with the reason and the unknown list");
    s = await st(UNAVAILABLE);
    ok(/could not be read/.test(s.text) && s.claims === 0 && s.pills === 1, "unavailable: a state chip with the reason");
    s = await st(null);
    ok(/No reading is available/.test(s.text) && s.claims === 0 && !s.hidden, "no read object: a quiet line, never a blank rail");
    s = await st(READ);
    ok(/Model wording/.test(s.src) && s.src.length > 0 && !/Model wording/.test(s.text), "provenance is one visually hidden sentence, not rail text");
    s = await st(ONE_SIDED);
    ok(await page.evaluate(() => !document.querySelector(".ft-dis") && [...document.querySelectorAll(".ft-claim-t")].some((n) => /Flow leans to puts/.test(n.textContent))), "a one-cite tension that is already a numbered claim is not repeated in a disagreement box");
    s = await st(ONE_SIDED_LATE);
    const dis = await page.evaluate(() => { const p = document.querySelector(".ft-dis-one"), sup = p && p.querySelector("sup"); if (!p || !sup) return null; const a = p.getBoundingClientRect(), b = sup.getBoundingClientRect(); return { row: !document.querySelector(".ft-dis-row"), inside: b.bottom <= a.bottom + 0.5 && b.right <= a.right + 0.5 && b.top >= a.top - 0.5 && b.height > 0, sup: sup.textContent, claims: [...document.querySelectorAll(".ft-claim-t")].some((n) => /far above its fifty-day/.test(n.textContent)) }; });
    ok(dis && dis.row && !dis.claims, "a one-cite tension past the four claims is a single row in the disagreement box");
    ok(dis && dis.inside && /^(\d+ ){11}\d+$/.test(dis.sup), `and its source numbers sit inside the box, never cut by the two-line clamp (${JSON.stringify(dis)})`);
    s = await st(HELD);
    const held = await page.evaluate(() => { const p = document.querySelector(".ft-rail-held"); return p ? { pill: p.querySelector(".ui-pill") && p.querySelector(".ui-pill").textContent, text: p.textContent, role: p.getAttribute("role") } : null; });
    ok(held && /Stale/.test(held.pill) && /next attempt is in about 15 minutes/.test(held.text) && /earlier dossier/.test(held.text) && held.role === "status", `A READING HELD FROM AN EARLIER DOSSIER says so in the rail, with a Stale pill and when the next attempt is (${JSON.stringify(held)})`);
    s = await st(HELD_SOON);
    const soon = await page.evaluate(() => { const p = document.querySelector(".ft-rail-held"); return p ? { pill: p.querySelector(".ui-pill") && p.querySelector(".ui-pill").textContent, text: p.textContent } : null; });
    ok(soon && /Pending/.test(soon.pill) && /newer reading is being written/.test(soon.text) && /earlier dossier/.test(soon.text), `and while a newer reading is being written, a Pending pill says that (${JSON.stringify(soon)})`);
    s = await st(READ);
    ok(await page.evaluate(() => !document.querySelector(".ft-rail-held")), "a reading of the current dossier carries no held line");
    await st(READ);
    ok(await page.evaluate(() => !!document.querySelector(".ft-dis-row") && document.querySelectorAll(".ft-dis-c").length === 2), "a tension citing two opposed figures is two chips");
    await mount(page, GENERATING, { queue: [GENERATING, READ] });
    await page.waitForFunction(() => document.getElementById("ftReadRail").dataset.status === "ready", null, { timeout: 20000 });
    const up = await page.evaluate(() => ({ n: window.__glance.mounts.length, u: window.__glance.updates || [] }));
    ok(up.n === 1 && up.u.length >= 1 && up.u[up.u.length - 1].claims === "1,2,3,4" && up.u[up.u.length - 1].keys === "card,cardX,claims,expiry,reading,summary,tape", "a reading that lands late updates the mounted chart with the rail's own claim ids, without a second mount");
    const noGl = await newPage(1440, 820);
    await mount(noGl, READ, { noGlance: true });
    ok((await noGl.evaluate(() => document.getElementById("ftGlanceChart").childElementCount)) === 0, "without the chart module the call is guarded and the frame still stands");
    await noGl.close();
    await mount(page, HOSTILE);
    const hs = await page.evaluate(() => ({ bad: document.querySelectorAll("#ftReadRail img, #ftReadRail script, #ftReadRail [onerror]").length, pwned: window.__pwned }));
    ok(hs.bad === 0 && hs.pwned === undefined, "model text never becomes markup in the rail");
    await page.close();
  }

  for (const w of [390, 320]) {
    const page = await newPage(w, 800, true);
    await mount(page, READ);
    const m = await page.evaluate(() => {
      const ol = document.querySelector(".ft-claims");
      const li = [...ol.children].map((x) => x.getBoundingClientRect().width);
      const dock = [...document.querySelectorAll("#ftDock .ft-dock-b, #ftDock .ft-dock-a")].map((b) => b.getBoundingClientRect().height);
      const claim = [...document.querySelectorAll(".ft-claim")].map((b) => b.getBoundingClientRect().height);
      return { sw: document.documentElement.scrollWidth, iw: innerWidth, region: ol.getAttribute("role"), label: ol.getAttribute("aria-label"), snap: getComputedStyle(ol).scrollSnapType, scrolls: ol.scrollWidth > ol.clientWidth, li, dock, claim, cols: getComputedStyle(document.getElementById("ftGlanceCards")).display, tab: ol.tabIndex, order: ["ftStrip", "ftGMain", "ftGlanceCards", "ftDock"].map((id) => document.getElementById(id).getBoundingClientRect().top) };
    });
    const ov = await page.evaluate(() => {
      const r = (q) => { const n = document.querySelector(q); if (!n) return null; if (!n.firstChild || n.firstChild.nodeType !== 3) return n.getBoundingClientRect(); const g = document.createRange(); g.selectNodeContents(n); const a = n.getBoundingClientRect(), b = g.getBoundingClientRect(); return { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) }; };
      const hit = (x, y) => x && y && x.left < y.right - 0.5 && y.left < x.right - 0.5 && x.top < y.bottom - 0.5 && y.top < x.bottom - 0.5;
      const eng = r("#ftStrip .ft-eng");
      return { eng: !!eng, k: hit(eng, r("#ftStrip .ft-strip-k")), line: hit(eng, r("#ftStrip .ft-strip-line")), icon: hit(eng, r("#ftStrip .ft-neuron")), inside: eng && eng.right <= innerWidth };
    });
    ok(ov.eng && !ov.k && !ov.line && !ov.icon && ov.inside, `${w}: the engine chip overlaps neither the Neuron eyebrow, the headline nor the icon (${JSON.stringify(ov)})`);
    const aside = JSON.parse(JSON.stringify(card));
    aside.engine = { expiries: [], ...(aside.engine || {}), structures: [], noTrade: { code: "edge.none", why: "No structure cleared." } };
    await mount(page, READ, { card: aside, neuron: { context: { state: { confidence: 1 } } } });
    const ov2 = await page.evaluate(() => {
      const r = (q) => { const n = document.querySelector(q); if (!n) return null; if (!n.firstChild || n.firstChild.nodeType !== 3) return n.getBoundingClientRect(); const g = document.createRange(); g.selectNodeContents(n); const a = n.getBoundingClientRect(), b = g.getBoundingClientRect(); return { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) }; };
      const hit = (x, y) => x && y && x.left < y.right - 0.5 && y.left < x.right - 0.5 && x.top < y.bottom - 0.5 && y.top < x.bottom - 0.5;
      const eng = r("#ftStrip .ft-eng");
      return { word: document.querySelector("#ftStrip .ft-eng").textContent, k: document.querySelector("#ftStrip .ft-strip-k").textContent, hitK: hit(eng, r("#ftStrip .ft-strip-k")), hitLine: hit(eng, r("#ftStrip .ft-strip-line")), hitIcon: hit(eng, r("#ftStrip .ft-neuron")), inside: eng.right <= innerWidth && eng.left >= 0 };
    });
    ok(/stand aside/.test(ov2.word) && /confidence 1 of 2/i.test(ov2.k), `${w}: the stand-aside case carries its chip and the confidence eyebrow (${ov2.word} / ${ov2.k})`);
    ok(!ov2.hitK && !ov2.hitLine && !ov2.hitIcon && ov2.inside, `${w}: Engine: stand aside wraps clear of the confidence eyebrow and the headline (${JSON.stringify(ov2)})`);
    await mount(page, READ);
    ok(m.sw <= m.iw, `${w}: no horizontal page overflow (${m.sw} of ${m.iw})`);
    ok(m.region === "region" && /swipe/.test(m.label) && m.tab === 0 && /x mandatory/.test(m.snap) && m.scrolls, `${w}: claims are a labelled, focusable, scroll-snapped region that scrolls`);
    ok(m.li.length === 4 && m.li.every((x) => Math.abs(x - 300) < 1), `${w}: each claim card is 300 px wide`);
    ok(m.dock.every((x) => x >= 44) && m.claim.every((x) => x >= 44), `${w}: dock and claim targets are at least 44 px`);
    ok(m.cols === "block", `${w}: the cards host is a plain block, so the glance module is the only grid that lays the cards out`);
    ok(m.order.every((v, i, a) => !i || v > a[i - 1]), `${w}: verdict, chart and reading, cards, dock stack in order`);
    const reach = async (p, from) => {
      await p.evaluate((from) => { const bs = [...document.querySelectorAll("#ftDock .ft-dock-b")].filter((x) => x.getAttribute("aria-disabled") !== "true"); bs[bs.length - 1 - from].click(); }, from);
      await p.waitForSelector('.ft-sheet-tab[aria-selected="true"]');
      return p.evaluate(() => { const on = document.querySelector('.ft-sheet-tab[aria-selected="true"]'); const sc = on.parentNode.parentNode; const a = on.getBoundingClientRect(), s = sc.getBoundingClientRect(); return { mod: on.dataset.mod, over: sc.scrollWidth > sc.clientWidth + 1, left: a.left - s.left, right: s.right - a.right, focused: document.activeElement === on }; });
    };
    const reached = (r) => r.over && r.left >= -0.5 && r.right >= -0.5 && r.focused;
    const first = await reach(page, 0);
    ok(reached(first), `${w}: the sheet opens with its selected tab (${first.mod}) inside the scrolling strip (${JSON.stringify(first)})`);
    await page.keyboard.press("Escape");
    await page.waitForSelector(".ft-sheet-tab", { state: "detached" });
    const second = await reach(page, 1);
    ok(reached(second), `${w}: and a second opening lands the next module's tab in view too (${JSON.stringify(second)})`);
    if (w === 320) {
      const planted = await newPage(320, 800, true);
      const js = (s) => s.replace("if (on) on.focus();", "if (on) on.focus({ preventScroll: true });").replace('    tab.scrollIntoView({ inline: "center", block: "nearest" });\n', "");
      ok(js(SRC_JS) !== SRC_JS, "the planted sheet build changes the source");
      await mount(planted, READ, { js });
      const bad = await reach(planted, 0);
      ok(!reached(bad), `PLANTED: focusing the selected tab without scrolling leaves it off screen (${JSON.stringify(bad)})`);
      await planted.close();
    }
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `glance-${w}.png`) });
    await page.close();
  }

  {
    const read = (p) => p.evaluate(() => { const on = document.querySelector('.ft-sheet-tab[aria-selected="true"]'); const sc = on.parentNode.parentNode; const a = on.getBoundingClientRect(), s = sc.getBoundingClientRect(); return { mod: on.dataset.mod, over: sc.scrollWidth > sc.clientWidth + 1, left: a.left - s.left, right: s.right - a.right }; });
    const open = async (p, mod) => {
      await p.evaluate((m) => { document.querySelector('#ftDock .ft-dock-b[data-mod="' + m + '"]').click(); }, mod);
      await p.waitForSelector('.ft-sheet-tab[aria-selected="true"]');
      return read(p);
    };
    const tap = async (p) => {
      const mod = await p.evaluate(() => { const t = [...document.querySelectorAll(".ft-sheet-tab")]; const last = t[t.length - 1]; last.click(); return last.dataset.mod; });
      await p.waitForFunction((m) => { const on = document.querySelector('.ft-sheet-tab[aria-selected="true"]'); return on && on.dataset.mod === m; }, mod);
      await p.waitForFunction(() => new Promise((done) => { const sc = document.querySelector(".ft-sheet-tab").parentNode.parentNode; let last = sc.scrollLeft, still = 0; const tick = () => { if (sc.scrollLeft === last) still++; else { last = sc.scrollLeft; still = 0; } if (still >= 6) done(true); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }));
      return read(p);
    };
    const whole = (r, mod) => r.mod === mod && r.over && r.left >= -0.5 && r.right >= -0.5;
    const noSeat = (s) => s.replace('    tab.scrollIntoView({ inline: "center", block: "nearest" });\n', "");
    ok(noSeat(SRC_JS) !== SRC_JS, "the planted sheet build without the scroll changes the source");
    for (const w of [390, 375, 360, 320]) {
      for (const mod of ["m-worlds", "m-tape"]) {
        const page = await newPage(w, 800, true);
        await mount(page, READ);
        const r = await open(page, mod);
        ok(whole(r, mod), `${w}: opening ${mod} leaves its whole tab inside the scrolling strip (${JSON.stringify(r)})`);
        const t = await tap(page);
        ok(whole(t, t.mod), `${w}: tapping the last tab from ${mod} brings the whole tab into the strip (${JSON.stringify(t)})`);
        await page.close();
        const planted = await newPage(w, 800, true);
        await mount(planted, READ, { js: noSeat });
        await open(planted, mod);
        const bad = await tap(planted);
        ok(!whole(bad, bad.mod), `PLANTED: tapping the last tab without seating it leaves it cut at ${w} px from ${mod} (${JSON.stringify(bad)})`);
        await planted.close();
      }
    }
  }

  {
    const page = await newPage(1100, 820);
    await mount(page, READ);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, chart: document.getElementById("ftGlanceChart").getBoundingClientRect().right, rail: document.getElementById("ftReadRail").getBoundingClientRect().left }));
    ok(m.sw <= m.iw && m.chart <= m.rail + 1, "1100 px: the glance layout holds beside the rail with no overflow");
    await page.close();
    const p2 = await newPage(800, 800);
    await mount(p2, READ);
    const k = await p2.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, stacked: document.getElementById("ftReadRail").getBoundingClientRect().top >= document.getElementById("ftGlanceChart").getBoundingClientRect().bottom - 1 }));
    ok(k.sw <= k.iw && k.stacked, "800 px: below 900 the frame stacks the chart over the reading");
    await p2.close();
  }

  {
    const bare = clone(card);
    delete bare.engine;
    bare.depth = "index";
    for (const [w, hh] of [[1920, 1080], [1440, 820]]) {
      const page = await newPage(w, hh);
      await mount(page, READ, { card: bare, neuron: { summary: "The greeks imply a squeeze state for " + T + " with flow bearish (confidence 1 of 2).", context: { state: { confidence: 1 } } } });
      const g = await page.evaluate(() => ({ seen: document.getElementById("ftVerdict").getClientRects().length, ideas: !!document.getElementById("m-ideas"), dis: (document.querySelector('#ftDock [data-mod="m-ideas"]') || {}).getAttribute && document.querySelector('#ftDock [data-mod="m-ideas"]').getAttribute("aria-disabled"), sh: document.documentElement.scrollHeight, ih: innerHeight, line: document.querySelector(".ft-strip-line").textContent }));
      ok(g.seen === 0 && !g.ideas && g.dis === "true", `${w}x${hh}: A VERDICT WITH NO IDEAS is not left in its home slot under the dock on the one-screen glance; the strip carries the headline and Ideas is disabled (${JSON.stringify(g)})`);
      ok(g.sh <= g.ih && /squeeze state/.test(g.line), `${w}x${hh}: nothing is cut at the bottom edge (${g.sh} of ${g.ih})`);
      await page.click("#ftDock .ft-dock-a");
      await page.waitForTimeout(200);
      ok(await page.evaluate(() => document.getElementById("ftVerdict").getClientRects().length > 0 && /squeeze state/.test(document.getElementById("ftVerdict").textContent)), `${w}x${hh}: Every module, as one page shows the verdict above the modules`);
      await page.click("#ftDock .ft-dock-a");
      await page.waitForTimeout(200);
      ok(await page.evaluate(() => document.getElementById("ftVerdict").getClientRects().length === 0), `${w}x${hh}: and Back to one screen hides it again`);
      await page.close();
    }
  }

  {
    const html = FLOWS_PAGES.oracleShell(PAGE_HTML, "on", "ticker");
    for (const [w, hh] of [[1920, 1080], [1440, 820], [1024, 768]]) {
      const page = await newPage(w, hh);
      await mount(page, READ, { html });
      await page.waitForFunction(() => { const o = document.getElementById("fxOracle"); return o && !o.hidden && o.getBoundingClientRect().width > 0; }, null, { timeout: 15000 });
      await page.waitForTimeout(300);
      const hit = await page.evaluate(() => {
        const o = document.getElementById("fxOracle").getBoundingClientRect();
        return [...document.querySelectorAll("#ftDock .ft-dock-a, #ftDock .ft-dock-b")].map((n) => { const r = n.getBoundingClientRect(); return { t: n.textContent, over: r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom }; }).filter((x) => x.over).map((x) => x.t);
      });
      ok(hit.length === 0, `${w}x${hh}: THE NEURON ORB covers no dock control, the link to every module included (${hit.join(", ")})`);
      await page.close();
    }
  }

  {
    const page = await newPage(1440, 820);
    await mount(page, READ, { hash: "ftGrid" });
    await page.waitForTimeout(400);
    const j = await page.evaluate(() => {
      const g = document.getElementById("ftGrid"), first = g.querySelector(".ui-mod-h"), idx = document.getElementById("fxIndex");
      const top = first.getBoundingClientRect().top, under = idx && !idx.hidden ? idx.getBoundingClientRect().bottom : 0, dive = document.getElementById("ftDive");
      return { focused: document.activeElement === g, outline: getComputedStyle(g).outlineStyle, top, under, dive: dive && !dive.hidden ? dive.getBoundingClientRect().top - under : null, sy: scrollY };
    });
    ok(j.focused && j.sy > 0, `A JUMP TO #ftGrid opens every module, scrolls to them and focuses the grid (${JSON.stringify(j)})`);
    ok(j.top >= j.under - 0.5 && (j.dive === null || j.dive >= -0.5), `and lands the first module's header and the Dive heading below the sticky section index, not under it (${JSON.stringify(j)})`);
    ok(j.outline === "none", "and the focused grid draws no ring around every module");
    await page.close();
  }

  const fiveCard = () => {
    const c = clone(card);
    c.engine = { expiries: [], ...clone(F.ENGINE) };
    const base = c.engine.structures[0];
    c.engine.structures = [1, 2, 3, 4, 5].map((i) => ({ ...clone(base), id: "S" + i }));
    c.engine.ideas = ["S1", "S2", "S3"];
    return c;
  };
  const twoCard = () => { const c = clone(card); c.engine = { expiries: [], ...clone(F.ENGINE) }; return c; };
  const chipOf = (page) => page.evaluate(() => { const b = document.querySelector("#ftStrip .ft-eng"); return b ? { word: b.textContent, title: b.getAttribute("title"), tag: b.tagName } : null; });
  const chipCases = async (page, o = {}) => {
    const out = {};
    await mount(page, READ, { ...o, card: fiveCard() });
    const five = await chipOf(page);
    out.fiveWord = !!five && five.word === "Engine: 3 of 5 priced";
    out.fiveTitle = !!five && five.title === "Open ideas";
    await page.click("#ftStrip .ft-eng");
    await page.waitForSelector(".ft-sheet-tab");
    out.sheetCards = (await page.evaluate(() => document.querySelectorAll("#m-ideas article.ft-idea[data-structure]").length)) === 3;
    const note = await page.evaluate(() => { const n = document.querySelector("#m-ideas .ft-note"); return n ? { text: n.textContent, hidden: !!n.closest(".visually-hidden"), before: !!n.compareDocumentPosition(document.querySelector("#m-ideas .ft-ideas")) && !!(n.compareDocumentPosition(document.querySelector("#m-ideas .ft-ideas")) & Node.DOCUMENT_POSITION_FOLLOWING) } : null; });
    out.sheetNote = !!note && note.text === "Showing the 3 ranked first of 5 priced structures." && !note.hidden && note.before;
    await mount(page, READ, { ...o, card: twoCard() });
    const two = await chipOf(page);
    out.twoWord = !!two && two.word === "Engine: 2 priced";
    out.noNote = (await page.evaluate(() => document.querySelectorAll("#ftVerdict .ft-note").length)) === 0;
    await mount(page, READ, { ...o, card: fiveCard(), neuron: { tier: "expired" } });
    const gone = await chipOf(page);
    out.expiredWord = !!gone && gone.word === "Engine: 5 priced";
    out.expiredPlain = !!gone && gone.tag === "SPAN" && gone.title === null;
    out.expiredNoNote = (await page.evaluate(() => document.querySelectorAll("#ftVerdict .ft-note").length)) === 0;
    return out;
  };
  {
    const page = await newPage(1440, 820);
    const r = await chipCases(page);
    ok(r.fiveWord, "the engine chip counts what its sheet opens: 5 priced, 3 ideas read 'Engine: 3 of 5 priced'");
    ok(r.fiveTitle, "and the chip's title names the action");
    ok(r.sheetCards, "and the Ideas sheet it opens holds three idea cards");
    ok(r.twoWord, "a card whose every priced structure is an idea reads 'Engine: 2 priced' with no 'of'");
    ok(r.expiredWord, "an expired name draws no idea, so its chip counts none: 'Engine: 5 priced'");
    ok(r.expiredPlain, "and its chip is plain text, with no title and no dialog it cannot open");
    ok(r.sheetNote, "the Ideas sheet opens on one line saying 3 are ranked first of 5 priced structures, above the cards and visible to a screen reader and a phone alike");
    ok(r.noNote, "a card whose every priced structure is an idea carries no such line");
    ok(r.expiredNoNote, "and an expired name, which draws no idea, carries none either");
    await mount(page, READ);
    const stands = await page.evaluate(() => document.querySelector("#ftStrip .ft-eng").textContent);
    ok(stands === "Engine: not priced", `a card with no engine block keeps its word (${stands})`);
    await page.close();
  }
  for (const [name, js, expect] of [
    ["the chip counts every priced structure", (s) => s.replace('(k && k < eng.structures.length ? k + " of " : "")', '""'), "fiveWord"],
    ["the chip has no title", (s) => s.replace('"aria-haspopup": "dialog", title: "Open ideas" }', '"aria-haspopup": "dialog" }'), "fiveTitle"],
    ["the chip counts the ideas of an expired name", (s) => s.replace('neuron && neuron.tier === "expired" ? [] : ideaEntries(card, neuron)', "ideaEntries(card, neuron)"), "expiredWord"],
    ["the chip is a button with no ideas to open", (s) => s.replace('if (!word || !verdictEl.querySelector(".ft-ideas"))', "if (!word)"), "expiredPlain"],
    ["the chip says of for equal counts", (s) => s.replace("k && k < eng.structures.length", "k"), "twoWord"],
    ["the note is drawn whatever the counts", (s) => s.replace("if (eng && entries.length && entries.length < eng.structures.length) verdictEl.append(", "if (eng && entries.length) verdictEl.append("), "noNote"],
    ["the note is never drawn", (s) => s.replace("if (eng && entries.length && entries.length < eng.structures.length) verdictEl.append(", "if (false) verdictEl.append("), "sheetNote"],
  ]) {
    const page = await newPage(1440, 820);
    const src = js(SRC_JS);
    ok(src !== SRC_JS, `planted build "${name}" changed the source`);
    const r = await chipCases(page, { js });
    ok(!r[expect], `planted build "${name}" fails the chip check ${expect} (${JSON.stringify(r)})`);
    await page.close();
  }

  const skipCases = async (page, o = {}, nodock = false) => {
    await mount(page, READ, nodock ? { ...o, card: { ticker: T, status: "ok", lite: true, depth: "quote", sessionDate: card.sessionDate, generatedAt: card.generatedAt, nm: "Lite name", type: "ETF", sector: null, u: { px: 10, prev: 10, chg: 0, iv30: 0.2 }, why: "not-covered" } } : o);
    const out = {};
    out.count = await page.evaluate(() => document.querySelectorAll(".flows-skip").length);
    const second = await page.evaluate(() => { const a = document.getElementById("ftSkipDock"); return a ? { text: a.textContent, hidden: a.hidden, after: !!a.previousElementSibling && a.previousElementSibling.classList.contains("flows-skip") && a.previousElementSibling.textContent === "Skip to content" } : null; });
    out.second = second;
    if (nodock) { out.hiddenNoDock = (await page.evaluate(() => document.querySelectorAll(".flows-skip").length)) === 1 && (await page.evaluate(() => { const a = document.getElementById("ftSkipDock"); return !a || (a.hidden && getComputedStyle(a).display === "none"); })); return out; }
    await page.keyboard.press("Tab");
    out.firstStop = await page.evaluate(() => document.activeElement.textContent);
    await page.keyboard.press("Tab");
    out.secondStop = await page.evaluate(() => document.activeElement.id);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }, null, { timeout: 4000 }).catch(() => {});
    out.landed = await page.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(); return { mod: a.dataset.mod, inDock: !!a.closest("#ftDock"), shown: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, box: [r.left, r.top, r.right, r.bottom].map(Math.round), vp: [innerWidth, innerHeight, scrollY] }; });
    return out;
  };
  const skipOk = (r) => r.count === 2 && !!r.second && r.second.text === "Skip to modules" && !r.second.hidden && r.second.after && r.firstStop === "Skip to content" && r.secondStop === "ftSkipDock" && r.landed.mod === "m-ideas" && r.landed.inDock && r.landed.shown;
  for (const [w, h, touch] of [[1440, 820, false], [390, 844, true]]) {
    const page = await newPage(w, h, touch);
    const r = await skipCases(page);
    ok(skipOk(r), `${w}x${h}: a second skip link, Skip to modules, follows Skip to content; Tab reaches it second and Enter lands on the first module button in view (${JSON.stringify(r)})`);
    const none = await skipCases(page, {}, true);
    ok(none.hiddenNoDock, `${w}x${h}: on a page with no dock the skip link is absent or hidden and out of the tab order (${JSON.stringify(none.second)})`);
    await page.close();
  }
  for (const [name, js] of [
    ["the link is never inserted", (s) => s.replace("first.after(skip);", "void 0;")],
    ["the link comes before the first skip link", (s) => s.replace("first.after(skip);", "first.before(skip);")],
    ["the link focuses nothing", (s) => s.replace('const b = dockEl.querySelector(".ft-dock-b"); if (b) b.focus();', "")],
  ]) {
    const page = await newPage(1440, 820);
    ok(js(SRC_JS) !== SRC_JS, `planted build "${name}" changed the source`);
    let good = false;
    try {
      const r = await skipCases(page, { js });
      const n = await skipCases(page, { js }, true);
      good = skipOk(r) && n.hiddenNoDock;
    } catch { good = false; }
    ok(!good, `planted build "${name}" fails the skip-link checks`);
    await page.close();
  }

  const forcedTab = async (page, o = {}) => {
    await mount(page, READ, o);
    await page.click('#ftDock .ft-dock-b[data-mod="m-tape"]');
    await page.waitForSelector(".ft-sheet-tab");
    await page.emulateMedia({ forcedColors: "active" });
    const read = () => page.evaluate(() => {
      const probe = document.createElement("i");
      probe.style.cssText = "background-color: Highlight; color: HighlightText; position: fixed; top: 0; left: 0; width: 1px; height: 1px;";
      document.body.append(probe);
      const hl = getComputedStyle(probe).backgroundColor, ht = getComputedStyle(probe).color;
      probe.remove();
      const tabs = [...document.querySelectorAll(".ft-sheet-tab")].map((t) => ({ sel: t.getAttribute("aria-selected") === "true", mod: t.dataset.mod, bg: getComputedStyle(t).backgroundColor, color: getComputedStyle(t).color }));
      return { hl, ht, tabs };
    });
    const a = await read();
    await page.evaluate(() => document.querySelector('.ft-sheet-tab[aria-selected="true"]').focus());
    await page.keyboard.press("ArrowRight");
    const b = await read();
    await page.emulateMedia({ forcedColors: "none" });
    const marked = (x) => x.tabs.filter((t) => t.bg === x.hl);
    return { first: marked(a).map((t) => t.mod).join() === a.tabs.find((t) => t.sel).mod && a.tabs.find((t) => t.sel).color === a.ht, moved: marked(b).length === 1 && marked(b)[0].mod === b.tabs.find((t) => t.sel).mod && b.tabs.find((t) => t.sel).mod !== a.tabs.find((t) => t.sel).mod };
  };
  {
    const page = await newPage(1440, 820);
    const r = await forcedTab(page);
    ok(r.first && r.moved, `in forced colours the selected module tab is the one Highlight-filled tab with HighlightText, and the mark moves with the arrow keys (${JSON.stringify(r)})`);
    await page.close();
    const bad = await newPage(1440, 820);
    const css = (s) => s.replace('@media (forced-colors: active) { .ft-sheet-tab[aria-selected="true"] { background: Highlight; color: HighlightText; } }\n', "");
    ok(css(SRC_CSS) !== SRC_CSS, "planted build \"the tab's forced-colours mark is missing\" changed the stylesheet");
    const rb = await forcedTab(bad, { css });
    ok(!(rb.first && rb.moved), "and it fails the forced-colours tab check");
    await bad.close();
  }

  const MUTANTS = [
    ["claim ids off by one", { js: (s) => s.replace("({ ...c, id: String(i + 1) })", "({ ...c, id: String(i + 2) })") }, ["claimIds", "hoverEmits", "footSwaps"]],
    ["footnote does not swap", { js: (s) => s.replace('b.classList.toggle("is-on", b.dataset.claim === hit);\n    paintFoot();', 'b.classList.toggle("is-on", b.dataset.claim === hit);') }, ["footSwaps"]],
    ["sheet does not restore the module", { js: (s) => s.replace("if (back && slot) slot.replaceWith(back);\n    else if (slot) slot.remove();", "if (slot) slot.remove();") }, ["moduleRestored", "noShift", "scrimCloses"]],
    ["an invented agree and against count", { js: (s) => s.replace('h("span", { class: "ft-eng" }, engineWord(card, n)));', 'h("span", { class: "ft-eng" }, engineWord(card, n)), h("span", { class: "ft-x" }, "5 agree \\u00b7 2 against"));') }, ["noAgreeWording", "stripParts"]],
    ["a coverage bar is present", { js: (s) => s.replace('h("span", { class: "ft-eng" }, engineWord(card, n)));', 'h("span", { class: "ft-eng" }, engineWord(card, n)), h("div", { class: "ft-cov-bar" }, h("i")));') }, ["noBar", "stripParts"]],
    ["focus is not returned", { js: (s) => s.replace("if (o) o.focus({ preventScroll: true });", "") }, ["focusReturned"]],
    ["hover does not dispatch", { js: (s) => s.replace('b.addEventListener("mouseenter", () => emitFocus(c.id, "claim"));', "") }, ["hoverEmits", "footSwaps"]],
    ["the all-sources list has no times", { js: (s) => s.replace('c.asOf ? F.time(c.asOf) : "no source time"', '"no source time"') }, ["allCitesPop"]],
    ["the page behind stays live", { js: (s) => s.replace("for (const n of behind) n.inert = true;", "") }, ["behindInert"]],
    ["Escape does not close the sheet", { js: (s) => s.replace("e.preventDefault(); e.stopPropagation(); closeSheet(false); return;", "return;") }, ["escCloses"]],
    ["the model name is printed in the rail", { js: (s) => s.replace('"as of " + F.time(read.asOf) }) : null));', '"as of " + F.time(read.asOf) + " " + read.modelName + " " + read.neurons + " neurons" }) : null));') }, ["noModelInRail"]],
    ["the layout outgrows the viewport", { css: (s) => s.replace("--ft-main-h: clamp(340px, calc(100dvh - 224px - var(--ft-cards-h)), 720px);", "--ft-main-h: 900px;") }, ["geoFits"]],
    ["the placeholder is not kept", { js: (s) => s.replace('style: { height: m.getBoundingClientRect().height + "px" }', "style: { height: '0px' }") }, ["placeholder", "noShift"]],
    ["the range switch named Range again", { js: (s) => s.replace('host.title = "Chart range";\n    host.append(UI.segmented("Chart range"', 'host.append(UI.segmented("Range"') }, ["rangeNamed"]],
    ["the dock opens no tab list", { js: (s) => s.replace('if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;\n        e.preventDefault();\n        const n = tabs', 'if (true) return;\n        const n = tabs') }, ["arrowRight"]],
  ];
  for (const [name, o, expect] of MUTANTS) {
    const page = await newPage(1440, 820);
    let failed = [];
    try {
      const src = o.js ? o.js(SRC_JS) : SRC_JS, css = o.css ? o.css(SRC_CSS) : SRC_CSS;
      ok(src !== SRC_JS || css !== SRC_CSS, `planted build "${name}" changed the source`);
      await mount(page, READ, o);
      const r = await scenario(page);
      failed = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k);
    } catch (e) { failed = ["threw: " + String(e.message).split("\n")[0]]; }
    ok(failed.length > 0 && expect.some((k) => failed.includes(k) || failed[0].startsWith("threw")), `planted build "${name}" fails the suite (${failed.join(", ")})`);
    await page.close();
  }

  const mine = errors.filter((e) => !/flows-ticker: (buildGamma|buildFlow) failed/.test(e));
  ok(mine.length === 0, "no page error or console error across the run: " + mine.slice(0, 2).join(" | "));
} finally {
  await browser.close();
}
console.log(`flows-glance-frame-render: ${checks} checks passed`);
