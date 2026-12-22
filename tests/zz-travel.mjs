import assert from "node:assert/strict";
import { chromium } from "playwright";
import { ORIGIN, SIZES, SKY, carriesPages, openShell, quiet, NO_SKY } from "./lib/shell-world.mjs";
import { barFaults, barRead, dialogFaults, dialogRead, popFaults, popRead } from "./lib/shell-audit.mjs";
import { low, measureText } from "./lib/glass-world.mjs";
import { launch, walking } from "./lib/browser.mjs";

const [part, parts] = (/^--part=(\d+)\/(\d+)$/.exec(process.argv[2] || "") || [0, 0, 0]).slice(1).map(Number);
const here = (n) => !parts || part === n;
const ONLY = /travel/; const ONLY_WAS = process.env.SHELL_ONLY ? new RegExp(process.env.SHELL_ONLY) : null;
const wanted = (name) => !ONLY || ONLY.test(name);
const PLANT = process.env.SHELL_PLANT ? new RegExp(process.env.SHELL_PLANT) : null;
const plants = (list) => list.filter(([title]) => !PLANT || PLANT.test(title));
const LUX = "/assets/css/flows-lux.css", KIT = "/assets/js/flows-lux.js", UI = "/assets/js/flows-ui.js", MEMBERS = "/assets/css/flows-member.css", GLASS = "/assets/js/flows-glass.js", LIGHT = "/assets/js/flows-sky.js";
let checks = 0;

const shut = (page) => page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); for (const p of document.querySelectorAll(":popover-open")) p.hidePopover(); });
const until = async (page, test, arg, ms = 6000) => { for (let i = 0; i * 60 < ms; i++) { if (await page.evaluate(test, arg)) return true; await page.waitForTimeout(60); } return false; };
const calm = async (page, read, faults) => { let last = []; for (let i = 0; i < 16; i++) { last = faults(await page.evaluate(read)); if (!last.length) return last; await page.waitForTimeout(150); } return last; };
const back = (page, sel) => until(page, (q) => document.activeElement && document.activeElement.matches(q), sel, 2500);
const focusIn = (page, sel) => until(page, (q) => { const a = document.activeElement; return Boolean(a && a !== document.body && a.closest(q)); }, sel, 2500);
const faint = async (page, within) => [...new Set(low(await measureText(page, { scrollSteps: 0, within })))].slice(0, 3).map((f) => "words under 4.5:1: " + f);
const press = async (page, sel, touch) => {
  const at = page.locator(sel).filter({ visible: true }).first(), box = await at.boundingBox({ timeout: 4000 });
  if (touch) await at.tap({ timeout: 4000 }); else await at.click({ timeout: 4000 });
  return { l: box.x, t: box.y, r: box.x + box.width, b: box.y + box.height };
};

const OVER = [
  { id: "the session's pill", on: "dwtm", at: "#fxFresh", pop: true, holds: /Newest read|Closed|Open|session/i },
  { id: "the light, from the session's pill", on: "dtm", at: "#fxFresh", pop: true, holds: /Net tide/ },
  { id: "the sky's three rules", on: "w", at: "#fxSkyB", pop: true, holds: /Net tide/ },
  { id: "My list", on: "dwtm", at: '.fx-bar .fx-mem[data-member-open="list"]' },
  { id: "Since your last visit", on: "dwt", at: '.fx-bar .fx-mem[data-member-open="since"]' },
  { id: "the search", on: "dwt", at: "#fxSearch", find: true },
  { id: "the Neuron", on: "dwtm", at: ".orc-orb", sheet: ".orc-sheet" },
  { id: "the rail", on: "dwtm", at: "#fxSideBtn", rail: true },
  { id: "a pane's info button", on: "dwt", path: "/flows/", at: 'main button.lx-meta[aria-controls="fxPop"]:not([data-bare])', pop: true },
];

async function overlays(browser, size, { patch = null, only = null } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
  const touch = size === "m" || size === "t";
  let h = null, seen = "";
  const leave = async () => { if (!h) return; need(h.errors.length === 0, `at ${size}: ${seen} threw ${h.errors[0]}`); await h.ctx.close(); h = null; };
  try {
    for (const o of OVER) {
      if (!o.on.includes(size) || (only && !only.includes(o.id))) continue;
      const path = o.path || "/flows/long/";
      if (seen !== path) { await leave(); h = await openShell(browser, path, { size, patch }); seen = path; }
      const { page } = h;
      const say = (m) => `${o.id} at ${size}: ${m}`;
      let from = null;
      try { from = await press(page, o.at, touch); } catch (e) { need(false, say("it cannot be pressed: " + String(e.message).split("\n")[0])); continue; }
      if (o.rail) {
        need(await until(page, () => document.body.classList.contains("has-side-open") && document.querySelector(".fx-side").getBoundingClientRect().left > -1), say("it does not open"));
        const r = await page.evaluate(() => { const q = document.querySelector(".fx-side").getBoundingClientRect(), m = document.getElementById("flowsMain"); return { l: q.left, r: q.right, t: q.top, b: q.bottom, vw: innerWidth, vh: innerHeight, inert: Boolean(m.closest("[inert]") || m.inert), here: document.querySelectorAll('.flows-rail a[aria-current="page"]').length }; });
        need(size === "m" ? Math.abs(r.l) < 1 && Math.abs(r.r - r.vw) < 1 && Math.abs(r.b - r.vh) < 1 : r.l >= -1 && r.l <= 9 && r.t <= 9 && r.b >= r.vh - 9, say(`it does not stand on its edge (${JSON.stringify(r)})`));
        need(r.inert, say("the page behind still answers"));
        need(r.here === 1, say(`${r.here} entries say they are this page`));
        need(await focusIn(page, ".fx-side"), say("the keyboard is left outside"));
        for (const f of await faint(page, ".fx-side")) need(false, say(f));
        await page.keyboard.press("Escape");
        need(await until(page, () => !document.body.classList.contains("has-side-open")), say("Escape leaves it open"));
        need(await back(page, o.at), say("the keyboard does not come back to its button"));
        await page.waitForTimeout(700);
        need(await page.evaluate(() => !document.body.classList.contains("has-side-open")), say("closed by Escape, it opens again under a pointer that has not moved"));
        continue;
      }
      if (o.pop) {
        if (!(await until(page, () => Boolean(document.querySelector(":popover-open"))))) { need(false, say("it does not open")); continue; }
        for (const f of await calm(page, popRead, (r) => popFaults(r, from))) need(false, say(f));
        need(true, "");
        for (const f of await faint(page, ":popover-open")) need(false, say(f));
        if (o.holds) need(o.holds.test(await page.evaluate(() => document.querySelector(":popover-open").innerText)), say("it does not say what it is for"));
        await page.keyboard.press("Escape");
        need(await until(page, () => !document.querySelector(":popover-open")), say("Escape leaves it open"));
        need(await back(page, o.at), say("the keyboard does not come back to its button"));
        await shut(page);
        continue;
      }
      const box = o.sheet || "dialog[open]";
      if (!(await until(page, (q) => { const e = document.querySelector(q); return Boolean(e && e.getBoundingClientRect().height > 60); }, box))) { need(false, say("it does not open")); continue; }
      need(await until(page, (q) => { const a = document.activeElement; return Boolean(a && a !== document.body && a.closest(q)); }, box, 2500), say("the keyboard is left outside"));
      if (o.find) {
        await page.keyboard.type("nv");
        need(await until(page, () => /NVDA/.test(document.querySelector("dialog[open]").innerText)), say("a name is not found by its first letters"));
        const q = await page.evaluate(() => { const r = document.querySelector("dialog[open]").getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight }; });
        need(q.l >= 0 && q.t >= 0 && q.r <= q.w && q.b <= q.h, say("it leaves the screen"));
      } else {
        for (const f of await calm(page, o.sheet ? neuronRead : dialogRead, dialogFaults)) need(false, say(f));
        need(true, "");
      }
      for (const f of await faint(page, box)) need(false, say(f));
      for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
      need(await page.evaluate((q) => { const a = document.activeElement; return a === document.body || Boolean(a.closest(q)); }, box), say("Tab walks out of it"));
      await page.keyboard.press("Escape");
      need(await until(page, (q) => { const e = document.querySelector(q); return !e || !e.checkVisibility({ visibilityProperty: true }) || e.getBoundingClientRect().height < 2; }, box), say("Escape leaves it open"));
      need(await back(page, o.at), say("the keyboard does not come back to its button"));
      await shut(page);
    }
    await leave();
  } finally { if (h) await h.ctx.close(); }
  return fails;
}

const neuronRead = () => {
  const d = document.querySelector(".orc-sheet"), vw = document.documentElement.clientWidth, vh = innerHeight, q = d.getBoundingClientRect(), n = (v) => Math.round(v * 10) / 10;
  const box = (b) => ({ l: n(b.left), t: n(b.top), r: n(b.right), b: n(b.bottom), w: n(b.width), h: n(b.height) }), shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const title = d.querySelector("h2, h3"), range = document.createRange();
  range.selectNodeContents(title);
  const line = [...range.getClientRects()].find((r) => r.width > 1);
  const closes = [...d.querySelectorAll("button")].filter((b) => shown(b) && /^close\b/i.test((b.getAttribute("aria-label") || b.textContent).trim())).map((b) => {
    const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, mine = (x, y) => { const e = document.elementFromPoint(Math.min(vw - 1, x), Math.max(0, y)); return Boolean(e && b.contains(e)); };
    const far = (dx, dy) => { let k = 0; while (k < 30 && mine(cx + dx * (k + 1), cy + dy * (k + 1))) k++; return k; };
    return { said: b.getAttribute("aria-label"), box: box(r), reach: Math.min(far(-1, 0) + far(1, 0) + 1, far(0, -1) + far(0, 1) + 1), seen: mine(cx, cy), drawn: Boolean(b.querySelector("svg")) };
  });
  return { id: "orc", vw, vh, box: box(q), head: { said: title.textContent, size: parseFloat(getComputedStyle(title).fontSize), box: line ? box(line) : null, seen: true }, closes, rolls: [], cut: 0, words: 1, low: vh, coarse: matchMedia("(pointer: coarse)").matches };
};

const DIALOGS = [
  ["/flows/", "^what changed"], ["/flows/", "^leaders", "dtw"], ["/flows/", "^headlines", "dt"], ["/flows/", "^open the flow network", "dt"],
  ["/flows/watch/", "^edit my list"], ["/flows/market/", "^\\+\\d+ smaller", "dt", undefined, true],
  ["/flows/moves/", "^how to read"], ["/flows/moves/", "^all \\d+"], ["/flows/moves/", "^[A-Z]+\\d* (?:up|down) ", "m"],
  ["/flows/political/", "^every stock", "dtmw", undefined, true], ["/flows/political/", "^all of its filings", "dtmw", undefined, true],
  ["/flows/events/", "^priced moves as a table", "dtmw", undefined, true], ["/flows/events/", "^the whole agenda", "dtmw", undefined, true],
  ["/flows/macro/", "^treasury curve as a table", "dtmw", undefined, true], ["/flows/macro/", "^all releases", "dtmw", undefined, true],
  ["/flows/desk/?t=SYX101", "^filters$", "m", undefined, true], ["/flows/ticker/?t=NVDA", "^indicators"], ["/flows/ticker/?t=NVDA", "^data$"],
  ["/flows/waterfall/", "^how a print"], ["/flows/waterfall/", "^notifications", "dtmw", undefined, true],
  ["/flows/ledger/", "^how to read"], ["/flows/ledger/", "^show all \\d+", "t", undefined, true],
  ["/flows/status/", "^details, engines", "dtm", "anilkaya"], ["/flows/status/", "^details, rail", "dtm", "anilkaya"], ["/flows/status/", "^details, switches", "dtm", "anilkaya"], ["/flows/status/", "^details, nightly run", "dtm", "anilkaya"],
  ["/flows/positioning/", "more: who moved", "dtmw", undefined, true],
  ["/flows/flowlab/", "^how to read"], ["/flows/flowlab/", "^all \\d+"], ["/flows/flowlab/", "^prints$", "dtm"], ["/flows/flowlab/", "^[A-Z]+\\d* .* its open interest", "m"],
  ["/flows/strategy/?t=NVDA", "^how to read"],
];
const LEAST = 16;

const opener = (page, re) => page.evaluate((q) => {
  const t = new RegExp(q, "i"), e = [...document.querySelectorAll("main button")].find((b) => t.test((b.getAttribute("aria-label") || b.textContent || "").trim()) && !b.closest("[inert], dialog, [popover]") && b.checkVisibility({ visibilityProperty: true }) && b.getBoundingClientRect().width > 4);
  if (!e) return false;
  e.setAttribute("data-shell-press", "");
  return true;
}, re);

async function dialogs(browser, size, { patch = null, list = DIALOGS } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
  const away = [];
  let seen = "", h = null, opened = 0;
  const touch = size === "m" || size === "t";
  for (const [path, re, sizes = "dtmw", user = "member.alpha", maybe = false] of list) {
    if (!sizes.includes(size)) continue;
    const say = (m) => `${path} "${re}" at ${size}: ${m}`;
    if (seen !== path) { if (h) await h.ctx.close(); h = await openShell(browser, path, { size, patch, user }); seen = path; }
    const { page } = h;
    let there = false;
    for (let i = 0; i < 30 && !there; i++) { there = await opener(page, re); if (!there) await page.waitForTimeout(200); }
    if (!there) for (let i = 0, last = await page.locator("#hmPager:visible > button").count(); i < last && !there; i++) { await page.locator("#hmPager > button").nth(i).tap(); await page.waitForTimeout(500); there = await opener(page, re); }
    if (!there) { if (maybe) away.push(path + " " + re); else need(false, say("the button that opens it is not on the page")); continue; }
    try { const at = page.locator("[data-shell-press]"); if (touch) await at.tap({ timeout: 4000 }); else await at.click({ timeout: 4000 }); } catch (e) { need(false, say("its button cannot be pressed: " + String(e.message).split("\n")[0])); }
    await page.evaluate(() => document.querySelector("[data-shell-press]").removeAttribute("data-shell-press"));
    if (!(await until(page, () => Boolean(document.querySelector("dialog[open]"))))) { need(false, say("no dialog opens")); continue; }
    opened++;
    for (const f of await calm(page, dialogRead, dialogFaults)) need(false, say(f));
    for (const f of await faint(page, "dialog[open]")) need(false, say(f));
    need(true, "");
    const ring = await page.evaluate(() => { const a = document.activeElement, s = a && getComputedStyle(a); return s && s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 ? a.tagName + "." + a.className : ""; });
    if (touch) need(ring === "", say("a touch draws a focus ring on " + ring));
    await page.keyboard.press("Escape");
    need(await until(page, () => !document.querySelector("dialog[open]")), say("Escape leaves it open"));
    await shut(page);
  }
  if (h) await h.ctx.close();
  return { fails, opened, away };
}

const BARS = ["/flows/", "/flows/long/", "/flows/watch/", "/flows/market/", "/flows/moves/", "/flows/rotation/", "/flows/atlas/", "/flows/political/", "/flows/positioning/", "/flows/events/", "/flows/macro/", "/flows/flowlab/", "/flows/waterfall/", "/flows/ledger/", "/flows/desk/", "/flows/strategy/?t=NVDA", "/flows/ticker/?t=NVDA", "/flows/status/"];

async function bars(browser, { patch = null, list = BARS, sizes = ["d", "n", "w", "t", "m", "k"] } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
  for (const path of list) {
    for (const group of [sizes.filter((z) => "dnw".includes(z)), sizes.filter((z) => z === "t"), sizes.filter((z) => "mk".includes(z))]) {
      if (!group.length) continue;
      const { page, ctx } = await openShell(browser, path, { size: group[0], patch, user: "anilkaya" });
      for (const size of group) {
        await page.setViewportSize({ width: SIZES[size][0], height: SIZES[size][1] });
        await page.waitForTimeout(450);
        for (const f of barFaults(await page.evaluate(barRead), true)) need(false, `${path} at ${SIZES[size].join("x")}: ${f}`);
        need(true, "");
      }
      await ctx.close();
    }
  }
  return fails;
}

const WATCH = `(() => {
  const names = () => [...document.querySelectorAll("*")].map((e) => [getComputedStyle(e).viewTransitionName, e]).filter(([n]) => n && n !== "none").map(([n, e]) => n + ":" + (e.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 60));
  const keep = (k, v) => { const all = JSON.parse(localStorage.getItem("vt") || "[]"); all.push([k, v]); localStorage.setItem("vt", JSON.stringify(all)); };
  addEventListener("pagereveal", (e) => { if (e.viewTransition) { e.viewTransition.ready.then(() => keep("ran", true), (x) => keep("ran", String(x))); e.viewTransition.finished.then(() => keep("ended", true), (x) => keep("ended", String(x))); } keep("reveal", { moves: Boolean(e.viewTransition), names: names(), built: Boolean(document.getElementById("flowsMain") && document.querySelector("#flowsMain h1")) }); });
  addEventListener("load", () => addEventListener("pageswap", (e) => keep("swap", { moves: Boolean(e.viewTransition), names: names() })));
})()`;

const LEAVES = { d: "/flows/long/", m: "/flows/#page=names" };

async function travel(browser, size, { patch = null, motion = true, tries = size === "m" ? 12 : 3 } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(`from a row to its page at ${size}: ${msg}`); };
  const { page, ctx, errors } = await openShell(browser, LEAVES[size], { size, patch, motion, wait: false, mobile: false });
  try {
    await page.addInitScript(WATCH);
    await page.reload({ waitUntil: "load" });
    await quiet(page);
    await page.evaluate(() => localStorage.setItem("vt", "[]"));
    const row = page.locator('main a[href*="/flows/ticker/?t="]').filter({ visible: true }).nth(2);
    const name = new URL(await row.getAttribute("href"), ORIGIN).searchParams.get("t");
    if (size === "m") await row.tap(); else await row.click();
    if (!(await page.waitForURL((u) => u.pathname === "/flows/ticker/", { timeout: 15000 }).then(() => true, () => false))) { need(false, `a pressed row of ${LEAVES[size]} does not open its page`); return fails; }
    await until(page, (moves) => { const log = JSON.parse(localStorage.getItem("vt") || "[]"), told = (k) => log.some(([x]) => x === k); return told("swap") && told("reveal") && (!moves || told("ended")); }, motion, 4000);
    const log = await page.evaluate(() => JSON.parse(localStorage.getItem("vt") || "[]")), told = (k) => (log.find(([x]) => x === k) || [])[1], swap = told("swap"), reveal = told("reveal");
    if (!swap || !reveal) { need(false, "the browser never told of the change of page"); return fails; }
    if (motion && !(swap.moves && reveal.moves) && tries > 1) return await travel(browser, size, { patch, motion, tries: tries - 1 });
    if (!motion) { need(!swap.moves && !reveal.moves, "it moves although less motion was asked for"); return fails; }
    need(swap.moves && reveal.moves, "the change of page is not carried");
    need(told("ran") === true && told("ended") === true, `the change of page is given up before it has run (${told("ran")}, ${told("ended")})`);
    need(errors.length === 0, "a page threw " + errors[0]);
    const of = (l, n) => l.filter((x) => x.startsWith(n + ":"));
    need(of(swap.names, "lx-name").length === 1 && of(swap.names, "lx-name")[0].includes(name), `the row of ${name} is not the one that travels (${of(swap.names, "lx-name")})`);
    need(of(reveal.names, "lx-name").length === 1, "the new page has no title for it to become");
    need(reveal.built, "the new page is shown before its title stands");
    need(of(swap.names, "lx-bar").length === 1 && of(reveal.names, "lx-bar").length === 1, "the bar does not hold still");
    if (size === "m") need(of(swap.names, "lx-tabs").length === 1 && of(reveal.names, "lx-tabs").length === 1, "the tab bar does not hold still");
  } finally { await ctx.close(); }
  return fails;
}

const refuse = (test, status = 503) => async (r, u, route) => { if (!test(r)) return undefined; await route.fulfill({ status, contentType: "application/json", body: '{"error":{"code":"store_unavailable","message":"x"}}' }); return true; };

async function states(browser, { patch = null } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
  {
    const { page, ctx } = await openShell(browser, "/flows/long/", { patch });
    const loose = await page.evaluate(async () => {
      const seen = [];
      addEventListener("unhandledrejection", (e) => { if (!e.defaultPrevented) seen.push(String(e.reason)); e.preventDefault(); });
      for (const kind of ["pageswap", "pagereveal"]) { const e = new Event(kind); const no = () => Promise.reject(new DOMException("The change of view was given up", "InvalidStateError")); e.viewTransition = { updateCallbackDone: no(), ready: no(), finished: no() }; dispatchEvent(e); }
      await new Promise((done) => setTimeout(done, 250));
      const told = seen.splice(0);
      for (const [said, name] of [["Transition was skipped", "AbortError"], ["Transition was aborted because of invalid state. Page already revealed", "InvalidStateError"]]) Promise.reject(new DOMException(said, name));
      await new Promise((done) => setTimeout(done, 100));
      const alone = seen.splice(0);
      Promise.reject(new DOMException("The read was given up", "AbortError"));
      await new Promise((done) => setTimeout(done, 100));
      return { told, alone, other: seen };
    });
    need(loose.told.length === 0, `a change of page the browser gives up reaches the console as an error: ${loose.told.join(", ")}`);
    need(loose.alone.length === 0, `a change of page given up before its page is shown, which no event hands to the page, reaches the console: ${loose.alone.join(", ")}`);
    need(loose.other.length === 1, "a rejection that is not a change of page is swallowed with it");
    await ctx.close();
  }
  {
    const { page, ctx } = await openShell(browser, "/flows/", { patch });
    const line = await page.evaluate(() => { const e = document.getElementById("fxSkyL"); return e && !e.hidden && e.checkVisibility() ? document.getElementById("fxSkyW").textContent.trim() : null; });
    need(line === SKY.said, `Home's line says "${line}", not "${SKY.said}"`);
    await page.locator("#fxSkyW").click();
    need(await until(page, () => /Net tide/.test((document.querySelector(":popover-open") || { innerText: "" }).innerText)), "Home's line does not open the three rules");
    await ctx.close();
  }
  for (const [how, api] of [["refused", refuse((r) => r === "sky")], ["withheld", async (r) => (r === "sky" ? NO_SKY : undefined)]]) {
    const { page, ctx, errors } = await openShell(browser, "/flows/", { patch, sky: false, api });
    const r = await page.evaluate(() => ({ line: (() => { const e = document.getElementById("fxSkyL"); return Boolean(e && !e.hidden && e.checkVisibility()); })(), lit: getComputedStyle(document.body).getPropertyValue("--sky-x") }));
    need(!r.line, `with the reading ${how} Home still says a line about the market`);
    await page.locator("#fxFresh").click();
    need(await until(page, () => Boolean(document.querySelector(":popover-open"))), `with the reading ${how} the session's pill does not open`);
    need(errors.length === 0, `with the reading ${how} the page threw ${errors[0]}`);
    await ctx.close();
  }
  for (const [kind, title] of [["list", "My list"], ["since", "Since your last visit"]]) {
    const { page, ctx } = await openShell(browser, "/flows/long/", { patch, me: kind === "list" ? { } : { sinceFails: true } , api: null });
    if (kind === "list") await page.route("**/api/me/state", (route) => route.fulfill({ status: 500, contentType: "application/json", body: '{"error":{"code":"internal"}}' }));
    else await page.route("**/api/me/since*", (route) => route.fulfill({ status: 500, contentType: "application/json", body: '{"error":{"code":"internal"}}' }));
    await page.locator(`.fx-bar .fx-mem[data-member-open="${kind}"]`).click();
    need(await until(page, () => Boolean(document.querySelector("dialog[open]"))), `${title}: a failed read opens nothing`);
    await page.waitForTimeout(900);
    const said = await page.evaluate(() => { const d = document.querySelector("dialog[open]"); return d ? d.innerText : ""; });
    need(/try again|retry/i.test(said), `${title}: a failed read offers no second try ("${said.replace(/\s+/g, " ").slice(0, 120)}")`);
    for (const f of await calm(page, dialogRead, dialogFaults)) need(false, `${title} after a failed read: ${f}`);
    await ctx.close();
  }
  for (const [how, late, want] of [["comes late", true, true], ["never comes", false, false]]) {
    const { page, ctx } = await openShell(browser, "/flows/rotation/", { patch, wait: false });
    await page.route("**" + LIGHT + "*", async (route) => { if (late) { await new Promise((done) => setTimeout(done, 700)); return route.fallback(); } return route.fulfill({ status: 404, body: "" }); });
    await page.reload({ waitUntil: "load" });
    await page.locator("#fxFresh").click();
    need(await until(page, () => Boolean(document.querySelector(":popover-open"))), `the session's script ${how}: an early press on the pill opens nothing`);
    const drawn = await page.evaluate(() => Boolean(document.querySelector(":popover-open .lx-ses")));
    need(drawn === want, `the session's script ${how}: an early press ${drawn ? "opens the drawn session" : "opens the older words"}`);
    await ctx.close();
  }
  {
    const { page, ctx } = await openShell(browser, "/flows/moves/", { patch, forced: true });
    if (await opener(page, "^how to read")) {
      await page.locator("[data-shell-press]").click();
      await until(page, () => Boolean(document.querySelector("dialog[open]")));
      const r = await page.evaluate(() => { const d = document.querySelector("dialog[open]"), x = [...d.querySelectorAll("button")].find((b) => /^close/i.test(b.textContent.trim())), c = getComputedStyle(x, "::before"), s = getComputedStyle(d); return { cross: c.backgroundColor, ground: s.backgroundColor, edge: parseFloat(s.borderTopWidth) }; });
      need(r.cross !== r.ground, `in forced colours the cross is ${r.cross} on ${r.ground}`);
      need(r.edge >= 1, "in forced colours the dialog has no edge");
    } else need(false, "the forced-colours page has no help button");
    await ctx.close();
  }
  return fails;
}

const PILL = ["the session's pill"], RAIL = ["the rail"], LIST = ["My list"];
const WRONG = {
  overlays: [
    ["a popover's title off the scale", "d", PILL, { [LUX]: [[".ui-pop-h h3 { font: var(--lx-f-title);", ".ui-pop-h h3 { font: 500 17px / 20px var(--font-text);"]] }],
    ["a popover that opens away from its control", "d", PILL, { [LUX]: [[".ui-pop { width: min(348px, calc(100vw - 24px));", ".ui-pop { margin-top: 90px; width: min(348px, calc(100vw - 24px));"]] }],
    ["a strip of page beside the phone's sheet", "m", PILL, { [LUX]: [[":is(.ui-pop, .ui-pop:has(.lx-panel)) { inset: auto 0 0; width: 100%;", ".ui-pop { inset: auto 0 0; width: 100%;"]] }],
    ["a popover's words at a fifth of full ink", "d", PILL, { [LUX]: [[".ui-pop { width: min(348px, calc(100vw - 24px));", ".ui-pop { --label-1: var(--label-4); --label-2: var(--label-4); --label-3: var(--label-4); width: min(348px, calc(100vw - 24px));"]] }],
    ["the keyboard lost when a popover closes", "d", PILL, { [UI]: [["if (lost && a.isConnected)", "if (false)"]] }],
    ["the page behind the rail still answers", "d", RAIL, { [UI]: [["for (const n of behind) n.inert = body.fxDrawer = modal;", "body.fxDrawer = modal;"]] }],
    ["the rail opens again under a still pointer", "d", RAIL, { [GLASS]: [["if (at(e) === spot) return;", ""]] }],
    ["Escape leaves the rail open", "m", RAIL, { [UI]: [['if (e.key === "Escape") closeDrawer(true, true);', ""]] }],
    ["the cross off the title's line", "d", LIST, { [MEMBERS]: [[".fm-h { gap: 10px; min-height: 20px; padding: var(--dg-t) var(--dg-x) 10px; border: 0; }", ".fm-h { gap: 10px; min-height: 20px; padding: var(--dg-t) var(--dg-x) 10px; border: 0; align-items: flex-start; } .flows-body[data-lux=\"1\"] .fm-h > :last-child { position: relative; top: 12px; }"]] }],
    ["a cross too small for a finger", "t", LIST, { [MEMBERS]: [[".fm-x { width: 44px; height: 44px; margin: -12px -12px -12px 0; }", ".fm-x { width: 28px; height: 28px; margin: -4px -7px -4px 0; }"]] }],
  ],
  dialogs: [
    ["the close is a word again", "d", { [LUX]: [["color: var(--label-3); font-size: 0; line-height: 0;", "color: var(--label-3);"]] }],
    ["the close at the foot", "d", { [LUX]: [["{ position: absolute; top: calc(var(--dg-t) - 4px); right: 11px;", "{ position: absolute; bottom: 10px; right: 11px;"]] }],
    ["heads at another size", "d", { [LUX]: [["min-height: 20px; margin: 0; padding-right: 40px; color: var(--label-1); font: var(--lx-f-s);", "min-height: 20px; margin: 0; padding-right: 40px; color: var(--label-1); font: 500 18px / 1.1 var(--font-text);"]] }],
    ["a phone's dialog that floats", "m", { [LUX]: [["dialog[open]:not(.ui-pal, .mn) { inset: auto 0 0; width: 100%;", "dialog[open]:not(.ui-pal, .mn) { inset: 10% 5% auto; width: 90%;"]] }],
    ["a dialog that scrolls inside a scroller", "m", { [LUX]: [["dialog[open]:not(.ui-pal, .hm-sheet, .mn) { display: flex; flex-direction: column; overflow: hidden; }", "dialog[open]:not(.ui-pal, .hm-sheet, .mn) { display: block; overflow: auto; }"], ["box-sizing: border-box; width: auto; min-height: 0; max-height: none; padding: var(--dg-t)", "box-sizing: border-box; width: auto; min-height: 0; max-height: 100dvh; padding: var(--dg-t)"]] }],
  ],
  bars: [
    ["the bar's room is taken as a fixed 120 px", ["/flows/market/", "/flows/moves/"], ["d"], { [LUX]: [["{ --bar-end: 436px;", "{ --bar-end: 120px;"]], [KIT]: [["if (end > 0 && end !== held)", "if (false)"]] }],
    ["Status's tabs over the bar's controls", ["/flows/status/"], ["d"], { [LUX]: [["margin: 6px var(--bar-r) 0 0; }", "margin: 6px 0 0; }"]] }],
    ["the bar's controls too small for a finger", ["/flows/long/"], ["m"], { [LUX]: [["::after { content: \"\"; position: absolute; inset: calc((100% - 44px) / 2) -2px; }", "::after { content: none; } .flows-body[data-lux=\"1\"][data-flows-page] .fx-bar.fx-bar > :is(.fx-search, .ui-fresh) { height: 30px; min-height: 0; }"]] }],
    ["a long title over the phone's controls", ["/flows/ledger/"], ["m"], { [LUX]: [['.fx-mem[data-member-open="since"] { display: none; }', '.fx-mem[data-member-open="since"] { display: flex; }'], ["max-width: calc(100vw - 62px - var(--bar-end)); overflow: hidden;", "max-width: none; overflow: visible;"]] }],
  ],
  travel: [
    ["no row is named", { [KIT]: [['    opened.dataset.lxOpen = "1";', ""]] }],
    ["the bar takes part in the cross-fade", { [LUX]: [["{ view-transition-name: lx-bar; }", "{ view-transition-name: none; }"]] }],
  ],
  states: [
    ["Home speaks with no reading", { [LIGHT]: [['told.hidden = r.status !== "ok";', "told.hidden = false;"]] }],
    ["the cross vanishes in forced colours", { [LUX]: [["::before { forced-color-adjust: none; background: ButtonText; }", "::before { background: Canvas; forced-color-adjust: none; }"]] }],
    ["a dialog with no edge in forced colours", { [LUX]: [['[data-flows-page] :is(dialog, .ui-pop, .ft-sheet, .orc-sheet, .ak-dock-panel) { border: 1px solid CanvasText; }', ':is(dialog, .ui-pop, .ft-sheet, .orc-sheet, .ak-dock-panel) { border: 0; }']] }],
    ["a change of page the browser gives up is thrown at the console", { [KIT]: [["[move.updateCallbackDone, move.ready, move.finished]", "[move.updateCallbackDone, move.finished]"]] }],
    ["a change of page given up before its page is shown is thrown at the console", { [KIT]: [['addEventListener("unhandledrejection"', 'addEventListener("unhandledrejections"']] }],
    ["every rejection that is an abort is swallowed", { [KIT]: [["&& /^Transition was /.test(e.reason.message)", ""]] }],
    ["an early press opens the older words", { [KIT]: [["if (held || window.FlowsUI.sky) return;", "return;"]] }],
  ],
};
const missed = [];
const caught = (title, fails) => { planted++; if (!fails.length) missed.push(title); if (PLANT) console.log(`  ${title}: ${(fails[0] || "nothing was reported").slice(0, 180)}`); };
let planted = 0;

const browser = await chromium.launch();
try {
  if (here(1)) {
    for (const size of ["d", "m", "t", "w"]) if (wanted("overlays-" + size)) {
      const fails = await overlays(browser, size);
      assert.deepEqual(fails, [], `EVERY OVERLAY OPENS WHERE IT SHOULD, SAYS WHAT IT IS, CLOSES ON ESCAPE AND HANDS THE KEYBOARD BACK (${size})`);
    }
    if (wanted("planted")) for (const [title, size, only, patch] of plants(WRONG.overlays)) caught(title, await overlays(browser, size, { patch, only }));
  }
  if (here(2)) {
    for (const size of ["d", "m", "t"]) if (wanted("dialogs-" + size)) {
      const { fails, opened, away } = await dialogs(browser, size);
      assert.deepEqual(fails, [], `EVERY PAGE'S DIALOG HAS ONE HEAD, ONE CLOSE ON ITS LINE AND ONE PLACE THAT SCROLLS, INSIDE THE SCREEN (${size})`);
      assert.ok(opened >= LEAST, `at least ${LEAST} dialogs were opened at ${size}, not ${opened}; not on their pages: ${away.join(", ")}`);
      console.log(`  ${opened} dialogs at ${size}${away.length ? "; no button for " + away.join(", ") : ""}`);
    }
    const few = DIALOGS.filter(([path, re]) => (path === "/flows/moves/" && re === "^how to read") || (path === "/flows/flowlab/" && re === "^all \\d+"));
    assert.equal(few.length, 2, "the planted dialogs are shown on a short one and on a long one");
    if (wanted("planted")) for (const [title, size, patch] of plants(WRONG.dialogs)) caught(title, (await dialogs(browser, size, { patch, list: few })).fails);
  }
  if (here(3)) {
    if (wanted("bars")) assert.deepEqual(await bars(browser), [], "ON EVERY PAGE AND WIDTH THE TITLE ROW KEEPS OUT OF THE BAR'S CONTROLS AND NOTHING IN IT IS CUT WITHOUT SAYING SO");
    if (wanted("planted")) for (const [title, list, sizes, patch] of plants(WRONG.bars)) caught(title, await bars(browser, { list, sizes, patch }));
  }
  if (here(4)) {
    const moving = await launch(walking(process.argv.includes("--window=real") ? { args: ["--window-size=390,844"] } : {}));
    try {
      if (wanted("travel")) {
        assert.equal(await carriesPages(moving), "carried", `Chromium ${moving.version()} carries a bare page to the next one: started with RenderDocument switched off, as Playwright starts it, it draws no frame after such a change, and nothing below could be seen`);
        const arg = (k, d) => (process.argv.find((x) => x.startsWith("--" + k + "=")) || "--" + k + "=" + d).slice(k.length + 3);
        const leaf = arg("leaf", "/flows/#page=names"), off = arg("off", ""), how = arg("how", "tap"), size = arg("size", "m"), N = Number(arg("n", "14"));
        let n = 0; const why = {};
        for (let i = 0; i < N; i++) {
          const t0 = Date.now(); let said = "";
          const { page, ctx } = await openShell(moving, leaf, { size, motion: true, wait: false, mobile: false, own: process.argv.includes("--window=real"), sky: !off.includes("sky"), patch: off.includes("glass") ? { [GLASS]: [["use strict", "use strict\"; if (1) return; \""]] } : null });
          try {
            const extra = []; if (off.includes("snow")) extra.push({ name: "fx_snow", value: "off", url: ORIGIN + "/flows/" }); if (extra.length) await ctx.addCookies(extra);
            await page.addInitScript(WATCH.replace('keep("reveal", {', 'keep("reveal", { at: Date.now(),').replace('keep("swap", {', 'keep("swap", { at: Date.now(),').replace('keep("reveal", { at: Date.now(),', 'keep("reveal", { at: Date.now(), box: [innerWidth, innerHeight, screen.width, devicePixelRatio, matchMedia("(prefers-reduced-motion: no-preference)").matches, matchMedia("(pointer: coarse)").matches, document.styleSheets.length, document.visibilityState, document.readyState],').replace('keep("swap", { at: Date.now(),', 'keep("swap", { at: Date.now(), box: [innerWidth, innerHeight, screen.width, devicePixelRatio],'));
            await page.reload({ waitUntil: "load" }); await quiet(page);
            const all = page.locator('main a[href*="/flows/ticker/?t="]').filter({ visible: true }), many = await all.count();
            if (!many) { said = "no visible link"; why[said] = (why[said] || 0) + 1; console.log("try", i, said); await ctx.close(); if (i > 1) break; continue; }
            await page.evaluate(() => { localStorage.setItem("vt", "[]"); addEventListener("click", () => localStorage.setItem("vtc", String(Date.now())), true); });
            const row = all.nth(Math.min(2, many - 1));
            if (how === "tap") await row.tap(); else await row.click();
            const went = await page.waitForURL((u) => u.pathname === "/flows/ticker/", { timeout: 9000 }).then(() => true, () => false);
            if (!went) said = "does not open its page (" + many + " links)";
            else {
              await until(page, () => { const log = JSON.parse(localStorage.getItem("vt") || "[]"), told = (k) => log.some(([x]) => x === k); return told("swap") && told("reveal"); }, null, 5000);
              const [log, vtc] = await page.evaluate(() => [JSON.parse(localStorage.getItem("vt") || "[]"), Number(localStorage.getItem("vtc"))]), told = (k) => (log.find(([x]) => x === k) || [])[1], sw = told("swap"), rv = told("reveal");
              said = "swap " + (sw ? sw.moves : "untold") + ", reveal " + (rv ? rv.moves : "untold");
              if (sw && rv && sw.moves && rv.moves) n++;
              said += "|" + (sw ? sw.at - vtc : "?") + " ms to swap, " + (rv ? rv.at - vtc : "?") + " ms to reveal, " + (sw ? sw.box.join() : "?") + " -> " + (rv ? rv.box.join() + " named " + rv.names.map((x) => x.split(":")[0]).join("+") : "?");
            }
          } catch (e) { said = "threw " + String(e.message).split("\n")[0].slice(0, 160); }
          await ctx.close();
          const key = said.split("|")[0]; why[key] = (why[key] || 0) + 1; console.log("try", i, said, Date.now() - t0, "ms");
        }
        console.log("CARRIED " + n + " of " + N + " from " + leaf + " off=" + off + " how=" + how + " size=" + size, JSON.stringify(why)); process.exit(0);
        assert.deepEqual(await travel(moving, "d", { motion: false }), [], "UNDER REDUCED MOTION THE PAGE SIMPLY CHANGES");
      }
      if (wanted("planted")) for (const [title, patch] of plants(WRONG.travel)) caught(title, await travel(moving, "d", { patch }));
    } finally { await moving.close(); }
    if (wanted("states")) assert.deepEqual(await states(browser), [], "THE SHELL SAYS WHAT IT KNOWS, AND SAYS SO WHEN IT DOES NOT");
    if (wanted("planted")) for (const [title, patch] of plants(WRONG.states)) caught(title, await states(browser, { patch }));
  }
  checks++;
  assert.deepEqual(missed, [], "EVERY PLANTED WRONG BUILD FAILS");
} finally { await browser.close(); }
console.log(`✓ flows-shell-render${parts ? ` ${part}/${parts}` : ""}: ${checks} checks, ${planted} planted wrong builds caught`);
