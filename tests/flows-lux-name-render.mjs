import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { relationsOf } from "../shared/flows-relations.js";
import { launch } from "./lib/browser.mjs";
import { nightlyEmit } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ONLY = process.env.NAME_ONLY ? new RegExp(process.env.NAME_ONLY) : null, SHOTS = process.env.NAME_SHOTS || null, PLANT = new RegExp(process.env.NAME_PLANT || ".");
const EMIT = nightlyEmit(), NOW = Date.parse("2026-08-25T14:30:00.000Z"), at = (min) => new Date(NOW - min * 6e4).toISOString();
const rd = (key) => { const f = path.join(EMIT, "-" + key + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const HTML = PAGES.railNav(PAGES.designShell(PAGES.tickerPage({ username: "test", scenes: true, privateLens: true, research: true, design: true, bars: true }), true), { draw: true }, "ticker");
const SIZE = { desk: [1440, 900], wide: [2560, 1440], tablet: [1024, 768], narrow: [900, 820], upright: [820, 1180], phone: [390, 844] };

const cite = (id, label, display) => ({ id, label, display, asOf: at(10), kind: id.split(".")[0], grade: 2 });
const C = {
  last: cite("price.last", "Last price", "$127.40"), chg: cite("price.chg", "Change from the previous close", "+1.27%"), net: cite("flow.net", "Net option premium today", "\u2212$4.20M"), state: cite("options.state", "Implied dealer state", "pinned"),
  gamma: cite("options.gamma", "Dealer book gamma", "$12.0M per 1% move"), iv: cite("options.iv", "30-day implied volatility", "41.0% annualised"), pct: cite("options.engine.iv.pctile.30.1y", "Percentile of the 30-day implied volatility within its own past year", "12th percentile"),
  buy: cite("analysts.buy", "Share of the rating firms that say buy", "77.3%"), sold: cite("positioning.insider", "Net insider selling on the open market", "$4.80M"), flip: cite("options.engine.level.flip", "Gamma flip", "$124.00"), due: cite("earnings.next", "Next earnings report", "11 Nov 2026"),
};
const line = (text, ...cites) => ({ text, cites });
const READ = {
  version: 6, status: "fallback", ticker: "AAPL", generated: false, label: "Deterministic reading", model: null, modelName: null, neurons: null, tokens: null, provenance: "Assembled from templates over the dossier\u2019s facts.", note: null, why: "off",
  fingerprint: "d1.abc", asOf: at(10), session: "2026-08-24", generatedAt: null, coverage: { ok: 10, partial: 1, withheld: 1, pending: 0 }, tags: [], refused: [], convention: "Every dealer figure is on the feed\u2019s convention: dealers long calls, short puts.",
  sections: {
    identity: line("Example Technologies sells software to mid-sized firms."),
    now: line("The last price is $127.40, +1.27% from the previous close. The options market implies a pinned dealer state, and net option premium today is \u2212$4.20M.", C.last, C.chg, C.net, C.state),
    drivers: [line("The implied dealer state is pinned: the book is net long gamma at $12.0M per 1% move.", C.state, C.gamma), line("Dealers hold $12.0M per 1% move and the state is pinned.", C.gamma, C.state)],
    tensions: [line("Implied volatility is 41.0% and at the 12th percentile of its own year.", C.iv, C.pct), line("Analysts mostly rate it a buy (77.3% of firms), while insiders are net sellers ($4.80M).", C.buy, C.sold)],
    watch: [line("Below the gamma flip at $124.00 the dealer book is net short gamma.", C.flip), line("The next report is dated 11 Nov 2026.", C.due)],
    unknown: [{ text: "Fundamentals are withheld.", missing: ["fundamentals"] }],
  },
};

const UNIVERSE = rd("universe"), ROSTER = rd("roster"), FOCUS = rd("focus"), LONE = UNIVERSE.t.find((n) => !rd("card-" + n));
const lite = (n) => {
  const i = UNIVERSE.t.indexOf(n), at = (cols, units) => Object.fromEntries(Object.entries(cols).map(([k, xs]) => [k, Number.isFinite(xs[i]) ? xs[i] / (units && units[k] ? units[k][1] : 1) : null]));
  return i < 0 ? null : { v: 1, ticker: n, status: "ok", lite: true, depth: "universe", sessionDate: UNIVERSE.sessionDate, generatedAt: UNIVERSE.generatedAt, sector: UNIVERSE.sectors[UNIVERSE.sec[i]] || null, n: UNIVERSE.n, rank: i + 1, u: at(UNIVERSE.cols, UNIVERSE.units), pct: at(UNIVERSE.pct || {}, null), why: "not-covered", gate: null };
};

const browser = await launch();
async function open(size, o = {}) {
  const [width, height] = SIZE[size], touch = size === "phone", ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: o.motion ? "no-preference" : "reduce" }), page = await ctx.newPage(), errors = [], gate = {}, t = o.t === undefined ? "AAPL" : o.t;
  gate.wait = new Promise((r) => { gate.go = r; });
  page.on("pageerror", (e) => errors.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|WebSocket connection/.test(m.text())) errors.push(m.text()); });
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url()), q = u.searchParams, json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "X-Server-Now": String(NOW) }, body: JSON.stringify(body) });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (o.hold && o.hold.test(u.pathname)) await gate.wait;
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      const cut = (o.patch || []).filter(([file]) => u.pathname.endsWith("/" + file));
      if (!cut.length) return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
      let src = fs.readFileSync(f, "utf8");
      for (const [, from, to] of cut) src = src.replace(from, () => to);
      return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
    }
    if (u.pathname.startsWith("/api/rt/")) return json({ error: { code: "rt_off" } }, 404);
    if (!u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
    const r = u.pathname.replace("/api/flows/", ""), own = o.api && o.api(r, q);
    if (own) return json(own.body, own.status);
    if (r === "card" || r === "card-x" || r === "hist") return json(rd(r + "-" + q.get("t")) || (r === "card" && lite(q.get("t"))) || { status: "absent" });
    if (r === "summary") return json({ status: "ok", scope: t, summary: null, ideas: [], tier: "family", code: null, why: "x", read: READ });
    if (r === "relations") return json(relationsOf(rd(r), q.get("t")));
    if (["universe", "roster", "focus", "meta", "regime", "events"].includes(r)) return json(rd(r) || { status: "pending" });
    if (r === "bars") return json({ error: { code: "chain_upstream" } }, 502);
    return json({ status: "pending" });
  });
  await page.clock.install({ time: new Date(NOW) });
  await page.goto("https://example.test/flows/ticker/" + (t ? "?t=" + t : ""), { waitUntil: "load" });
  return { page, errors, gate, close: () => ctx.close() };
}
const settle = async (page, sel, ms = 60000) => { await page.waitForFunction((q) => document.querySelector(q), sel, { timeout: ms }); for (let i = 0; i < 12; i++) { await page.clock.runFor(200); await page.waitForTimeout(40); } };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png") }); };

const lookFirst = (page) => page.evaluate(() => {
  const bad = [], t = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); }, box = (e) => e.getBoundingClientRect(), all = (q, r = document) => [...r.querySelectorAll(q)], shown = (e) => e && e.getClientRects().length > 0 && box(e).width > 0;
  const W = innerWidth, H = innerHeight, phone = W < 700, stacked = W < 900, whole = (e) => e.scrollWidth <= e.clientWidth + 1;
  const cells = all(".ln-strip .ln-cell"), said = (c, q) => c.querySelector(q).textContent.trim();
  t(cells.length === 9, "nine figures stand in the strip, not " + cells.length);
  for (const c of cells) {
    const id = c.dataset.cell, fig = c.querySelector(".ln-v"), name = c.querySelector(".ln-l"), note = c.querySelector(".ln-n");
    t(said(c, ".ln-l") && said(c, ".ln-v") && said(c, ".ln-n"), id + " has its name, its figure and its place in words");
    t(c.querySelectorAll(".ln-r svg *").length > 3, "a figure of the strip stands without its past: " + id);
    t([name, fig, note].every(whole) && box(name).right <= box(fig).left + 0.5 && box(fig).right <= box(c).right + 0.5, "a word of the strip is cut: " + id);
  }
  t(document.documentElement.scrollWidth <= W, "the page moves sideways");
  const last = document.querySelector("#ftDock");
  if (!stacked) t(document.scrollingElement.scrollHeight <= H + 1 && shown(last) && box(last).bottom <= H + 1, "a desk page runs past its window: " + Math.max(document.scrollingElement.scrollHeight, Math.round(box(last).bottom)) + " of " + H);
  const go = all("#ftDock .ft-dock-go"), kin = all("#ftDock .ft-dock-b[data-mod]:not([aria-disabled])").find(shown);
  t(go.length === 1 && shown(go[0]) && go[0].getAttribute("href") === "/flows/draw/?t=AAPL" && go[0].getAttribute("aria-label") === "Draw your view" && !go[0].hasAttribute("aria-pressed"), "the dock leads to Draw your view, with this name");
  t(go.length && kin && getComputedStyle(go[0]).color === getComputedStyle(kin).color && Math.abs(box(go[0]).height - box(kin).height) <= 1, "the way to Draw stands among the modules in their ink");
  const docked = all("#ftDock .ft-dock-b").filter(shown).map(box), gaps = [...new Set(docked.slice(1).map((b, i) => Math.round(b.left - docked[i].right)))];
  if (!stacked) t(gaps.length === 1, "the dock's words do not stand at one distance: " + gaps.join(", "));

  const bar = document.querySelector(".ft-strip-line");
  if (W >= 1800) t(shown(bar) && whole(bar) && bar.textContent.trim().endsWith(".") && !/strike-sum|ladder|open-interest book|greeks imply/.test(bar.textContent), "the bar says one thing in the reader's words, not " + JSON.stringify(bar && bar.textContent));
  const plot = document.querySelector("#ftGlanceChart .fb-canvas"), strip = box(document.querySelector(".ln-strip"));
  t(shown(plot) && box(plot).height >= (stacked ? 260 : 0.3 * H), "the chart is " + Math.round(plot ? box(plot).height : 0) + " px tall");
  const price = document.querySelector("#ftPxV");
  t(shown(price) && price.textContent && box(price).bottom <= strip.top + 1 && strip.bottom <= box(plot).top, "the price, the strip and the chart run down the page in that order");
  if (phone) t(box(plot).bottom <= box(document.querySelector("#fxTabs")).top, "the phone's first screen holds the whole chart");
  const chip = document.querySelector('.ftg-xchip[aria-pressed="true"]'), row = chip && chip.parentElement;
  if (shown(chip)) t(box(chip).left >= box(row).left - 0.5 && box(chip).right <= box(row).right - (row.scrollWidth > row.clientWidth ? 30 : 0) + 0.5, "the chosen expiry is outside its row");

  const rail = document.querySelector("#ftReadRail"), claims = all(".ft-claims > li", rail), cited = all(".ln-cited > li", rail).filter(shown), abc = [];
  t(claims.length === (W >= 2000 ? 6 : 4), claims.length + " claims are shown");
  claims.forEach((li, i) => {
    t(li.querySelector(".ft-claim-n").textContent === String(i + 1), "claims are numbered in the order they are read");
    const s = li.querySelector("sup");
    t(s && /^[a-z]([ \u2013]?[a-z])*$/.test(s.textContent.trim()), "a claim names its figures by letters, not by " + (s && s.textContent));
    for (const k of (s ? s.getAttribute("aria-label").replace("sources ", "").split(", ") : [])) if (!abc.includes(k)) abc.push(k);
  });
  t(abc.join("") === "abcdefghijklmnopqrstuvwxyz".slice(0, abc.length), "letters run in the order the claims use them: " + abc.join(""));
  t(cited.every((li, i) => li.querySelector("i").textContent === abc[i]) && cited.every((li) => li.querySelector("b").textContent && li.querySelector("span").textContent), "the table under the claims lists the figures they cite, in their order");
  const kinds = claims.map((li) => li.querySelector("button").dataset.list + li.querySelector("sup").getAttribute("aria-label").replace("sources ", "").split(", ").sort().join());
  t(new Set(kinds).size === kinds.length, "one thing is said twice");
  if (!stacked) t(rail.scrollHeight <= rail.clientHeight + 1, "the reading runs " + (rail.scrollHeight - rail.clientHeight) + " px past its rail");
  t(all(".ft-rail-cv", rail).filter(shown).length === 1 && /long calls, short puts/.test(document.querySelector(".ft-rail-cv").textContent), "the convention behind every dealer figure is said once");

  const cards = all(".ftg-card").filter(shown);
  t(cards.length === (W >= 2000 ? 9 : 6), cards.length + " cards are drawn");
  for (const c of cards) { const n = c.querySelector("h3").textContent; t(c.scrollHeight <= c.clientHeight + 1 && c.scrollWidth <= c.clientWidth + 1, "the card " + n + " is cut"); t(c.querySelector("svg, .lx-fam"), "the card " + n + " has no picture"); }
  for (const c of cards) {
    const n = c.querySelector("h3").textContent, o = box(c), words = all("svg text", c).filter(shown).map((x) => [x.textContent, box(x)]);
    for (const [w, b] of words) t(b.left >= o.left - 0.5 && b.right <= o.right + 0.5, "a label of the card " + n + " is cut: " + w);
    words.forEach(([w, a], i) => { for (const [v, b] of words.slice(i + 1)) t(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 3 || b.bottom <= a.top + 3, "two labels of the card " + n + " meet: " + w + " and " + v); });
  }
  const me = box(document.querySelector(".ft-id")), tools = all("#fxBar > *:not(.fx-bar-sp)").filter(shown).map(box).filter((b) => b.left > me.left + 60), heads = all(".ftg-rh").filter(shown).map(box);
  if (stacked) t(document.querySelector(".ft-id").scrollWidth <= document.querySelector(".ft-id").clientWidth + 1, "the name's line is wider than the page");
  else t(tools.length > 1 && tools.every((b) => b.left >= me.right), "the name's line runs under the toolbar by " + Math.round(me.right - Math.min(...tools.map((b) => b.left))) + " px");
  t(heads.every((a, i) => heads.slice(i + 1).every((b) => a.right + 4 <= b.left || b.right + 4 <= a.left)), "the two headings of the strike rail meet");
  t(!/\bundefined\b|\bNaN\b|\bnull\b|Infinity|\[object/.test(document.body.innerText), "a broken value is printed");
  return bad;
});

const lookSheet = (page) => page.evaluate(() => {
  const bad = [], t = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); }, s = document.querySelector(".ft-sheet"), b = s && s.querySelector(".ft-sheet-b");
  if (!s) return ["no sheet opened"];
  const r = s.getBoundingClientRect(), m = b.querySelector(".ui-mod"), name = s.querySelector('.ft-sheet-tab[aria-selected="true"]').textContent, say = b.querySelector(".ls-say");
  t(document.querySelectorAll('.ft-sheet-tab[aria-selected="true"]').length === 1 && document.querySelector("#flowsMain").inert && document.querySelector("#fxBar").inert, "the page behind an open sheet is out of reach");
  t(r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, name + " is inside the window");
  t(m && m.getBoundingClientRect().height > 120 && (m.querySelector("svg, canvas, table") || m.querySelector(".ls-none")), name + " draws a picture or a table");
  t(b.scrollWidth <= b.clientWidth + 1, name + " moves sideways");
  const cut = () => say && say.scrollWidth > say.clientWidth + 1;
  t(!cut(), name + "'s sentence is cut");
  for (const n of b.querySelectorAll(".ls-nb")) { n.focus(); t(say.textContent.startsWith(n.querySelector("b").textContent.replace(" \u00b7 ", ", ") + ": ") && !cut(), name + "'s sentence is cut at " + n.textContent); }
  t(!/\bundefined\b|\bNaN\b|\bnull\b|Infinity|\[object/.test(b.innerText), name + " prints a broken value");
  return bad;
});

async function sheets(page, { most = 99, keys = false, only = null } = {}) {
  const bad = [], ids = await page.evaluate(() => [...document.querySelectorAll(".ft-dock-b[data-mod]:not([aria-disabled])")].map((b) => b.dataset.mod));
  if (ids.length < 6) bad.push("the dock holds " + ids.length + " modules");
  for (const id of only ? [only] : ids.slice(0, most)) {
    const b = page.locator('.ft-dock-b[data-mod="' + id + '"]');
    if (keys) { await b.focus(); await page.keyboard.press("Enter"); } else await b.click();
    await page.waitForFunction((q) => { const m = document.querySelector(".ft-sheet-b #" + q); return m && m.querySelector("svg, canvas, table, .ls-none"); }, id, { timeout: 60000 }).catch(() => bad.push(id + " never drew"));
    for (let i = 0; i < 5; i++) { await page.clock.runFor(200); await page.waitForTimeout(30); }
    bad.push(...(await lookSheet(page)));
    await shot(page, "sheet-" + id);
    await page.evaluate(() => { const a = document.activeElement; if (a && a.closest('[data-esc="first"]')) a.blur(); });
    await page.keyboard.press("Escape");
    const back = await page.evaluate((q) => ({ open: !!document.querySelector(".ft-sheet"), on: document.activeElement && document.activeElement.dataset.mod, home: !!document.querySelector("#ftGrid #" + q), inert: document.querySelector("#flowsMain").inert }), id);
    if (back.open || back.on !== id || !back.home || back.inert) bad.push("Escape closes a sheet, puts its module back and returns to the button that opened it");
    if (back.open) break;
  }
  return bad;
}

const lookWall = (page, want) => page.evaluate((w) => {
  const bad = [], t = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); }, all = (q, r = document) => [...r.querySelectorAll(q)];
  const small = all(".lw-r, .lw-more, button.lw-ch").filter((n) => n.getBoundingClientRect().height < 24 || n.getBoundingClientRect().width < 24);
  t(!small.length && document.querySelectorAll("h1").length === 1, small.length + " targets of the wall are under 24 px");
  const secs = all(".lw-c"), links = all(".lw-c a.lw-r").map((a) => new URL(a.href).searchParams.get("t"));
  t(secs.length > 1 && links.length > 20 && new Set(links).size === links.length, "each name is on the wall once");
  const held = secs.map((s) => ({ name: s.getAttribute("aria-label"), n: all("a.lw-r", s).length, more: Number((s.querySelector(".lw-more") || { textContent: "0" }).textContent.replace("+", "")), said: Number(s.querySelector(".lw-ch i").textContent) }));
  t(held.every((h) => h.n + h.more === h.said), "a sector's shown names and the count beside them are its names");
  t(held.reduce((a, h) => a + h.said, 0) === w, "the wall holds " + held.reduce((a, h) => a + h.said, 0) + " of " + w + " names");
  t(document.scrollingElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth, "the wall fits its window: " + document.scrollingElement.scrollHeight + " of " + innerHeight);
  return bad;
}, want);

const lookBare = (page) => page.evaluate(() => {
  const bad = [], t = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); }, all = (q) => [...document.querySelectorAll(q)], cells = all(".ln-strip .ln-cell");
  t(cells.length >= 2 && cells.every((c) => c.querySelector(".ln-v") && c.querySelector(".ln-v").textContent && c.querySelectorAll(".ln-r svg *").length > 3), "a name without a card has its figures among the whole screen's");
  t(all(".lw-card").length >= 1, "a name without a card has at least one measure");
  t(!/\bundefined\b|\bNaN\b|\bnull\b|\[object/.test(document.body.innerText), "a broken value is printed");
  const told = document.querySelector(".lw-told");
  t(told && told.scrollWidth <= told.clientWidth + 1, "the sentence over the picture is cut");
  if (innerWidth >= 900) t(document.scrollingElement.scrollHeight <= innerHeight + 1, "the page of a name without a card scrolls by " + (document.scrollingElement.scrollHeight - innerHeight));
  return bad;
});

async function first(size, o = {}) { const p = await open(size, o); try { await settle(p.page, "#ftGlanceChart .fb-canvas"); if (o.grow) { await p.page.evaluate(() => {
  const id = document.querySelector(".ft-id"), cap = document.querySelector("#ftChg .ui-capsule").lastChild, edge = Math.min(...[...document.querySelectorAll("#fxBar > *:not(.fx-bar-sp)")].map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.left > id.getBoundingClientRect().left + 60).map((b) => b.left));
  for (let n = 1; n < 90 && id.getBoundingClientRect().right < edge + 24; n++) cap.textContent = "+" + "1".repeat(n) + "%";
}); await settle(p.page, "#ftGlanceChart .fb-canvas"); } await shot(p.page, "first-" + size + (o.grow ? "-long" : "")); return (await lookFirst(p.page)).concat(p.errors.map((e) => "the page threw: " + e)); } finally { await p.close(); } }
async function dock(size, o = {}) { const p = await open(size, o); try { await settle(p.page, "#ftGlanceChart .fb-canvas"); return (await sheets(p.page, o)).concat(p.errors.map((e) => "the page threw: " + e)); } finally { await p.close(); } }

async function wait(size, o = {}) {
  const p = await open(size, { ...o, hold: /flows-bars\.js/ }), bad = [];
  try {
    await settle(p.page, "#ftGlanceChart svg, #ftGlanceChart .ln-mute");
    const read = () => p.page.evaluate(() => { const l = document.querySelector(".ln-trace"), c = document.querySelector("#ftGlanceChart"); return { marks: l ? l.getAttribute("d").split("L").length : 0, top: c.getBoundingClientRect().top, says: c.innerText.includes("Loading the price chart") && !!c.querySelector(".ln-mute"), wide: l ? l.getBoundingClientRect().width / c.getBoundingClientRect().width : 0 }; });
    const a = await read();
    await shot(p.page, "wait-" + size);
    if (a.marks < 40 || a.says || a.wide < 0.3) bad.push("the chart's place is empty while its code arrives");
    p.gate.go();
    await settle(p.page, "#ftGlanceChart .fb-canvas");
    const b = await read();
    if (b.marks) bad.push("the first trace stays under the chart");
    if (Math.abs(a.top - b.top) > 1) bad.push("the chart moves by " + Math.round(b.top - a.top) + " px when it arrives");
    return bad.concat(p.errors.map((e) => "the page threw: " + e));
  } finally { await p.close(); }
}

const WALL = new Set([...UNIVERSE.t, ...Object.keys((ROSTER && ROSTER.depth) || {}).filter((n) => /^(fund|index)$/.test(ROSTER.depth[n])), ...Object.keys((FOCUS && FOCUS.rows) || {}).filter((n) => ROSTER.depth[n] && /^(fund|index)$/.test(ROSTER.depth[n]))]).size;
async function wall(size, o = {}) { const p = await open(size, { ...o, t: "" }); try { await settle(p.page, ".lw-c"); await shot(p.page, "wall-" + size); return (await lookWall(p.page, WALL)).concat(p.errors); } finally { await p.close(); } }
async function bare(size, o = {}) { const p = await open(size, { ...o, t: LONE }); try { await settle(p.page, ".lw-card"); await shot(p.page, "bare-" + size); return (await lookBare(p.page)).concat(p.errors); } finally { await p.close(); } }
async function replay(size, o = {}) {
  const p = await open(size, { ...o, t: LONE, motion: true });
  const pump = async () => { for (let i = 0; i < 12; i++) { await p.page.clock.runFor(200); await p.page.waitForTimeout(40); } };
  try {
    await settle(p.page, ".lw-card");
    await pump();
    await p.page.evaluate(async (t) => {
      const cards = document.getElementById("ftGlanceCards");
      window.__anim = 0;
      window.__before = [...cards.querySelectorAll(".lw-card")];
      document.addEventListener("animationstart", (e) => { if (/^lx-(focus|land)$/.test(e.animationName)) window.__anim++; }, true);
      const card = await (await fetch("/api/flows/card?t=" + t)).json();
      await window.FlowsUI.luxWall.lite(card, { strip: document.getElementById("ftChips"), cards });
    }, LONE);
    await pump();
    return (await p.page.evaluate(() => {
      const bad = [], after = [...document.querySelectorAll("#ftGlanceCards .lw-card")], before = window.__before;
      if (!before.length || !before.every((c) => c.dataset.lit === "1")) bad.push("the first look at a name without a card plays no entrance");
      if (!after.length || after.some((c) => before.includes(c))) bad.push("the second look does not draw the wall again");
      if (window.__anim || document.querySelector("#ftGlanceCards .is-new")) bad.push("a redrawn pane of a name without a card plays its entrance again");
      return bad;
    })).concat(p.errors);
  } finally { await p.close(); }
}
async function thin(size, o = {}) {
  const p = await open(size, { ...o, api: (r) => (r === "hist" || r === "card-x" ? { body: { status: "absent" } } : null) });
  try { await settle(p.page, ".ln-strip .ln-cell"); await shot(p.page, "thin-" + size); return (await p.page.evaluate(() => [...document.querySelectorAll(".ln-strip .ln-cell")].filter((c) => c.querySelectorAll(".ln-r svg *").length < 4).map((c) => "a figure stands alone when the history is absent: " + c.dataset.cell))).concat(p.errors); } finally { await p.close(); }
}
async function expiry(size, o = {}) {
  const p = await open(size, o), bad = [];
  try {
    await settle(p.page, ".ftg-xchip");
    const last = p.page.locator(".ftg-xchip").last(), read = () => p.page.evaluate(() => { const c = document.querySelector('.ftg-xchip[aria-pressed="true"]'), r = c.parentElement.getBoundingClientRect(), b = c.getBoundingClientRect(); return { iso: c.dataset.expiry, inside: b.left >= r.left - 0.5 && b.right <= r.right + 0.5 }; });
    await last.focus();
    const want = await last.getAttribute("data-expiry");
    await p.page.keyboard.press("Enter");
    for (let i = 0; i < 4; i++) { await p.page.clock.runFor(100); await p.page.waitForTimeout(40); }
    const got = await read();
    if (got.iso !== want || !got.inside) bad.push("a chosen expiry stays in sight");
    return bad.concat(p.errors);
  } finally { await p.close(); }
}

async function gammaView(size, o = {}) {
  const p = await open(size, o);
  try {
    await settle(p.page, "#ftTabResponse");
    await p.page.locator("#ftTabResponse").click();
    await settle(p.page, "#ftGResponse .ls-gvs tbody tr");
    await shot(p.page, "gamma-" + size);
    const got = await p.page.evaluate(() => {
      const rows = [...document.querySelectorAll("#ftGResponse .ls-gvs tbody tr")].filter((r) => r.getClientRects().length), dock = document.querySelector("#ftDock").getBoundingClientRect();
      return { run: Math.max(document.scrollingElement.scrollHeight, Math.round(dock.bottom)), H: innerHeight, spot: rows.some((r) => r.dataset.on === "1"), rows: rows.length };
    });
    const bad = [];
    if (got.run > got.H + 1) bad.push("the Gamma view runs past its window: " + got.run + " of " + got.H);
    if (!got.spot || got.rows < 3) bad.push("the Gamma view keeps the spot and its levels, not " + got.rows + " rows");
    return bad.concat(p.errors);
  } finally { await p.close(); }
}

const lookSurface = (page) => page.evaluate(() => {
  const root = document.querySelector(".ftsf.is-lx"), bad = [];
  if (!root) return ["the Surface view is not the new one"];
  const named = (what) => [...root.querySelectorAll(".ftsf-cv > canvas")].find((c) => what.test(c.getAttribute("aria-label"))) || null, face = named(/volatility surface/), field = named(/dealer gamma/), phone = innerWidth < 760, box = (e) => e.getBoundingClientRect(), v = box(face), g = field ? box(field) : null, say = root.querySelector(".ftsf-say"), ctl = document.querySelector(".ftsf-ctl");
  if (!g) bad.push("the Surface view shows the dealer gamma beside it");
  else if (v.width * v.height < (phone ? 0.9 : 1.6) * g.width * g.height || v.top > g.top + 1) bad.push("the surface is the first and largest picture: " + [v.width, v.height, g.width, g.height].map(Math.round).join(" "));
  const c = face.getContext("2d"), d = c.getImageData(0, 0, face.width, face.height).data;
  let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
  for (let y = 0; y < face.height; y++) for (let x = Math.round(face.width * 0.1); x < face.width * 0.84; x++) if (d[(y * face.width + x) * 4 + 3] > 50) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if ((x1 - x0) / face.width < 0.6 || (y1 - y0) / face.height < 0.6) bad.push("the sheet of volatility and its floor fill their picture: " + Math.round((x1 - x0) / face.width * 100) + "% by " + Math.round((y1 - y0) / face.height * 100) + "%");
  for (const cv of [face, field].filter(Boolean)) {
    const labels = (cv.dataset.labels || "").split("|"), boxes = JSON.parse(cv.dataset.boxes || "[]"), shown = box(cv), k = (shown.width / cv.width) / (shown.height / cv.height);
    if (Math.abs(k - 1) > 0.03) bad.push("a picture of the Surface view is drawn at the size it is shown, not stretched by " + Math.round((k - 1) * 100) + "%");
    if (boxes.length < 4) bad.push("a picture of the Surface view names its axes, not " + labels.join(", "));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, k) => { if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) bad.push("labels on the Surface view touch: " + labels[i] + " and " + labels[i + k + 1]); }));
  }
  const says = (face.dataset.labels || "").split("|"), places = JSON.parse(face.dataset.boxes || "[]"), scale = Math.max(...places.filter((b, i) => /^\d+%$/.test(says[i])).map((b) => b[2] + 9)), over = says.filter((t, i) => /^(Call|Put|Pain|Flip) /.test(t) && places[i][0] < scale);
  if (!(scale > 0)) bad.push("the scale of volatility carries its figures: " + says.join(", "));
  if (over.length) bad.push("a level\u2019s name stands on the scale of volatility: " + over.join(", "));
  const words = (face.dataset.labels || "") + "|" + (face.dataset.dropped || ""), told = /Report ([A-Z][a-z]{2} \d+)/.exec(words), own = [...document.querySelectorAll(".ftg-card")].find((n) => n.querySelector("h3") && n.querySelector("h3").textContent.trim() === "Earnings");
  if (!told || !own) bad.push("the surface marks the day of the report and a card says it: " + words + " / " + (own ? own.innerText.replace(/\s+/g, " ").slice(0, 80) : "no card"));
  else if (!own.textContent.includes(told[1])) bad.push("the report has one date on the page, not " + told[1] + " on the surface and another on its card: " + own.innerText.replace(/\s+/g, " ").slice(0, 80));
  const t = say ? say.textContent.trim() : "";
  if (!/^[A-Z].*\.$/.test(t) || t.length < 30) bad.push("the Surface view opens with what the options say: " + t);
  if (say && !phone && say.scrollWidth > say.clientWidth + 1) bad.push("the Surface view\u2019s sentence is cut: " + t);
  if (!ctl || (!phone && ctl.parentElement !== document.getElementById("ftGTabs").parentElement)) bad.push("the expiries share the row of the views");
  if (ctl && ctl.querySelectorAll(".ftsf-chip[aria-pressed='true']").length !== 1) bad.push("one expiry is chosen");
  if (!phone && document.scrollingElement.scrollHeight > innerHeight + 1) bad.push("the Surface view runs past its window: " + document.scrollingElement.scrollHeight + " of " + innerHeight);
  if (document.scrollingElement.scrollWidth > innerWidth) bad.push("the Surface view runs past its side");
  return bad;
});
async function surfaceView(size, o = {}) {
  const p = await open(size, o);
  try {
    await settle(p.page, "#ftGTabs");
    await p.page.locator("#ftGTabs button", { hasText: "Surface" }).first().click();
    await settle(p.page, ".ftsf .ftsf-cv > canvas[data-labels]");
    const frames = async () => { for (let i = 0; i < 6; i++) { await p.page.waitForTimeout(40); await p.page.clock.runFor(100); } };
    await p.page.waitForFunction(() => Boolean(document.querySelector(".ftsf-touch-g .ftsf-touch-r")), null, { timeout: 90000 }).catch(() => null);
    await frames();
    await shot(p.page, "surface-" + size);
    if (o.flip && !(await p.page.evaluate(() => /(^|\|)Flip /.test(document.querySelector(".ftsf-cv > canvas").dataset.labels || "")))) return ["the surface names a flip near its lowest strike"].concat(p.errors);
    const first = await lookSurface(p.page), moved = await p.page.evaluate(() => {
      const table = document.querySelector(".ftsf-touch-g"), tall = () => [...document.querySelectorAll(".ftsf-cv")].map((e) => e.clientHeight), was = tall();
      if (!table) return -1;
      table.parentElement.replaceChildren(Object.assign(document.createElement("p"), { className: "ftsf-cap ftsf-touch-say", textContent: "Simulating." }));
      return Math.max(...tall().map((h, i) => Math.abs(h - was[i])));
    });
    if (moved < 0) first.push("the chances of touching a wall never arrive");
    if (size !== "phone" && moved >= 0 && moved < 8) first.push("the table beside the pictures no longer moves them, so nothing here tells whether they follow: " + moved + " px");
    await frames();
    if (size !== "phone" && !(await p.page.evaluate(() => Boolean(document.querySelector(".ftsf-touch-g .ftsf-touch-r"))))) first.push("the column beside the pictures does not draw its table again");
    const bad = [...new Set(first.concat(await lookSurface(p.page)))], open1 = p.page.locator(".ftsf-ctl button[aria-haspopup='dialog']");
    if (await open1.count() !== 1) return bad.concat("the Surface view opens its figures", p.errors);
    await open1.click();
    const seen = await p.page.evaluate(() => { const d = document.querySelector("dialog[open]"); return d ? d.querySelectorAll("table tbody tr").length : -1; });
    if (seen < 4) bad.push("the surface\u2019s figures open as tables, not " + seen + " rows");
    await p.page.keyboard.press("Escape");
    if (await p.page.evaluate(() => !!document.querySelector("dialog[open]") || !document.activeElement || document.activeElement.getAttribute("aria-haspopup") !== "dialog")) bad.push("closing the figures gives the reader back the control that opened them");
    return bad.concat(p.errors);
  } finally { await p.close(); }
}

const LOW = (r) => {
  if (r !== "card") return null;
  const card = rd("card-AAPL"), ks = card.panels.surface.strikes.filter(Number.isFinite), lo = Math.min(...ks), px = Math.round((lo + 0.02 * (Math.max(...ks) - lo)) * 100) / 100, L = card.panels.levels;
  return { body: { ...card, panels: { ...card.panels, levels: { ...L, levels: L.levels.map((l) => (l.kind === "zero_gamma" ? { ...l, px } : l)) } } } };
};

let checks = 0;
const clean = async (name, run) => { if (ONLY && !ONLY.test(name)) return; assert.deepEqual(await run(), [], name); checks++; console.log("  ok " + name); };
await clean("first screen, desk", () => first("desk"));
await clean("first screen, wide", () => first("wide"));
await clean("first screen, tablet", () => first("tablet"));
await clean("first screen, narrow", () => first("narrow"));
await clean("a long day's change, narrow", () => first("narrow", { grow: true }));
await clean("first screen, upright", () => first("upright"));
await clean("first screen, phone", () => first("phone"));
await clean("the Gamma view, desk", () => gammaView("desk"));
await clean("the Gamma view, tablet", () => gammaView("tablet"));
await clean("the Surface view, desk", () => surfaceView("desk"));
await clean("a flip at the lowest strike, desk", () => surfaceView("desk", { api: LOW, flip: true }));
await clean("the Surface view, tablet", () => surfaceView("tablet"));
await clean("the Surface view, phone", () => surfaceView("phone"));
await clean("every sheet, desk", () => dock("desk", { keys: true }));
await clean("every sheet, tablet", () => dock("tablet"));
await clean("every sheet, phone", () => dock("phone"));
await clean("the chart arrives, desk", () => wait("desk"));
await clean("the chart arrives, phone", () => wait("phone"));
await clean("no name, desk", () => wall("desk"));
await clean("no name, wide", () => wall("wide"));
await clean("no card, desk", () => bare("desk"));
await clean("no card, tablet", () => bare("tablet"));
await clean("no card, upright", () => bare("upright"));
await clean("no card, looked at again, desk", () => replay("desk"));
await clean("a card on its way, desk", () => bare("desk", { api: (r) => (r === "card" ? { body: { status: "pending" } } : null) }));
await clean("no history, desk", () => thin("desk"));
await clean("an expiry on a phone", () => expiry("phone"));

const NAME = "flows-lux-name.js", SHEETS = "flows-lux-sheets.js", WALLJS = "flows-lux-wall.js", TICKER = "flows-ticker.js", GLANCE = "flows-ticker-glance.js", SURFACE = "flows-ticker-surface.js", CSS = "flows-lux-name.css";
const WRONG = [
  ["labels of the strip are never shortened", /word of the strip is cut/, NAME, "for (let k = -1; open.length && k < 3; k++) {", "for (let k = 3; open.length && k < 3; k++) {", (o) => first("tablet", o)],
  ["the name's line is not fitted to its bar", /under the toolbar/, NAME, "for (const k of [\"1\", \"2\", \"3\"]) {", "for (const k of []) {", (o) => first("narrow", { ...o, grow: true })],
  ["the strip is squeezed into an upright tablet", /word of the strip is cut/, CSS, "grid-auto-columns: 118px;", "grid-auto-columns: 88px;", (o) => first("upright", o)],
  ["the rail says its date twice whatever its room", /headings of the strike rail meet/, GLANCE, "meet ? \"Gamma\" : gHead", "gHead", (o) => first("narrow", o)],
  ["the year's two ends are named whatever their room", /labels of the card Range meet/, NAME, "if (x1 - 6 - 22 > IN + 42 + 8) text(", "if (true) text(", (o) => first("narrow", o)],
  ["the bar repeats the engine's own sentence", /in the reader's words/, NAME, "return plain && fits(plain) ? plain : told;", "return whole(\"Total dealer gamma changes sign at 184.60; the flow ladder's strike-sum crossing is at 191.20.\", fits);", (o) => first("wide", o)],
  ["the reading is not fitted to its rail", /past its rail/, NAME, "if (over()) {\n      says.forEach(", "if (false) {\n      says.forEach(", (o) => first("desk", o)],
  ["figures are cited by number", /by letters/, TICKER, "UI.luxName ? UI.luxName.runs(list) : list.join(\" \")", "list.join(\" \")", (o) => first("desk", o)],
  ["a claim is made twice", /said twice/, NAME, "choose(once(items),", "choose(items,", (o) => first("wide", o)],
  ["the convention is dropped", /convention behind every dealer figure/, TICKER, "if (!bare && typeof read.convention === \"string\"", "if (bare && typeof read.convention === \"string\"", (o) => first("desk", o)],
  ["the cards take the chart's height", /the chart is \d+ px tall/, CSS, "{ --ft-cards-h: clamp(196px, 23dvh, 330px);", "{ --ft-cards-h: 480px;", (o) => first("desk", o)],
  ["the chart pushes the page down", /past its window/, CSS, "330px); --ft-main-h: max(320px,", "330px); --ft-main-h: max(700px,", (o) => first("desk", o)],
  ["nothing stands where the chart will be", /place is empty/, TICKER, "if (UI.luxName) UI.luxName.trace(host, STATE.card);", "", (o) => wait("desk", o)],
  ["the phone's bar sizes have no place kept", /moves by/, CSS, "grid-template-rows: auto minmax(32px, auto); ", "", (o) => wait("phone", o)],
  ["Escape loses the reader's place", /returns to the button/, TICKER, "if (o) o.focus({ preventScroll: true });\n  }\n\n  function openSheet", "}\n\n  function openSheet", (o) => dock("desk", { ...o, most: 1 })],
  ["the way to Draw takes the dock a second row", /past its window/, CSS, "@media (min-width: 900px) and (max-width: 1099.98px) { .flows-body[data-lux=\"1\"] .ft-dock-go span { display: none; } }\n", "", (o) => first("narrow", o)],
  ["the way to Draw names no stock", /leads to Draw/, TICKER, "\"/flows/draw/?t=\" + encodeURIComponent(STATE.card.ticker)", "\"/flows/draw/\"", (o) => first("desk", o)],
  ["the way to Draw looks like the module that is open", /in their ink/, CSS, ".ft-dock-go { display: inline-flex; align-items: center; text-decoration: none; }", ".ft-dock-go { display: inline-flex; align-items: center; text-decoration: none; color: var(--label-1); }", (o) => first("desk", o)],
  ["the first link of the dock is taken for its first button", /at one distance/, CSS, ".ft-dock-b[data-mod]:first-of-type { margin-left: -4px; }", ".ft-dock-b:first-of-type { margin-left: -4px; }", (o) => first("desk", o)],
  ["the page behind a sheet can still be reached", /out of reach/, TICKER, "for (const n of behind) n.inert = true;", "", (o) => dock("desk", { ...o, most: 1 })],
  ["a sheet's sentence ends in dots", /sentence is cut/, SHEETS, "phone.matches ? all.slice(0, 1) : all", "all.slice(0, 1)", (o) => dock("tablet", { ...o, only: "m-network" })],
  ["the Gamma table keeps every step on a short window", /Gamma view runs past/, "flows-lux-sheets.css", ".ls-gvs tr[data-step] { display: none; }", ".ls-gvs tr[data-step] { display: table-row; }", (o) => gammaView("tablet", o)],
  ["the gamma stands before the surface", /first and largest picture/, SURFACE, "colsEl.append(...(LX ? [vCol, sCol, gCol] : [gCol, vCol, sCol]));", "colsEl.append(...(LX ? [gCol, sCol, vCol] : [gCol, vCol, sCol]));", (o) => surfaceView("desk", o)],
  ["the sheet of volatility is drawn at half its box", /fill their picture/, SURFACE, "const scale = view.zoom * Math.min(iw / Math.max(x1 - x0, 1e-6), ih / Math.max(y1 - y0, 1e-6));\n    return camera({ cx: pad.l", "const scale = 0.5 * view.zoom * Math.min(iw / Math.max(x1 - x0, 1e-6), ih / Math.max(y1 - y0, 1e-6));\n    return camera({ cx: pad.l", (o) => surfaceView("desk", o)],
  ["the surface dates the report by the chain and the card by the company", /one date on the page/, SURFACE, "(iso(nx && nx.d) || iso(ev.date))", "iso(ev.date)", (o) => surfaceView("desk", o)],
  ["a level's name is printed over the scale of volatility", /stands on the scale of volatility/, SURFACE, "Math.max(2, o.from) + half", "half + 2", (o) => surfaceView("desk", { ...o, api: LOW, flip: true })],
  ["the surface says nothing", /opens with what the options say/, SURFACE, "if (LX) sayEl.textContent = (M && M.mode === \"lv\" ? localSay(sm) : null) || surfaceSay(sm, cardNow, input.cardX, FQ);", "", (o) => surfaceView("desk", o)],
  ["a picture is stretched when the table beside it arrives", /drawn at the size it is shown/, SURFACE, "[host].concat(LX ? stages.map((st) => st.wrap) : [])", "[host]", (o) => surfaceView("desk", o)],
  ["the expiries take a row of their own", /share the row of the views/, SURFACE, "if (head) head.append(ctlEl); else root.append(ctlEl);", "root.append(ctlEl);", (o) => surfaceView("desk", o)],
  ["the figures button opens nothing", /figures open as tables/, SURFACE, "data.open(open);", "", (o) => surfaceView("desk", o)],
  ["the sentence over the picture has one row beside its reason", /over the picture is cut/, "flows-lux-wall.css", "@media (min-width: 760px) and (max-width: 1199.98px) {", "@media (min-width: 900px) and (max-width: 1199.98px) {", (o) => bare("upright", o)],
  ["the wall hides names and does not say so", /count beside them/, WALLJS, "cut.more ? h(\"button\", { class: \"lw-more\"", "cut.more < 0 ? h(\"button\", { class: \"lw-more\"", (o) => wall("desk", o)],
  ["the wall leaves room under itself", /wall fits its window/, "flows-lux-wall.css", "{ padding-bottom: 8px; }", "{ padding-bottom: 80px; }", (o) => wall("desk", o)],
  ["the wall's panes are new to the page on each look", /plays its entrance again/, WALLJS, "id: \"lw-\" + d.title.toLowerCase().replace(/\\W+/g, \"-\"), ", "", (o) => replay("desk", o)],
  ["the chosen expiry opens out of sight", /outside its row/, GLANCE, "row.scrollLeft = left === null ? a - (room - on.offsetWidth) / 2 : clamp(left, a + on.offsetWidth - room, a);", "", (o) => first("phone", o)],
];
let caught = 0;
const alive = [];
for (const [name, , file, from] of WRONG) assert.equal(fs.readFileSync(path.join(ROOT, "assets", file.endsWith(".css") ? "css" : "js", file), "utf8").split(from).length, 2, "the anchor of a planted build stands once: " + name);
for (const [name, want, file, from, to, run] of ONLY && !ONLY.test("planted") ? [] : WRONG.slice(Number(process.env.NAME_FROM) || 0).filter(([n]) => PLANT.test(n))) {
  const found = await run({ patch: [[file, from, to]] });
  if (!found.some((m) => want.test(m))) { alive.push("planted: " + name + " must fail " + want + ", found " + JSON.stringify(found)); continue; }
  caught++;
  console.log("  caught " + name);
}
assert.deepEqual(alive, [], "planted wrong builds that passed");
await browser.close();
console.log("\u2713 flows-lux-name-render: " + checks + " readings of the name page, " + caught + " planted wrong builds caught");
