import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { addressOf, codeOf } from "../shared/flows-codes.js";
import { DEFS } from "../shared/flows-define.js";
import * as B from "./lib/bar-world.mjs";

const PART = (() => { const m = /^--part=([1-6])\/6$/.exec(process.argv.find((a) => a.startsWith("--part")) || ""); return m ? Number(m[1]) : 0; })();
const ONLY = process.env.BAR_ONLY ? new RegExp(process.env.BAR_ONLY) : null;
const SHOTS = process.env.BAR_SHOTS || null;
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
let checks = 0;
const note = [];
const { A } = B;

const bench = (first) => {
  const fails = [], lose = (m) => { fails.push(m); if (first) throw new Error("caught"); };
  return { fails, ok: (c, m) => { checks++; if (!c) lose(m); }, eq: (a, b, m) => { checks++; let same = true; try { assert.deepEqual(a, b); } catch { same = false; } if (!same) lose(m + " (got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b) + ")"); } };
};

const rows = (page) => page.evaluate(() => [...document.querySelectorAll('#fxPalL [role="option"]')].map((n) => ({ kind: n.dataset.kind, on: n.getAttribute("aria-selected") === "true", text: n.textContent.replace(/\s+/g, " ").trim(), href: n.getAttribute("href"), code: n.querySelector("kbd") ? n.querySelector("kbd").textContent : null })));
const picked = async (page) => (await rows(page)).find((r) => r.on) || null;
const box = (page, sel) => page.evaluate((s) => { const n = document.querySelector(s); if (!n) return null; const r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10); }, sel);
const opened = (page) => page.waitForSelector('#fxPalL [role="option"]');
const priced = (page) => page.waitForFunction(() => /close|Live/.test((document.getElementById("fxPalF") || {}).textContent || ""));
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: SHOTS + "/" + name + ".png" }); };
const moving = (page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect && document.getElementById("fxPal").contains(a.effect.target) && (a.effect.getComputedTiming().iterations === Infinity || a.effect.getKeyframes().some((k) => Object.keys(k).some((p) => !["offset", "computedOffset", "easing", "composite", "opacity", "color", "backgroundColor", "borderColor"].includes(p))))).map((a) => a.animationName || a.transitionProperty || "?"));
const until = (page, f, arg) => page.waitForFunction(f, arg).then(() => true, () => false);

async function cold(browser, S, t, { width = 1440, height = 900 } = {}) {
  const at = width + " px, before its own files are here: ";
  S.hold(/flows-bar|flows-nn\.css/);
  const { page, errors, close } = await B.open(browser, S, { width, height });
  await page.keyboard.press("/");
  await until(page, () => document.getElementById("fxPal").open);
  const early = await box(page, "#fxPal"), field = await box(page, "#fxPalN");
  t.ok(await page.evaluate(() => document.activeElement.id === "fxPalQ" && document.getElementById("fxPal").matches(":modal")), at + "one key opens the bar with the cursor in it");
  await page.keyboard.type("gex");
  await shot(page, "cold-" + width);
  S.release();
  await opened(page);
  await priced(page);
  t.eq(await page.evaluate(() => document.getElementById("fxPalQ").value), "gex", at + "what was typed meanwhile is kept");
  t.eq((await picked(page)).code, "GEX", at + "and answered as soon as they land");
  const late = await box(page, "#fxPal"), after = await box(page, "#fxPalN");
  t.ok(early.every((v, i) => Math.abs(v - late[i]) <= 1) && field.every((v, i) => Math.abs(v - after[i]) <= 1), at + "the box and the field do not move when they land (" + early + " to " + late + "; " + field + " to " + after + ")");
  t.eq(errors, [], at + "no error");
  await close();
}

async function hasty(browser, S, t) {
  S.ask = async (body, res, { object }) => object(res, B.answerOf(B.viewsOf("vol", "smile")));
  for (const [keys, typed, done] of [["Control+Enter", "is " + A + " vol rich", () => window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats().state === "done" && document.querySelectorAll("#fxPalA .qb-v").length > 0], ["Enter", "moves", () => location.pathname !== "/flows/long/"]]) {
    S.hold(/flows-bar|flows-nn\.css/);
    const { page, errors, close } = await B.open(browser, S);
    await page.keyboard.press("/");
    await until(page, () => document.getElementById("fxPal").open);
    await page.keyboard.type(typed);
    await page.keyboard.press(keys);
    S.release();
    t.ok(await page.waitForFunction(done, null, { timeout: 8000 }).then(() => true, () => false), "A PRESS MADE BEFORE THE BAR'S FILES ARE HERE IS KEPT, and answered when they land (" + typed + ", " + keys + ")");
    t.eq(errors, [], "no error");
    await close();
  }
}

async function find(browser, S, t) {
  const { page, errors, close } = await B.open(browser, S);
  await page.evaluate(() => { const n = [...document.querySelectorAll("#flowsMain a[href], #flowsMain button")].find((x) => x.getBoundingClientRect().height > 0); if (n) n.focus(); });
  t.eq(S.reads.filter((r) => r.startsWith("universe?cols=t,px")).length, 0, "the page reads nothing for the bar until it is opened");
  await page.keyboard.press("Control+k");
  await opened(page);
  await priced(page);
  await shot(page, "finder");
  const start = await rows(page), codes = start.filter((r) => r.kind === "code");
  t.ok(codes.length >= 45 && codes.every((r) => codeOf(r.code)), "opened empty it lists every function by its code (" + codes.length + ")");
  t.ok(codes.filter((r) => r.href).every((r) => r.href === addressOf(codeOf(r.code))), "each to its own address");
  t.eq(start.filter((r) => r.kind === "ask").length, 3, "and three questions");
  const frame = await page.evaluate(() => {
    const d = document.getElementById("fxPal"), q = document.getElementById("fxPalQ"), l = document.getElementById("fxPalL"), on = document.getElementById(q.getAttribute("aria-activedescendant")), tops = [...l.querySelectorAll(".qb-cols > ul")].map((u) => u.getBoundingClientRect());
    return { name: d.getAttribute("aria-label"), role: q.getAttribute("role"), expanded: q.getAttribute("aria-expanded"), on: on ? on.getAttribute("role") + on.getAttribute("aria-selected") : null, groups: [...l.querySelectorAll('[role="group"]')].every((g) => document.getElementById(g.getAttribute("aria-labelledby"))), columns: new Set(tops.map((r) => Math.round(r.left))).size, inside: l.scrollWidth <= l.clientWidth + 1 };
  });
  t.eq([frame.name, frame.role, frame.expanded, frame.on, frame.groups, frame.inside], ["Search or ask", "combobox", "true", "optiontrue", true, true], "a screen reader is told what it is, what is listed and what is chosen");
  t.ok(frame.columns >= 4, "its functions stand in columns on a desk (" + frame.columns + ")");
  const first = (await picked(page)).text;
  await page.keyboard.press("ArrowDown");
  const second = (await picked(page)).text;
  t.ok(first !== second, "the down key moves the choice");
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown");
  const here = await box(page, '#fxPalL [aria-selected="true"]');
  await page.keyboard.press("ArrowRight");
  const there = await box(page, '#fxPalL [aria-selected="true"]');
  t.ok(there[0] > here[0] + 40 && Math.abs(there[1] - here[1]) < 60, "the right key moves it to the column beside, at the same height (" + here + " to " + there + ")");

  await page.keyboard.type(A.toLowerCase());
  t.ok(await until(page, (a) => { const r = document.querySelector('#fxPalL [aria-selected="true"]'); return r && r.getAttribute("href") === "/flows/ticker/?t=" + a; }, A), "a typed name is chosen at once");
  const row = await picked(page), q = B.U.cols.px[0] / B.U.units.px[1], chg = B.U.cols.chg[0] / B.U.units.chg[1];
  t.ok(row.text.includes(q.toFixed(2)) && row.text.includes((chg < 0 ? "\u2212" : "+") + Math.abs(chg * 100).toFixed(2) + "%") && row.text.includes("Synthetic Works"), "with its company, its price and its move (" + row.text + ")");
  t.ok(await until(page, () => document.querySelector("#fxPalP svg.qb-spark") && !document.getElementById("fxPalP").hidden), "and beside it its last closes, drawn");
  t.ok(/daily closes, from/.test(await page.evaluate(() => document.querySelector("#fxPalP svg").getAttribute("aria-label"))), "which are said in words too");
  await shot(page, "finder-name");
  await page.keyboard.press("Tab");
  t.eq(await page.evaluate(() => document.getElementById("fxPalQ").value), A + " ", "Tab completes the name");
  const fns = (await rows(page)).filter((r) => r.kind === "code");
  t.ok(fns.length >= 20 && fns.every((r) => r.href.includes(A)), "and lists its functions, each addressed to it (" + fns.length + ")");
  await page.keyboard.type("gam");
  t.eq((await picked(page)).code, "GEX", "a word after the name finds its function");
  await Promise.all([page.waitForURL((u) => u.pathname === "/flows/ticker/" && u.searchParams.get("t") === A && u.hash === "#gamma"), page.keyboard.press("Enter")]);
  t.ok(true, "Enter opens it");
  const cookie = (await page.context().cookies(S.url("/flows/"))).find((c) => c.name === "fx_recent");
  t.ok(cookie && cookie.path === "/flows" && cookie.value.startsWith(A) && cookie.value.includes(A + ".GEX"), "and it is remembered in a first-party cookie on /flows (" + (cookie && cookie.value) + ")");
  await until(page, () => window.FlowsUI && window.FlowsUI.shell && document.readyState === "complete");
  await page.keyboard.press("/");
  await opened(page);
  t.ok((await rows(page)).filter((r) => r.kind === "code" && r.href && r.href.includes(A)).length >= 20, "on a name's page the bar opens on that name's functions");
  await page.keyboard.press("Escape");
  t.ok(await until(page, () => !document.getElementById("fxPal").open), "Escape closes it");
  t.eq(errors, [], "no error");
  await close();
}

const beside = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#fxPalP .qb-fig")].map((n) => [n.querySelector("dt").textContent, { v: n.querySelector("dd").firstChild.textContent, note: (n.querySelector("small") || {}).textContent || null, ink: getComputedStyle(n.querySelector("dd")).color }])));
async function readings(browser, S, t) {
  const cell = (k) => B.U.cols[k][0] / B.U.units[k][1], day = (d) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8)), pc = (v) => (v * 100).toFixed(1) + "%", year = "above " + Math.round(cell("ivp")) + "% of its year";
  for (const live of [false, true]) {
    S.api.lk = live ? B.STRIPS : null;
    const { page, errors, close } = await B.open(browser, S);
    await page.keyboard.press("/");
    await opened(page);
    await priced(page);
    await page.keyboard.type(A.toLowerCase());
    await until(page, () => document.querySelectorAll("#fxPalP .qb-fig").length >= 3);
    const got = await beside(page), foot = await page.evaluate(() => document.getElementById("fxPalF").textContent), iv = got["30-day implied"], move = got["One deviation, 5 sessions"];
    await shot(page, live ? "pane-live" : "pane-close");
    if (!live) { t.eq([iv.v, iv.note, move.ink], [pc(cell("iv30")), year, iv.ink], "beside a name stand its figures at the close, the volatility with its place in its own year"); t.eq(move.v, "\u00b1" + (cell("iv30") * Math.sqrt(5 / 252) * 100).toFixed(1) + "%", "one deviation over five sessions is counted from the same volatility"); t.ok(foot.includes("Prices at the " + day(B.SESSION.close) + " close"), "dated once, at the foot (" + foot + ")"); }
    else {
      t.eq([iv.v, iv.note], ["30.0%", pc(cell("iv30")) + " at " + day(B.SESSION.close) + ", " + year], "A LIVE VOLATILITY stands beside the close it is counted from, and the share of the year stays with that close");
      t.ok(/^Live|Live \d\d:\d\d TRT, grey at the/.test(foot) && move.ink !== iv.ink, "and what is still the close's is grey, as the foot says (" + foot.slice(-46) + "; " + move.ink + " against " + iv.ink + ")");
      const sig = cell("sig"), z = Math.log(1 - 11 / 400) / sig;
      t.eq(got["Move in typical days"].v, "\u2212" + Math.abs(z).toFixed(1), "the live move is counted in typical days");
    }
    t.eq(errors, [], "no error");
    await close();
  }
}

async function picks(browser, S, t) {
  const { page, errors, close } = await B.open(browser, S, { path: "/flows/waterfall/" }), sel = A + "|c|2027-01-15";
  const mark = (id, label) => page.evaluate(([a, b]) => { const n = document.body; if (a) { n.setAttribute("data-ask-sel", a); n.setAttribute("data-ask-sel-label", b); } else { n.removeAttribute("data-ask-sel"); n.removeAttribute("data-ask-sel-label"); } }, [id, label]);
  const chips = async () => (await rows(page)).filter((r) => r.kind === "ask").map((r) => r.text);
  await mark(sel, A + " calls \u00b7 Jan 15");
  await page.keyboard.press("/");
  await opened(page);
  await shot(page, "picked");
  t.eq((await chips())[0], "Explain this cluster" + A + " calls \u00b7 Jan 15", "WITH A CLUSTER PICKED on the Waterfall the first question is about it, and says which");
  t.ok(await page.evaluate(() => { const n = document.querySelector('#fxPalL [data-kind="ask"] .qb-s'), r = n && n.getBoundingClientRect(); return Boolean(r) && r.width > 60 && r.height > 8; }), "in words that can be seen");
  await page.keyboard.press("Enter");
  await until2(async () => S.asks.length === 1);
  t.eq([S.asks[0].question, S.asks[0].page, S.asks[0].sel], ["Explain this cluster", "waterfall", sel], "and the question carries it");
  await until(page, () => window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats().state !== "asking");
  await page.keyboard.press("Escape");
  await until(page, () => !document.getElementById("fxPal").open);
  await mark("<img src=x>", "x");
  await page.evaluate(() => window.FlowsUI.bar.ask("what is this"));
  await until2(async () => S.asks.length === 2);
  t.eq(S.asks[1].sel, null, "a mark that is not a cluster is not sent");
  await until(page, () => window.FlowsUI.barAsk.stats().state !== "asking");
  await page.keyboard.press("Escape");
  await until(page, () => !document.getElementById("fxPal").open);
  await mark(null);
  await page.evaluate(() => window.FlowsUI.bar.ask("what is unusual"));
  await until2(async () => S.asks.length === 3);
  t.eq([S.asks[2].sel, S.asks[2].page], [null, "waterfall"], "and with nothing picked only the page is told");
  t.eq(errors, [], "no error");
  await close();
}

async function speed(browser, S, t) {
  const { page, close } = await B.open(browser, S);
  await page.keyboard.press("/");
  await opened(page);
  await priced(page);
  const text = "tide gamma quarry energy what moved " + A.toLowerCase(), mid = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)], p95 = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * 0.95)];
  const got = await page.evaluate((text) => { const q = document.getElementById("fxPalQ"), out = [], put = (v) => { q.value = v; q.dispatchEvent(new Event("input", { bubbles: true })); out.push([window.FlowsUI.bar.stats().cost, window.FlowsUI.bar.stats().rows]); }; for (let i = 1; i <= text.length; i++) put(text.slice(0, i)); for (let i = text.length - 1; i >= 0; i--) put(text.slice(0, i)); return out; }, text);
  note.push("a key ranked and drawn, " + got.length + " keys: median " + mid(got.map((x) => x[0])).toFixed(1) + " ms, 95th " + p95(got.map((x) => x[0])).toFixed(1) + " ms");
  t.ok(got.length === 2 * text.length && got.every((x) => x[1] > 0) && mid(got.map((x) => x[0])) < 40, "a key is ranked and drawn in well under forty milliseconds (" + mid(got.map((x) => x[0])).toFixed(1) + ")");
  await close();
}

async function phone(browser, S, t) {
  const { page, errors, close } = await B.open(browser, S, { width: 390, height: 844 });
  await page.locator("#fxTabs [data-fx-search]").click();
  await opened(page);
  await priced(page);
  await shot(page, "phone-finder");
  const at = () => page.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right, h: b.height }; }; return { d: r("#fxPal"), q: r("#fxPalN"), l: r("#fxPalL"), short: [...document.querySelectorAll('#fxPalL [role="option"]')].filter((n) => n.getBoundingClientRect().height < 43.5).length, x: document.getElementById("fxPalX").getBoundingClientRect().height, wide: document.documentElement.scrollWidth, font: parseFloat(getComputedStyle(document.getElementById("fxPalQ")).fontSize) }; });
  const f = await at();
  t.ok(f.d.t <= 1 && f.d.b >= 843 && f.d.l <= 1 && f.d.r >= 389, "ON A PHONE it is the whole screen (" + JSON.stringify(f.d) + ")");
  t.ok(f.q.b > 780 && f.l.b <= f.q.t + 1, "the field is at the bottom, under the thumb, and the list grows upward from it");
  t.eq([f.short, f.x >= 43.5, f.wide <= 390, f.font >= 16], [0, true, true, true], "every row and control is a full touch target, nothing runs off the side and the field does not zoom");
  await page.fill("#fxPalQ", "tide");
  const best = await box(page, '#fxPalL [aria-selected="true"]'), field = await box(page, "#fxPalN");
  t.ok(field[1] - (best[1] + best[3]) < 80, "the best match stands next to the field (" + best + "; field " + field + ")");
  await page.locator('#fxPalL [data-kind="ask"]').waitFor();
  await shot(page, "phone-typed");
  await page.locator("#fxPalX").click();
  t.ok(await until(page, () => !document.getElementById("fxPal").open), "a tap on the cross closes it");
  t.eq(errors, [], "no error");
  await close();
}

async function manners(browser, S, t) {
  const { page, close } = await B.open(browser, S);
  await page.keyboard.press("/");
  await opened(page);
  await priced(page);
  await page.addScriptTag({ content: AXE });
  const audit = async () => page.evaluate(async () => { const r = await window.axe.run(document.getElementById("fxPal"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] }); return r.violations.map((v) => v.id + " " + v.nodes.slice(0, 2).map((n) => n.target.join(" ") + " " + (n.any[0] ? n.any[0].message : "")).join(" | ")); });
  t.eq(await audit(), [], "ITS MANNERS: no accessibility fault while it lists");
  await page.keyboard.type("quarry");
  t.eq(await audit(), [], "nor while it searches");
  t.eq(await moving(page), [], "with less motion asked for, nothing in it moves");
  await page.emulateMedia({ forcedColors: "active" });
  const seen = await page.evaluate(() => { const on = document.querySelector('#fxPalL [aria-selected="true"]'), off = document.querySelector('#fxPalL [aria-selected="false"]'), s = (n) => { const c = getComputedStyle(n); return [c.backgroundColor, c.outlineStyle, c.borderColor].join(); }; return [s(on), s(off)]; });
  t.ok(seen[0] !== seen[1], "in forced colours the chosen row still differs from the rest (" + seen.join(" / ") + ")");
  await page.emulateMedia({ forcedColors: "none" });
  await page.keyboard.press("Escape");
  await until(page, () => !document.getElementById("fxPal").open);
  await page.evaluate(() => window.FlowsUI.bar.names());
  await close();
}

async function hostile(browser, S, t) {
  const bad = '<img src=x onerror="window.__hit=1">Quarry', names = { ...B.NAMES, nm: B.NAMES.nm.map((n, i) => (i === 0 ? bad : n)) };
  S.api.names = names;
  const { page, errors, close } = await B.open(browser, S);
  await page.keyboard.press("/");
  await opened(page);
  await priced(page);
  await page.keyboard.type(A);
  await until(page, () => /Quarry/.test(document.getElementById("fxPalL").textContent));
  t.eq(await page.evaluate(() => [window.__hit || 0, document.querySelectorAll("#fxPal img[src=x]").length, /<img src=x/.test(document.getElementById("fxPalL").textContent)]), [0, 0, true], "a company name that is markup is printed as text");
  delete S.api.names;
  t.eq(errors, [], "no error");
  await close();
}

const FINDER = [["cold", cold], ["cold on a phone", (b, S, t) => cold(b, S, t, { width: 390, height: 844 })], ["hasty", hasty], ["find", find], ["two readings", readings], ["picks", picks], ["speed", speed], ["phone", phone], ["manners", manners], ["hostile", hostile]];

const until2 = async (f, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, 40)); } };
const cards = (page) => page.evaluate(() => [...document.querySelectorAll("#fxPalA .qb-v")].map((n) => { const r = n.getBoundingClientRect(); return { kind: n.dataset.kind, title: n.querySelector("h3").textContent, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }));
const askFor = async (page, q) => { await page.keyboard.press("/"); await until(page, () => document.getElementById("fxPal").open); await page.fill("#fxPalQ", q); await page.keyboard.press("Control+Enter"); };

async function steps(browser, S, t) {
  let go = null;
  S.ask = async (body, res, { lines }) => { const put = lines(), views = B.viewsOf("vol", "smile"), gap = { tool: "name", say: "No companion is stored for " + A + "." }; const second = "The implied stands above most of its year."; put({ step: "views", views, ran: [], silences: [gap], lead: [views[0].line], second }); put({ step: "views", views: [], ran: [], silences: [{ ...gap, tool: "report" }], second }); await new Promise((r) => { go = r; }); put(B.answerOf(views, { second })); res.end(); };
  const { page, errors, close } = await B.open(browser, S);
  await askFor(page, "is " + A + " vol rich");
  t.ok(await until(page, () => document.querySelectorAll("#fxPalA .qb-v svg").length >= 2), "THE INSTRUMENTS ARE DRAWN before the answer has closed");
  const lines = () => page.evaluate(() => [...document.querySelectorAll(".qb-sent p")].map((p) => { const b = p.getBoundingClientRect(); return [p.textContent, p.className, Math.round(b.top), Math.round(b.height)]; })), early = await lines();
  const waiting = await page.evaluate(() => ({ said: document.querySelector(".qb-sent p").textContent, nn: document.getElementById("fxPalN").dataset.nn, status: document.getElementById("fxPalS").textContent, cost: window.FlowsUI.barAsk.stats() }));
  const told = B.viewsOf("vol")[0].line;
  t.ok(waiting.said === told && waiting.nn === "think" && waiting.cost.state === "asking", "with the site's own line over them, while the rest is read (" + JSON.stringify(waiting) + ")");
  t.eq(early.map((x) => x.slice(0, 2)), [[told, ""], ["The implied stands above most of its year.", "is-next"]], "BOTH LINES ARE THERE AT ONCE, the second in its quiet voice");
  t.eq((await cards(page)).map((c) => c.kind), ["vol", "smile"], "two of them, in the order they were read");
  await until2(async () => go);
  go();
  t.ok(await until(page, () => window.FlowsUI.barAsk.stats().state === "done"), "THEN THE ANSWER CLOSES");
  t.eq(await lines(), early, "and neither line moves or changes");
  const done = await page.evaluate(() => ({ by: document.querySelector(".qb-by2").textContent, said: document.querySelector(".qb-read").textContent, why: document.querySelector(".qb-src").textContent, status: document.getElementById("fxPalS").textContent, n: document.querySelectorAll("#fxPalA .qb-v").length, next: document.querySelectorAll(".qb-nx").length, facts: document.querySelector(".qb-src summary").textContent, nn: document.getElementById("fxPalN").dataset.nn }));
  t.eq([done.by, /written|chose|Neuron/i.test(done.said)], ["", false], "no label says who chose the second line");
  t.ok(done.why.includes("The site\u2019s own order chose the second line; no model did."), "until the reader opens the answer's details, which say it plainly (" + done.why + ")");
  t.eq(await page.evaluate((x) => document.querySelector(".qb-src").textContent.split(x).length - 1, "No companion is stored for " + A + "."), 1, "A GAP TWO LOOKUPS MET is said once");
  t.eq([done.n, done.next, done.facts], [2, 3, "1 fact behind it"], "no instrument is drawn twice, three questions follow and the facts can be read");
  t.ok(done.status === "2 instruments. " + told + " The implied stands above most of its year.", "a screen reader hears it once (" + done.status + ")");
  t.eq(S.asks.map((a) => [a.question, a.subject, a.page]), [["is " + A + " vol rich", null, "long"]], "one request, with the question and the page it was asked from");
  await shot(page, "answer");
  t.eq(errors, [], "no error");
  await close();
}

async function guarded(browser, S, t) {
  S.ask = async (body, res, { lines }) => { const put = lines(), views = B.viewsOf("name").map((v) => ({ ...v, t: "SYA101", title: "SYA101, price and levels" })); put({ step: "views", views, ran: [], silences: [] }); res.end(); };
  const { page, close } = await B.open(browser, S);
  await askFor(page, "how is it doing");
  t.ok(await until(page, () => { const m = document.getElementById("flowsMain"); return m && (m.hidden || getComputedStyle(m).visibility === "hidden" || getComputedStyle(m).display === "none"); }), "AN INVENTED NAME IN A LINE quarantines the page, as it does in any other answer");
  t.eq(await page.evaluate(() => /SYA101/.test(document.getElementById("fxPalA") ? document.getElementById("fxPalA").textContent : "")), false, "and is never drawn");
  await close();
}

const KINDS = [["flagged", "moves"], ["rank", "board"], ["reports", "partners"], ["events", "ledger"], ["name", "vol"], ["smile", "gamma"], ["odds", "compare"], ["tide", "sectors"]];
const reply = (S, ...keys) => { S.ask = async (body, res, { object }) => object(res, B.answerOf(B.viewsOf(...keys))); };

async function kinds(browser, S, t, { width = 1440, height = 900, list = KINDS } = {}) {
  const { page, errors, close } = await B.open(browser, S, { width, height }), at = width + " px: ";
  for (const pair of list) {
    reply(S, ...pair);
    const views = B.viewsOf(...pair);
    if (await page.evaluate(() => document.getElementById("fxPal").open)) { await page.fill("#fxPalQ", "ask " + pair.join(" ")); await page.keyboard.press("Control+Enter"); } else await askFor(page, "ask " + pair.join(" "));
    if (!(await until(page, (want) => { const s = window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats(); return s && s.state === "done" && s.q === want; }, "ask " + pair.join(" ")))) { t.ok(false, at + pair + ": the answer never finished"); continue; }
    await page.waitForTimeout(120);
    await shot(page, "kind-" + pair.join("-") + "-" + width);
    const got = await page.evaluate(() => [...document.querySelectorAll("#fxPalA .qb-v")].map((n) => {
      const own = n.getBoundingClientRect(), text = n.innerText, out = [...n.querySelectorAll("svg text, h3, dt, dd, li, td, th, p, a, span")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest(".visually-hidden, .qv-tw") && (r.left < own.left - 1.5 || r.right > own.right + 1.5); }).slice(0, 2).map((e) => e.textContent.slice(0, 40)), a = n.querySelector(".qb-open");
      return { kind: n.dataset.kind, title: n.querySelector("h3").textContent, sub: n.querySelector(".qb-vh p").textContent, broken: /\b(?:NaN|undefined|null|Infinity)\b|\[object/.test(text), out, href: a && a.getAttribute("href"), name: a && a.getAttribute("aria-label"), figs: n.querySelectorAll(".qb-vf > div").length, drawn: n.querySelectorAll("svg.lx-svg, .qb-vb ol > li, .qb-vb ul > li, table, .qv-c, .qv-pair, .qv-row").length, box: [own.left, own.top, own.width, own.height].map(Math.round) };
    }));
    t.eq(got.map((g) => g.kind), views.map((v) => v.kind), at + pair + ": each instrument is drawn");
    const tiles = await page.evaluate(() => { const V = window.FlowsUI.barViews, top = document.querySelector(".qb-hero"), v0 = window.FlowsUI.barAsk.views(), lent = top.hidden ? null : V.hero(v0[0], document.querySelector(".qb-sent").textContent); return v0.map((v, i) => V.figures(v, { skip: i === 0 && lent ? lent.at : -1 }).length); });
    got.forEach((g, i) => {
      const v = views[i], on = at + v.kind + ": ";
      t.ok(g.title === v.title && g.drawn > 0 && !g.broken, on + "its title, something drawn and no broken word (" + g.title + ")");
      t.ok(/close of|read \d\d:\d\d/.test(g.sub), on + "it says when it was read (" + g.sub + ")");
      t.eq(g.out, [], on + "nothing leaves its card");
      t.eq(g.figs, v.kind === "name" && i > 0 && views[0].kind === "compare" ? 2 : tiles[i], on + "every figure its painter sets out is printed, here or over the sentence");
      t.ok(g.href && g.href.startsWith("/flows/") && /^Open /.test(g.name) && v.open.some(([code, x]) => addressOf(codeOf(code), x) === g.href), on + "it leads into its own page (" + g.href + ")");
    });
    if (width > 900 && got.length === 2) t.ok(got[0].box[0] !== got[1].box[0] || got[0].box[2] > 900, at + pair + ": on a desk the two stand side by side or fill the width (" + got.map((g) => g.box).join(" / ") + ")");
    if (width < 700) t.ok(got.every((g) => g.box[0] >= 0 && g.box[0] + g.box[2] <= width) && got[1].box[1] >= got[0].box[1] + got[0].box[3] - 1, at + pair + ": on a phone one stands under the other");
    for (let i = 0; i < got.length; i++) {
      const flip = page.locator("#fxPalA .qb-v").nth(i).locator(".qb-flip");
      await flip.click();
      const table = await page.evaluate((k) => { const n = document.querySelectorAll("#fxPalA .qb-v")[k], w = n.querySelector("table"); return w ? { rows: w.tBodies[0].rows.length, caption: Boolean(w.caption), heads: [...w.tHead.rows[0].cells].every((c) => c.scope === "col"), bad: /\b(?:NaN|undefined|null)\b/.test(w.textContent), on: n.querySelector(".qb-flip").getAttribute("aria-pressed") } : null; }, i);
      t.ok(table && table.rows >= 2 && table.caption && table.heads && !table.bad && table.on === "true", at + got[i].kind + ": the same thing as a table, with a caption and headings (" + JSON.stringify(table) + ")");
      await flip.click();
    }
  }
  t.eq(errors, [], at + "no error");
  await close();
}

async function led(browser, S, t, { sizes = [[1440, 900], [390, 844], [2560, 1440]], sets = ["odds", "compare", "vol", "rank", "move"] } = {}) {
  for (const [width, height] of sizes) for (const set of sets) {
    const views = set === "odds" ? B.viewsOf("odds", "name", "smile") : set === "vol" ? B.viewsOf("vol", "smile") : set === "rank" ? B.viewsOf("rank", "moves") : set === "move" ? B.viewsOf("move", "vol") : B.viewsOf("compare", "name").map((v) => (v.kind === "compare" ? { ...v, line: "On Dec 7 " + v.names[0] + "'s volatility was 45.1%, " + v.names[1] + "'s 62.3%.", rows: v.rows.map((r) => (r.key === "iv30" ? { ...r, v: [0.4512, 0.6231] } : r)) } : v)), at = width + " px, " + set + ": ";
    S.ask = async (body, res, { object }) => object(res, B.answerOf(views));
    const { page, errors, close } = await B.open(browser, S, { width, height });
    await askFor(page, "is " + A + " vol rich");
    await until(page, () => window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats().state === "done" && document.querySelectorAll("#fxPalA .qb-v").length > 1);
    await page.waitForTimeout(150);
    await shot(page, "led-" + set + "-" + width);
    const got = await page.evaluate(() => {
      const top = document.querySelector(".qb-hero"), left = (n) => (n ? Math.round(n.getBoundingClientRect().left * 10) / 10 : null), input = document.getElementById("fxPalQ"), text = (n) => n.textContent.replace(/\s+/g, ""), cards = [...document.querySelectorAll("#fxPalA .qb-v")];
      return { shown: !top.hidden, mute: top.getAttribute("aria-hidden"), figs: [...top.querySelectorAll("b")].map(text), names: [...top.querySelectorAll("small")].map((n) => n.textContent.trim()), size: Math.min(...[...top.querySelectorAll("b")].map((b) => parseFloat(getComputedStyle(b.querySelector(".lx-fig") || b).fontSize))), whole: [top, ...top.querySelectorAll("b")].every((n) => n.scrollWidth <= n.clientWidth + 1 && n.getBoundingClientRect().right <= innerWidth), said: text(document.querySelector(".qb-sent")), first: [...cards[0].querySelectorAll(".qb-vf b")].map(text), labels: cards.slice(1).map((c) => [...c.querySelectorAll(".qb-vf dt")].map((n) => n.textContent)), edges: [left(input) + parseFloat(getComputedStyle(input).paddingLeft), left(document.querySelector(".qb-chips .qb-ch")), left(document.querySelector(".qb-sent p"))], open: document.querySelector(".qb-src").open, notes: [...document.querySelectorAll(".qb-vh p")].flatMap((p) => { const box = p.getBoundingClientRect(); return [...p.children].filter((s) => { const r = s.getBoundingClientRect(); return r.top < box.bottom - 2 && r.bottom > box.top + 2 && s.scrollWidth > s.clientWidth + 1 && /\d/.test(s.textContent); }).map((s) => s.textContent); }) };
    });
    t.ok(got.shown && got.mute === "true" && got.figs.length === (set === "compare" ? 2 : 1) && got.size >= (width < 768 ? 42 : 42) && got.whole, at + "THE FIGURE A QUESTION ASKS FOR STANDS AT ITS OWN SIZE, whole, and is read once by a screen reader (" + JSON.stringify([got.figs, got.size]) + ")");
    if (set === "vol") t.ok(["Rich", "Cheap", "Mixed", "Ordinary"].includes(got.figs[0]) && got.said.includes(got.figs[0].toLowerCase()), at + "a verdict is the word the sentence says (" + got.figs[0] + " / " + got.said + ")");
    else t.ok(got.figs.every((x) => got.said.includes(set === "move" ? x.replace(/^\u00b1/, "") : x)), at + "IT IS A FIGURE THE SENTENCE SAYS (" + got.figs + " / " + got.said + ")");
    if (set === "rank") t.ok(got.names.length === 1 && got.names[0] === views[0].rows[0][0] && got.said.includes(got.names[0]), at + "THE NAME A RANKING FOUND STANDS OVER ITS OWN FIGURE (" + got.names + " " + got.figs + ")");
    if (set === "odds") t.ok(!got.first.includes(got.figs[0]) && got.first.length > 0, at + "AND IT IS NOT PRINTED AGAIN beside its own curve (" + got.first + ")");
    if (set === "compare") {
      t.eq([got.names, got.figs], [views[0].names, ["45.1%", "62.3%"]], at + "TWO NAMES, EACH OVER ITS OWN FIGURE, in the order of the table");
      t.ok(got.labels.every((x) => x.length === 2 && x[0] === "Price" && /^Next report/.test(x[1])), at + "beside a comparison a name's card keeps what the table does not hold (" + JSON.stringify(got.labels) + ")");
    }
    if (width >= 768) t.ok(Math.max(...got.edges) - Math.min(...got.edges) <= 2.5, at + "THE QUESTION, ITS CHIPS AND THE SENTENCE SHARE ONE EDGE (" + got.edges + ")");
    if (width >= 768) t.eq(got.open, width >= 2000, at + "the facts are open where the screen is tall, and folded where it is not");
    t.eq(got.notes, [], at + "A NOTE THAT HOLDS A FIGURE IS WHOLE OR ABSENT, never cut");
    t.eq(errors, [], at + "no error");
    await close();
  }
}

async function dated(browser, S, t) {
  const views = B.viewsLive("compare", "vol", "name"), close = /close of ([A-Z][a-z]{2} \d+)$/;
  S.ask = async (body, res, { object }) => object(res, B.answerOf(views));
  const { page, errors, close: shut } = await B.open(browser, S);
  await askFor(page, "compare and explain");
  await until(page, () => window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats().state === "done" && document.querySelectorAll("#fxPalA .qb-v svg.lx-svg").length >= 2);
  await shot(page, "dated");
  const got = await page.evaluate(() => [...document.querySelectorAll("#fxPalA .qb-v")].map((n) => ({ kind: n.dataset.kind, sub: n.querySelector(".qb-vh p").textContent, lead: (n.querySelector(".qb-vh p > span[title]") || {}).title || null })));
  const said = Object.fromEntries(got.map((g) => [g.kind, g])), at = / (\d\d:\d\d TRT)/.exec(said.name.sub)[1], shutOn = close.exec(said.vol.sub)[1];
  t.ok(said.name.sub.endsWith("read " + at + ", options at " + shutOn) && said.name.lead === "Synthetic Works", "A LIVE PRICE dates itself, and says which close its options are from (" + said.name.sub + ")");
  t.ok(close.test(said.vol.sub) && said.compare.sub.endsWith("read " + at + ", options at " + shutOn), "what was read at the close says so, and a comparison that holds live prices says both (" + said.vol.sub + " / " + said.compare.sub + ")");
  t.eq(errors, [], "no error");
  await shut();
}

async function four(browser, S, t, { sizes = [[1440, 900], [2560, 1440]] } = {}) {
  const views = B.viewsOf("tide", "sectors", "flagged", "moves"), moved = views.find((v) => v.kind === "moves");
  moved.rows = Array.from({ length: 34 }, (_, i) => [...moved.rows[i % moved.rows.length]]);
  S.ask = async (body, res, { object }) => object(res, B.answerOf(views));
  for (const [width, height] of sizes) {
    const { page, errors, close } = await B.open(browser, S, { width, height }), at = width + " px: ";
    await askFor(page, "how is the market today");
    await until(page, () => window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats().state === "done" && document.querySelectorAll("#fxPalA .qb-v").length === 4 && document.querySelector('#fxPalA .qb-v[data-kind="flagged"] li'));
    await page.waitForTimeout(200);
    await shot(page, "four-" + width);
    const got = await page.evaluate(() => { const v = document.querySelector(".qb-views"), box = v.getBoundingClientRect(), cards = [...v.querySelectorAll(".qb-v")].map((n) => { const r = n.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), r.bottom <= box.bottom + 1.5, n.scrollHeight <= n.clientHeight + 1]; }), low = [...v.querySelectorAll(".qb-v")].flatMap((n) => { const foot = n.querySelector(".qb-vb").getBoundingClientRect().bottom, L = [...n.querySelectorAll(".qb-vb li")].filter((x) => x.getBoundingClientRect().height > 0); return L.filter((x) => x.getBoundingClientRect().bottom > foot + 1.5).map((x) => n.dataset.kind + " " + x.textContent.slice(0, 12)); }); return { over: v.scrollHeight - v.clientHeight, cards, low, rows: v.querySelectorAll('.qb-v[data-kind="moves"] li').length }; });
    t.eq(await page.evaluate(() => { const n = [...document.querySelectorAll(".qb-sent .qb-nb")]; return [n.length > 0, n.every((x) => x.getClientRects().length === 1)]; }), [true, true], at + "A SIGN STAYS WITH ITS FIGURE and a day with its month, wherever the line breaks");
    t.eq([got.low, got.rows >= (width < 2000 ? 5 : 9)], [[], true], at + "EVERY ROW STANDS ABOVE ITS OWN FOOT, and as many as there is room for (" + got.rows + ")");
    t.ok(got.over <= 1 && got.cards.every((c) => c[2] && c[3]), at + "HOW IS THE MARKET fits one screen, nothing under the fold (" + got.over + " px over; " + JSON.stringify(got.cards) + ")");
    t.eq([new Set(got.cards.map((c) => c[0])).size, new Set(got.cards.map((c) => c[1])).size], [2, 2], at + "two by two");
    t.eq(errors, [], at + "no error");
    await close();
  }
}

async function onward(browser, S, t) {
  reply(S, "name");
  const { page, close } = await B.open(browser, S);
  await askFor(page, "how is " + A + " doing");
  await page.locator(".qb-nx").first().waitFor();
  const next = await page.locator(".qb-nx").first().textContent();
  await page.locator(".qb-nx").first().click();
  await until2(async () => S.asks.length === 2);
  t.eq(S.asks[1].question, next, "a question offered under an answer is asked with one press");
  await until(page, () => window.FlowsUI.barAsk.stats().state === "done");
  await page.locator("#fxPalQ").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("tide");
  t.ok(await until(page, () => document.getElementById("fxPal").dataset.mode === "find" && document.querySelector('#fxPalL [role="option"]')), "typing again goes back to finding");
  await page.keyboard.press("Escape");
  t.ok(await until(page, () => document.getElementById("fxPal").open && document.getElementById("fxPal").dataset.mode === "answer" && document.querySelector("#fxPalA .qb-v")), "one Escape returns to the answer that stood there");
  await page.keyboard.press("Escape");
  t.ok(await until(page, () => !document.getElementById("fxPal").open), "and the next closes the bar");
  await page.waitForTimeout(150);
  await page.keyboard.press("/");
  t.ok(await until(page, () => document.getElementById("fxPal").open && document.getElementById("fxPal").dataset.mode === "answer" && document.querySelector("#fxPalA .qb-v")), "opened again, the answer still stands");
  const link = page.locator("#fxPalA .qb-open").first(), href = await link.getAttribute("href");
  await Promise.all([page.waitForURL((u) => u.pathname + u.search === href.split("#")[0]), link.click()]);
  t.ok(true, "and its way on opens its page");
  await close();
}

async function failing(browser, S, t) {
  const { page, close } = await B.open(browser, S);
  const said = () => page.evaluate(() => [...document.querySelectorAll(".qb-sent p")].map((p) => p.textContent).join(" ") + " | " + document.querySelector(".qb-by2").textContent);
  S.ask = async (body, res, { object }) => object(res, { error: { code: "rate_limited", message: "raw words" } }, 429);
  await askFor(page, "one");
  await until(page, () => window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats().state === "failed");
  t.eq(await said(), "Ten questions a minute is the limit. Ask again shortly. | Try again", "PAST THE LIMIT it says so in the site's words, with a way to try again");
  reply(S, "vol");
  await page.locator(".qb-again").click();
  t.ok(await until(page, () => window.FlowsUI.barAsk.stats().state === "done"), "and trying again finishes it");
  let cut = null;
  S.ask = async (body, res, { lines }) => { lines()({ step: "views", views: B.viewsOf("vol"), ran: [], silences: [] }); cut = () => res.destroy(); };
  await page.fill("#fxPalQ", "two");
  await page.keyboard.press("Control+Enter");
  await until(page, () => window.FlowsUI.barAsk.stats().q === "two" && window.FlowsUI.barAsk.stats().n === 1);
  cut();
  t.ok(await until(page, () => window.FlowsUI.barAsk.stats().state === "done"), "WHEN THE LINE BREAKS after the instruments the answer is whole without a sentence");
  t.eq([await said(), (await cards(page)).length], [B.viewsOf("vol")[0].line + " | ", 1], "the site's own line stands over them and nothing says it failed");
  S.ask = async (body, res, { object }) => object(res, B.answerOf([], { second: null, matched: false, stop: { say: "ZZQX is not among the names the site covers." }, facts: [] }));
  await page.fill("#fxPalQ", "what is unusual in ZZQX");
  await page.keyboard.press("Control+Enter");
  await until(page, () => window.FlowsUI.barAsk.stats().q.includes("ZZQX") && window.FlowsUI.barAsk.stats().state === "done");
  const none = await box(page, "#fxPal");
  t.eq([await said(), (await cards(page)).length], ["ZZQX is not among the names the site covers. | ", 0], "A NAME THE SITE DOES NOT COVER is said, and nothing is drawn in its place");
  t.ok(none[3] < 460, "in a small sheet, not an empty screen (" + none[3] + " px)");
  S.ask = async (body, res, { object }) => object(res, B.answerOf(B.viewsOf("name").map((v) => ({ ...v, title: "<b>x</b>", note: '<img src=x onerror="window.__hit=1">', line: "<script>1</script>" })), { second: '<img src=x onerror="window.__hit=1"> plain' }));
  await page.fill("#fxPalQ", "three");
  await page.keyboard.press("Control+Enter");
  await until(page, () => window.FlowsUI.barAsk.stats().q === "three" && window.FlowsUI.barAsk.stats().state === "done");
  t.eq(await page.evaluate(() => [window.__hit || 0, document.querySelectorAll("#fxPalA img[src=x], #fxPalA b b, #fxPalA script").length, document.querySelector("#fxPalA h3").textContent]), [0, 0, "<b>x</b>"], "markup from anywhere is printed as text");
  await close();
}

async function answerManners(browser, S, t) {
  reply(S, "odds", "gamma");
  const { page, close } = await B.open(browser, S);
  await askFor(page, "chance " + A + " finishes above 230");
  await until(page, () => window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats().state === "done");
  await page.addScriptTag({ content: AXE });
  t.eq(await page.evaluate(async () => { const r = await window.axe.run(document.getElementById("fxPal"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] }); return r.violations.map((v) => v.id + " " + v.nodes.slice(0, 2).map((n) => n.target.join(" ") + " " + (n.any[0] ? n.any[0].message : "")).join(" | ")); }), [], "AN ANSWER has no accessibility fault");
  const read = page.locator("#fxPalA .qb-v").first().locator('[role="group"][tabindex="0"], [tabindex="0"]').first();
  await read.focus();
  const before = await page.locator("#fxPalA .qb-v").first().textContent();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  t.ok((await page.locator("#fxPalA .qb-v").first().textContent()) !== before, "a drawing can be read point by point from the keyboard");
  t.eq(await moving(page), [], "with less motion asked for, nothing in it moves");
  await close();
}

async function late(browser, S, t) {
  let slow = null;
  S.ask = async (body, res, { object }) => { if (body.question === "slow") await new Promise((r) => { slow = r; }); object(res, B.answerOf(B.viewsOf(body.question === "slow" ? "vol" : "name"), { second: body.question === "bare" ? null : "Said of " + body.question + "." })); };
  const { page, errors, close } = await B.open(browser, S);
  await askFor(page, "slow");
  await until2(async () => slow);
  await page.fill("#fxPalQ", "quick");
  await page.keyboard.press("Control+Enter");
  await until(page, () => window.FlowsUI.barAsk.stats().q === "quick" && window.FlowsUI.barAsk.stats().state === "done");
  slow();
  await page.waitForTimeout(300);
  t.eq([(await cards(page)).map((c) => c.kind), await page.evaluate(() => (document.querySelector(".qb-sent").textContent.match(/Said of \w+\./g) || []).join(" ")), S.asks.length], [["name"], "Said of quick.", 2], "AN ANSWER THAT COMES LATE does not replace the question asked after it");
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(300);
  t.eq(S.asks.length, 2, "the same question asked again at once is not sent twice");
  await page.fill("#fxPalQ", "bare");
  await page.keyboard.press("Control+Enter");
  await until(page, () => window.FlowsUI.barAsk.stats().q === "bare" && window.FlowsUI.barAsk.stats().state === "done");
  t.eq(await page.evaluate(() => document.querySelectorAll(".qb-sent .is-next").length), 0, "A QUESTION WITH NO SECOND LINE does not keep the one before it");
  t.eq(errors, [], "no error");
  await close();
}

async function grown(browser, S, t) {
  reply(S, "vol");
  const { page, errors, close } = await B.open(browser, S, { context: { reducedMotion: "no-preference" } });
  const bar = () => page.evaluate(() => { const r = document.getElementById("fxSearch").getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10); });
  const button = await bar();
  await page.evaluate(() => { const was = Element.prototype.animate; window.__g = []; Element.prototype.animate = function (k, o) { const a = was.call(this, k, o); if (this.id === "fxPal") window.__g.push([a, this.getBoundingClientRect().toJSON()]); return a; }; });
  await page.keyboard.press("/");
  await opened(page);
  await until(page, () => !document.getElementById("fxPal").getAnimations().length);
  const from = await box(page, "#fxPal");
  await page.fill("#fxPalQ", "is " + A + " vol rich");
  await page.keyboard.press("Control+Enter");
  await until(page, () => window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats().state === "done");
  const seen = await page.evaluate(() => window.__g.map(([a, r]) => { const v = /inset\(([^)]*?) round/.exec(a.effect.getKeyframes()[0].clipPath)[1].trim().split(/\s+/).map(parseFloat), q = [v[0], v[1] ?? v[0], v[2] ?? v[0], v[3] ?? v[1] ?? v[0]]; return [r.left + q[3], r.top + q[0], r.width - q[1] - q[3], r.height - q[0] - q[2]]; }));
  t.ok(seen.length === 1 && seen[0].every((v, i) => Math.abs(v - from[i]) <= 1.5), "THE SHEET GROWS out of the finder it was: its first frame is the finder's own outline (" + JSON.stringify(seen) + " against " + from + ")");
  t.ok(await until(page, () => window.__g[0][0].playState === "finished" && !document.getElementById("fxPal").getAnimations().some((a) => a.playState === "running")), "and then it stands still");
  t.eq(await bar(), button, "the button it was opened from keeps its place and size behind it");
  t.eq(errors, [], "no error");
  await close();
}

const ANSWER = [["steps", steps], ["guarded", guarded], ["onward", onward], ["failing", failing], ["late", late], ["grown", grown], ["answer manners", answerManners]];

const linked = (page, k) => page.evaluate((key) => { for (const c of document.querySelectorAll('#bdBody .lx-tc[data-k="' + key + '"]')) if (/\d/.test(c.textContent) && !c.querySelector("a") && !c.closest("a")) { const a = document.createElement("a"), own = c.closest(".lx-tr").querySelector("a[href*='t=']"); a.href = own ? own.getAttribute("href") : "/flows/ticker/?t=QABAB"; a.style.cssText = "display:block;color:inherit;text-decoration:none"; a.append(...c.childNodes); c.append(a); } }, k);

async function light(browser, S, t) {
  const night = B.U.cols.chg[1] / B.U.units.chg[1];
  S.api.board = { ...B.BOARD, rows: B.BOARD.rows.map((r, i) => (i === 1 ? { ...r, chg: night } : r)) };
  const { page, errors, close } = await B.open(browser, S);
  await page.locator('#bdBody .lx-tc[data-k="px"]').first().waitFor();
  const asks = S.asks.length, gone = [];
  page.on("download", (d) => gone.push("saved " + d.url()));
  page.on("framenavigated", (f) => gone.push("went to " + f.url()));
  await until(page, () => window.FlowsUI.bar);
  await linked(page, "chg");
  await page.keyboard.down("Alt");
  t.ok(await until(page, () => document.querySelectorAll("[data-ask]").length > 8), "HOLDING ALT lights the figures that can be asked about");
  const lit = await page.evaluate(() => [...document.querySelectorAll("#flowsMain [data-ask]")].map((n) => n.dataset.ask));
  await shot(page, "alt");
  t.ok(lit.length >= 40 && new Set(lit).size >= 5 && ["px", "chg", "score"].every((k) => lit.includes(k)), "on a board, " + lit.length + " figures of " + new Set(lit).size + " kinds");
  const at = await page.evaluate(() => { const n = [...document.querySelectorAll('#bdBody .lx-tc[data-k="chg"]')].find((x) => /\d/.test(x.textContent)), r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, n.textContent.trim()]; });
  await page.evaluate(() => window.addEventListener("click", (e) => { window.__alt = e; }, true));
  await page.mouse.click(at[0], at[1]);
  await page.keyboard.up("Alt");
  t.ok(await until(page, () => document.querySelector("#fxPop:popover-open .qd")), "a click with it held explains the figure under it");
  await until(page, () => document.querySelector("#fxPop .qd-s"));
  await page.waitForTimeout(400);
  t.eq([gone, await page.evaluate(() => Boolean(window.__alt && window.__alt.defaultPrevented)).catch(() => false)], [[], true], "and the link the figure stands in is neither followed nor saved");
  await shot(page, "explained");
  const pop = await page.evaluate(() => { const p = document.getElementById("fxPop"), r = p.getBoundingClientRect(); return { text: p.innerText, value: p.querySelector(".qd-h b").textContent, name: p.querySelector(".qd-h span:not(.ui-logo *)") && p.querySelector(".qd-h").innerText, q: p.querySelector(".qd-q").innerText.trim(), svg: p.querySelector(".qd-s").getAttribute("aria-label"), in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  const col = B.U.cols.chg.map((v) => (v === null ? null : v)), v = col[0], have = col.filter((x) => x !== null), place = Math.round((100 * (have.filter((x) => x < v).length + have.filter((x) => x === v).length / 2)) / have.length);
  t.ok(pop.text.includes(DEFS.chg.title) && pop.text.includes(DEFS.chg.what) && pop.text.includes(DEFS.chg.how) && pop.value === at[2], "in two sentences, with the figure it was asked about (" + pop.value + ")");
  const ranked = /([+\u2212]?)([\d.]+)% at the ([A-Z][a-z]{2} \d+) close, above (\d+)% of (\d+) names\./.exec(pop.text), stored = v / B.U.units.chg[1];
  t.ok(ranked && Number(ranked[4]) === place && Number(ranked[5]) === have.length, "and where it stands among every name, counted here a second time (" + place + "%, " + pop.svg + ")");
  t.ok(ranked && Math.abs((ranked[1] === "\u2212" ? -1 : 1) * Number(ranked[2]) - stored * 100) <= 0.0501, "THE FIGURE THAT WAS RANKED is named when the one on the page has moved since (" + (ranked && ranked[0]) + ")");
  t.ok(pop.in, "inside the window");
  t.eq(S.asks.length, asks, "WITHOUT ASKING A MODEL");
  await page.locator("#fxPop .qd-q").click();
  t.ok(await until(page, () => document.getElementById("fxPal").open && document.getElementById("fxPalQ").value !== ""), "one press takes the follow-up to the bar");
  await page.waitForTimeout(600);
  t.eq([await page.evaluate(() => [document.getElementById("fxPalQ").value, document.getElementById("fxPal").dataset.mode]), S.asks.length], [[pop.q, "find"], asks], "written and not yet sent (" + pop.q + ")");
  await page.keyboard.press("Escape");
  await until(page, () => !document.getElementById("fxPal").open);
  await page.locator("#bdBody .lx-tb .lx-tr a[href]").first().focus();
  const held = await page.evaluate(() => document.activeElement.getAttribute("href"));
  await page.keyboard.press("?");
  t.ok(await until(page, () => document.querySelector("#fxPop:popover-open .qd")), "FROM THE KEYBOARD a question mark explains the row in focus");
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector("#fxPop:popover-open"));
  await page.keyboard.down("Alt");
  await until(page, () => document.querySelectorAll("[data-ask]").length > 8);
  const still = await page.evaluate((nm) => { const row = [...document.querySelectorAll("#bdBody .lx-tb .lx-tr")].find((r) => r.textContent.includes(nm)), n = row && row.querySelector('[data-k="chg"]'), r = n && n.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, B.U.t[1]);
  if (still) await page.mouse.click(still[0], still[1]);
  await page.keyboard.up("Alt");
  await until(page, () => document.querySelector("#fxPop:popover-open .qd-s"));
  const same = await page.evaluate(() => document.getElementById("fxPop").innerText);
  t.ok(/(^|\n)Above \d+% of \d+ names at the [A-Z][a-z]{2} \d+ close\./.test(same), "and is not said twice when it is the same figure (" + JSON.stringify([still, night, same]) + ")");
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector("#fxPop:popover-open"));
  await page.locator("#bdBody .lx-tb .lx-tr a[href]").first().focus();
  await page.keyboard.press("?");
  await until(page, () => document.querySelector("#fxPop:popover-open .qd"));
  const others = await page.evaluate(() => document.querySelectorAll("#fxPop .qd-o button").length);
  t.ok(others >= 3, "with its other figures one press away (" + others + ")");
  const title = await page.evaluate(() => document.querySelector("#fxPop .ui-lead").textContent);
  await page.locator("#fxPop .qd-o button[aria-pressed=false]").first().click();
  t.ok(await until(page, (was) => { const n = document.querySelector("#fxPop .ui-lead"); return n && n.textContent !== was; }, title), "each explained in turn");
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector("#fxPop:popover-open"));
  t.ok(await until(page, (h) => document.activeElement && document.activeElement.getAttribute("href") === h, held), "and Escape gives the focus back to the row (" + (await page.evaluate(() => document.activeElement && document.activeElement.outerHTML.slice(0, 120))) + ")");
  t.eq(errors, [], "no error");
  await close();
}

async function press(browser, S, t) {
  const { ctx, page, errors, close } = await B.open(browser, S, { width: 390, height: 844 });
  await page.locator('#bdBody .lx-tc[data-k="s"]').first().waitFor();
  await page.waitForFunction(() => window.FlowsUI.define || window.FlowsUI.bar || true);
  await page.evaluate(() => window.FlowsUI.shell.openPalette());
  await opened(page);
  await page.locator("#fxPalX").click();
  await until(page, () => window.FlowsUI.define);
  await linked(page, "s");
  const at = await page.evaluate(() => { const n = [...document.querySelectorAll('#bdBody .lx-tc[data-k="s"]')].find((x) => { const r = x.getBoundingClientRect(); return /\d/.test(x.textContent) && r.width > 0 && r.top > 80 && r.bottom < 760; }), r = n.getBoundingClientRect(); window.__cell = n; return [r.left + r.width / 2, r.top + r.height / 2]; });
  const cdp = await ctx.newCDPSession(page), touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  await touch("touchStart", [{ x: at[0], y: at[1] }]);
  await page.waitForTimeout(700);
  await touch("touchEnd", []);
  t.ok(await until(page, () => document.querySelector("#fxPop:popover-open .qd")), "ON A PHONE a long press explains the figure under the finger");
  await page.evaluate(() => window.__cell.querySelector("a").click()).catch(() => null);
  await page.waitForTimeout(300);
  t.eq(new URL(page.url()).pathname, "/flows/long/", "and letting go does not follow the link it stands in, in a browser that sends the click as well");
  await shot(page, "phone-explained");
  const f = await page.evaluate(() => { const r = document.getElementById("fxPop").getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth + 0.5, r.bottom <= innerHeight + 0.5, [...document.querySelectorAll("#fxPop button")].filter((b) => b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 23.5).length]; });
  t.eq(f, [true, true, true, 0], "inside the screen, with buttons large enough to touch");
  t.eq(errors, [], "no error");
  await close();
}

async function inside(browser, S, t) {
  reply(S, "vol");
  const { page, close } = await B.open(browser, S);
  await askFor(page, "is " + A + " vol rich");
  await until(page, () => window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats().state === "done");
  const at = await page.evaluate(() => { const r = document.querySelector("#fxPalA .qb-vf dd b").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.keyboard.down("Alt");
  await until(page, () => window.FlowsUI.define);
  await page.mouse.click(at[0], at[1]);
  await page.keyboard.up("Alt");
  t.ok(await until(page, () => document.querySelector("#fxPop:popover-open .qd")), "A FIGURE IN AN ANSWER is explained the same way");
  t.ok((await page.evaluate(() => document.getElementById("fxPop").innerText)).includes(DEFS.iv30.what), "as what it is");
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector("#fxPop:popover-open"));
  t.eq(await page.evaluate(() => document.getElementById("fxPal").open), true, "and Escape closes the explanation, not the answer");
  await close();
}

const EXPLAIN = [["light", light], ["press", press], ["inside", inside], ["kinds on a phone", (b, S, t) => kinds(b, S, t, { width: 390, height: 844, list: [["flagged", "moves"], ["odds", "compare"], ["name", "gamma"], ["ledger", "reports"], ["tide", "sectors"]] })]];

const pair = (...list) => (b, S, t) => kinds(b, S, t, { list: [list] });
const PLANTS = [
  ["the second line of the question before", late, { "flows-bar-ask.js": [["lead: [], second: null, row });", "lead: [], row });"]] }],
  ["the second line in the voice of the first", steps, { "flows-bar-ask.js": [["h(\"p\", { class: \"is-next\" }", "h(\"p\", null"]] }],
  ["the second line kept until the answer closes", steps, { "flows-bar-ask.js": [["speak(headline(), S.second); }", "speak(headline()); }"]] }],
  ["an instrument without its figures", pair("name", "vol"), { "flows-bar-ask.js": [["figs.length ? h(\"dl\", { class: \"qb-vf\" }, figs) : null", "null"]] }],
  ["a sheet that snaps to its new size", grown, { "flows-bar-ask.js": [["    if (from) grow(from);\n", ""]] }],
  ["an opener that shrinks behind its own sheet", grown, { "flows-bar-ask.css": [[".qb-ans[hidden], .qb[data-mode=\"find\"] .qb-ans { display: none; }", ".qb-ans[hidden], .qb[data-mode=\"find\"] .qb-ans { display: none; }\n.flows-body:has(.qb[data-mode=\"answer\"]) #fxSearch { scale: 0.9; }"]] }],
  ["a way on that leads home", pair("name", "vol"), { "flows-bar-ask.js": [["codes.find((x) => x.code === code)", "codes.find((x) => x.code === \"HOME\")"]] }],
  ["two lists one under the other on a desk", pair("rank", "board"), { "flows-bar-ask.css": [["grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(min-content, 1fr);", "grid-template-columns: minmax(0, 860px); grid-auto-rows: minmax(min-content, 1fr);"]] }],
  ["the stream read whole before anything is drawn", steps, { "flows-bar-ask.js": [["for (const l of cut) if (l.trim()) take(JSON.parse(l));\n      if (done) return;", "held.push(...cut.filter((l) => l.trim()));\n      if (done) { for (const l of held) take(JSON.parse(l)); return; }"], ["let rest = \"\";\n    for (;;) {", "let rest = \"\"; const held = [];\n    for (;;) {"]] }],
  ["lines passed without the fixture check", guarded, { "flows-ui.js": [["if (byLine(r)) return FIXTURE.host || !r.ok ? r : sifted(r);", "if (byLine(r)) return r;"]] }],
  ["the names written as markup", hostile, { "flows-bar.js": [["h(\"span\", { class: \"qb-s\" }, r.nm || (r.open ? \"Open this name\" : \"\"))", "(() => { const n = h(\"span\", { class: \"qb-s\" }); n.innerHTML = r.nm || \"\"; return n; })()"]] }],
  ["the field on top on a phone", phone, { "flows.css": [["  .flows-body dialog.ui-pal.qb[open] { flex-direction: column-reverse; }", ""]] }],
  ["a press lost before the files land", hasty, { "flows-bar.js": [["if (sent && typed) onKey(sent);", ""]] }],
  ["a box that jumps when its files land", cold, { "flows-bar.css": [[".qb-send { display: none; }", ".qb-send { display: none; } .flows-body dialog.ui-pal.qb { height: 560px; }"]] }],
  ["the closing key that loses the answer", onward, { "flows-bar.js": [["const returned = () => S.mode === \"find\"", "const returned = () => S.mode === \"never\""]] }],
  ["a silence said as often as it was met", steps, { "flows-bar-ask.js": [["if (x && x.say && !S.quiet.includes(x.say)) S.quiet.push(x.say);", "if (x && x.say) S.quiet.push(x.say);"], ["quiet = [...new Set(S.quiet)].filter(", "quiet = S.quiet.filter("]] }],
  ["the figure printed twice", (b, S, t) => led(b, S, t, { sizes: [[1440, 900]], sets: ["odds"] }), { "flows-bar-views.js": [["i !== skip && (!only", "i >= 0 && (!only"]] }],
  ["the size of a move left out of its column", (b, S, t) => led(b, S, t, { sizes: [[1440, 900]], sets: ["move"] }), { "flows-bar-views.js": [["bare = (x) => x.replace(/^\\u00b1/, \"\")", "bare = (x) => x"]] }],
  ["a large figure the sentence does not say", (b, S, t) => led(b, S, t, { sizes: [[1440, 900]], sets: ["odds"] }), { "flows-bar-views.js": [["const quoted = (line, said) => new RegExp(", "const quoted = (line, said) => !new RegExp("]] }],
  ["one name's figure over the other", (b, S, t) => led(b, S, t, { sizes: [[1440, 900]], sets: ["compare"] }), { "flows-bar-views.js": [["const said = say(r.unit, r.v[i], r), to", "const said = say(r.unit, r.v[1 - i], r), to"]] }],
  ["the second name over the first one's figure", (b, S, t) => led(b, S, t, { sizes: [[1440, 900]], sets: ["rank"] }), { "flows-bar-views.js": [["h(\"small\", null, r[0]), h(\"b\"", "h(\"small\", null, list(v.rows)[1][0]), h(\"b\""]] }],
  ["a comparison whose cards repeat its table", (b, S, t) => led(b, S, t, { sizes: [[1440, 900]], sets: ["compare"] }), { "flows-bar-ask.js": [["first === \"compare\" ? BESIDE : null", "first === \"compare\" ? null : null"]] }],
  ["three left edges in one column", (b, S, t) => led(b, S, t, { sizes: [[1440, 900]], sets: ["odds"] }), { "flows-bar.css": [["padding: 8px var(--sp-6) 8px 60px;", "padding: 8px var(--sp-6) 8px 48px;"]] }],
  ["a tall screen with its facts folded", (b, S, t) => led(b, S, t, { sizes: [[2560, 1440]], sets: ["odds"] }), { "flows-bar-ask.js": [["facts.length > 0 && TALL.matches", "facts.length < 0 && TALL.matches"]] }],
  ["a minus left alone at the end of its line", four, { "flows-bar-ask.js": [["kept.map((x) => h(\"p\", null, whole(x)))", "kept.map((x) => h(\"p\", null, x))"]] }],
  ["rows counted by the height of a smaller screen", four, { "flows-bar-views.js": [["parseFloat(getComputedStyle(host).getPropertyValue(\"--qv-h\")) || ", ""]] }],
  ["the follow-up sent without being asked", light, { "flows-bar-define.js": [["UI.shell.openPalette(q); }", "UI.shell.openPalette(q); window.FlowsUI.bar.ask(q); }"]] }],
  ["the row's link followed when a figure is asked about", light, { "flows-bar.js": [["const [x, y, n] = [e.clientX, e.clientY, e.target];\n      e.preventDefault();\n      e.stopPropagation();", "const [x, y, n] = [e.clientX, e.clientY, e.target];"]] }],
  ["the place among names turned round", light, { "flows-bar-define.js": [["among = p.pct + \"% of \"", "among = (100 - p.pct) + \"% of \""]] }],
  ["a live volatility given the close's share of its year", readings, { "flows-bar.js": [["[was ? F.pct(q.moved, 1) + \" at \" + F.day(S.session) : null, ", "[null, "]] }],
  ["a figure ranked by another day's reading", light, { "flows-bar-define.js": [["moved = day && p.said !== null && digits(printed(hit.el)) !== digits(p.said)", "moved = false"]] }],
  ["the long press that also opens the row", press, { "flows-bar.js": [["if (P.held) { e.preventDefault(); e.stopPropagation(); return; }", ""]] }],
];

const CASES = [["finder", FINDER], ["answer", ANSWER], ["explain", EXPLAIN], ["kinds", [["kinds", kinds], ["dated", dated], ["four", four], ["led", led]]]], half = Math.ceil(PLANTS.length / 2);
const want = PART === 0 ? CASES.flatMap((x) => x[1]) : PART <= CASES.length ? CASES[PART - 1][1] : [], planted = PART === 0 ? PLANTS : PART === 5 ? PLANTS.slice(0, half) : PART === 6 ? PLANTS.slice(half) : [];
const browser = await B.browserFor(), lost = [];
try {
  for (const [name, run] of want) {
    if (ONLY && !ONLY.test(name)) continue;
    const S = await B.serve(), t = bench(), from = Date.now();
    try { await run(browser, S, t); } catch (e) { t.fails.push(name + " stopped: " + String(e && e.message || e).split("\n").slice(0, 3).join(" ")); }
    if (S.broke) t.fails.push(name + ": the test server broke: " + S.broke.message);
    await S.close();
    console.log("  " + (t.fails.length ? "FAILED" : "passed") + "  " + name + "  " + ((Date.now() - from) / 1000).toFixed(1) + " s");
    for (const f of t.fails) lost.push(name + ": " + f);
  }
  {
    for (const [name, run, patch] of planted) {
      if (ONLY && !ONLY.test("plant") && !ONLY.test(name)) continue;
      const S = await B.serve({ patch }), t = bench(true);
      S.wait = 10000;
      try { await run(browser, S, t); } catch (e) { if (!t.fails.length) t.fails.push("stopped: " + e.message); }
      for (const c of browser.contexts()) await c.close();
      if (S.broke) lost.push("the planted build did not apply: " + name + ": " + S.broke.message);
      if (!t.fails.length) lost.push("PLANTED WRONG BUILD NOT CAUGHT: " + name);
      checks++;
      await S.close();
      console.log("  planted: " + name + " -> " + (t.fails[0] || "not caught").slice(0, 160));
    }
  }
} finally {
  await browser.close();
}
for (const n of note) console.log("  " + n);
if (lost.length) { console.error(lost.join("\n")); process.exit(1); }
console.log(`\u2713 flows-bar-render: ${checks} checks`);
