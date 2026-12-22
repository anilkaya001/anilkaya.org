import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import { smileGate, openingExpiry } from "../shared/flows-gate.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { launch } from "./lib/browser.mjs";
import { cardX as fixtureCardX } from "./dossier-fixtures.mjs";
import { surfaceCard } from "./lib/surface-card.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const clone = (x) => JSON.parse(JSON.stringify(x));
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };

const EMIT = nightlyEmit();
const BASE = surfaceCard(JSON.parse(fs.readFileSync(path.join(EMIT, "-card-AAPL.json"), "utf8")));
BASE.engine.structures = [];
BASE.engine.pLaw = null;
const T = BASE.ticker;
const X = fixtureCardX(T);
const HTML = FLOWS_PAGES.tickerPage({ username: "u", scenes: true });
const DAYS = BASE.engine.expiries.map((e) => e.expiry);
const byDay = (card, d) => card.engine.expiries.find((e) => e.expiry === d);

function gated() {
  const c = clone(BASE);
  byDay(c, "2026-08-31").smile.params.sigma = 0.005;
  byDay(c, "2026-09-11").smile.n = 5;
  byDay(c, "2026-09-18").smile.rmseIvPts = 3.4;
  return c;
}
function stuck() {
  const c = gated();
  byDay(c, "2026-09-25").smile.params.sigma = 0.005;
  return c;
}
const START = "2026-08-24T13:31:00.000Z", END = "2026-08-24T20:00:00.000Z";
function clocked(card, withEnd) {
  const c = clone(card);
  const series = Array.from({ length: 78 }, (_, i) => [i * 10, i * 1000 - 20000]);
  c.panels.path = { status: "ok", series, netDelta: 770, netPremium: 57000, minutes: 160, startedAt: START, netDeltaUnit: "delta-weighted contracts, side-signed", netPremiumUnit: "US dollars, net premium, side-signed" };
  if (withEnd) c.panels.path.endedAt = END;
  return c;
}

const gammaCol = (card, d) => {
  const s = card.panels && card.panels.surface, cells = s && ((s.oi && Array.isArray(s.oi.gamma) && s.oi.gamma) || (Array.isArray(s.grid) && s.grid));
  const j = s && Array.isArray(s.expiries) ? s.expiries.map((x) => String(x).slice(0, 10)).indexOf(d) : -1;
  return j < 0 || !cells ? null : cells.map((row) => (row ? row[j] : null));
};
const expect = (card) => {
  const rows = card.engine.expiries.map((e) => ({ expiry: e.expiry, dte: e.dte, state: smileGate(e.smile).state, sound: smileGate(e.smile).sound, gamma: gammaCol(card, e.expiry.slice(0, 10)) }));
  return { rows, open: openingExpiry(rows).expiry };
};
eq(expect(BASE).rows.map((r) => r.state), ["sound", "sound", "sound", "flat", "flat", "sound", "sound", "sound"], "the synthetic card's fits pass the gate, its flat expiries apart");
eq(expect(gated()).rows.map((r) => r.state), ["sound", "sound", "bound", "flat", "flat", "thin", "loose", "sound"], "and the gated copy carries one of each failed state");
eq([expect(BASE).open, expect(gated()).open, expect(stuck()).open], ["2026-08-31", "2026-09-25", "2026-08-31"], "the leaf opens the three cards on the seven-day curve, the next sound one, and the seven-day expiry again");

const browser = await launch();
async function boot(card, o = {}) {
  const ctx = await browser.newContext({ viewport: o.vp || { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.__errors = [];
  page.on("pageerror", (e) => page.__errors.push(String(e)));
  const neuron = { status: "ok", scope: T, summary: "Pinned near the spot.", ideas: [], tier: "priced", code: null, why: null, read: o.read || { status: "generating", sections: {}, version: 1, ticker: T } };
  const api = { card, summary: neuron, "card-x": o.cardX || X, hist: { status: "pending" }, tape: { status: "pending" }, meta: { status: "pending" }, events: { status: "pending", rows: [] },
    now: { serverNow: Date.parse(card.generatedAt || "2026-08-24T22:00:00Z"), phase: { phase: "closed", session: card.sessionDate, trading: false, endsAt: null }, keys: {} } };
  const mutate = o.mutate || {};
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (mutate[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: mutate[u.pathname](fs.readFileSync(f, "utf8")) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/flows/")) {
      const key = u.pathname.slice("/api/flows/".length);
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(api[key] === undefined ? { status: "pending" } : api[key]) });
    }
    if (u.pathname.startsWith("/flows/ticker")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.goto("https://example.test/flows/ticker/?t=" + T);
  await page.waitForFunction(() => { const s = document.getElementById("ftStatus"); return s && s.textContent !== "Loading the name…"; }, null, { timeout: 15000 });
  await page.waitForSelector(".ftg-svg", { timeout: 10000 });
  await page.waitForTimeout(300);
  return page;
}

const facts = (page, card) => page.evaluate(({ card }) => {
  const G = window.FlowsUI.tickerGlance.model, q = window.FlowsQuant;
  const xp = G.expiries(card, q);
  const svg = document.querySelector(".ftg-svg");
  const num = (n, k) => +n.getAttribute(k);
  const line = svg.querySelector("line.ftg-nf");
  const tags = [...svg.querySelectorAll("text.ftg-nf-t")].map((n) => { const b = n.getBBox(); return { t: n.textContent, x0: b.x, x1: b.x + b.width }; });
  const flow = document.querySelector('.ftg-card[data-card="flow"]');
  return {
    rows: xp.rows.map((r) => ({ e: r.expiry, state: r.state, label: r.label, gate: r.gate, sound: r.sound, held: r.held, why: r.heldWhy, slice: !!r.slice, quotes: r.quotes.length, rr: r.eng && r.eng.rr25, sk: !!G.skew(r, q) })),
    open: G.defaultExpiry(xp.rows),
    picked: (svg.querySelector('.ftg-xt[aria-checked="true"]') || { dataset: {} }).dataset.expiry || null,
    curve: svg.querySelectorAll("polyline.ftg-sm").length,
    d25: svg.querySelectorAll("circle[data-delta]").length,
    dots: svg.querySelectorAll("circle.ftg-qd").length,
    atm: line ? num(line, "x1") : null,
    tags,
    heads: [...svg.querySelectorAll("text.ftg-rh")].map((n) => n.textContent),
    title: (() => { const n = [...svg.querySelectorAll("text.ftg-rh")].pop(); const t = n && n.querySelector("title"); return t ? t.textContent : null; })(),
    desc: document.getElementById(svg.getAttribute("aria-describedby")).textContent,
    flowLabels: flow ? [...flow.querySelectorAll("text.ftg-ct")].map((n) => n.textContent) : null,
    ticks: [...svg.querySelectorAll('.ftg-xt[role="radio"]')].map((n) => [n.dataset.expiry, n.getAttribute("aria-label")]),
    errors: [],
  };
}, { card });

async function lower(page) {
  await page.locator(".ft-dock-a").click();
  await page.waitForSelector("#m-vol:not([data-wait])", { timeout: 10000 });
  await page.waitForTimeout(250);
  return page.evaluate(async () => {
    const seg = (root) => [...root.querySelectorAll('[role="radio"], [role="tab"], .ui-seg button, .ui-seg-b')].map((b) => b.textContent.trim());
    const worlds = document.getElementById("m-worlds"), vol = document.getElementById("m-vol"), flow = document.getElementById("m-flow");
    const out = { worlds: worlds ? { seg: seg(worlds), text: worlds.textContent.slice(0, 400) } : null, vol: null, flow: null };
    if (vol) {
      const b = [...vol.querySelectorAll("button")].find((x) => x.textContent.trim() === "Smile");
      if (b) { b.click(); await new Promise((r) => setTimeout(r, 200)); }
      out.vol = { seg: seg(vol), keys: [...vol.querySelectorAll(".ui-key")].map((k) => k.textContent.trim()) };
    }
    if (flow) out.flow = { seg: seg(flow), text: flow.textContent.slice(0, 300) };
    return out;
  });
}

const SOUND = (card) => expect(card).rows.filter((r) => r.sound).map((r) => r.dte + "d");
const DRAWABLE = (card) => expect(card).rows.filter((r) => r.sound || r.state === "flat").map((r) => r.dte + "d");
const TRT = (iso) => { const d = new Date(Date.parse(iso) + 3 * 3600000); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };

async function judge(o = {}) {
  const out = [];
  const say = (c, m) => { if (!c) out.push(m); };
  const G = gated(), K = stuck();
  {
    const page = await boot(clocked(G, false), o);
    const f = await facts(page, G);
    const want = expect(G);
    say(JSON.stringify(f.rows.filter((r) => r.gate !== null).map((r) => r.gate)) === JSON.stringify(want.rows.map((r) => r.state)), "the page's verdict per expiry is the leaf's: " + f.rows.map((r) => r.gate).join(","));
    const held = f.rows.filter((r) => r.gate && r.gate !== "sound");
    say(held.length === 5 && held.every((r) => r.state === "none" && !r.slice && !r.sk), "a curve that failed the gate is never drawn, and no 25-delta figure is read off it");
    say(JSON.stringify(held.map((r) => r.label)) === JSON.stringify(["KINKED FIT", "NO FIT", "NO FIT", "FEW QUOTES", "LOOSE FIT"]), "each withheld expiry is named for its reason: " + held.map((r) => r.label).join(" | "));
    say(held.every((r) => typeof r.why === "string" && r.why.length > 12), "and carries the leaf's sentence");
    say(f.rows.filter((r) => r.gate === "sound").every((r) => r.state !== "none" && r.slice && r.sk), "a sound curve is drawn as before");
    say(f.open === want.open && f.open === "2026-09-25", "the page opens on the nearest sound curve inside the window (" + f.open + ")");
    const tickOf = Object.fromEntries(f.ticks);
    say(f.ticks.length >= 5 && f.ticks.every(([, t]) => /^Expiry [A-Z][a-z]{2} \d{1,2}, \d+ days?, (fitted|kinked fit|no fit|few quotes|loose fit)$/.test(t)), "every expiry tick is named by its date, its days and a fit word, never a fitting method: " + JSON.stringify(f.ticks.map((t) => t[1])));
    say(f.rows.filter((r) => tickOf[r.e]).every((r) => r.gate === "sound" ? /, fitted$/.test(tickOf[r.e]) : r.gate ? tickOf[r.e].endsWith(", " + r.label.toLowerCase()) : true) && f.rows.filter((r) => tickOf[r.e] && r.gate === "sound").length >= 2, "a sound row is said to be fitted and a withheld one by its reason, as the volatility map's table says them");
    say(/days, fitted\./.test(f.desc), "the chart's description says the opening expiry is fitted, with no method token: " + f.desc.slice(0, 200));
    say(!/essvi|svi|mixture/i.test(f.desc), "and names no fitting method");
    say(f.heads.join("|") === "Gamma · Sep 25|Smile · Sep 25" && f.curve === 1 && f.d25 === 2 && f.tags.length === 0, "and draws that curve with its 25-delta markers: " + f.heads.join("|"));
    say(JSON.stringify(f.flowLabels) === JSON.stringify([TRT(START)]), "WITH NO END ON THE CARD THE FLOW CARD NAMES ONLY ITS START: " + JSON.stringify(f.flowLabels));
    const lw = await lower(page);
    say(lw.worlds && JSON.stringify(lw.worlds.seg) === JSON.stringify(DRAWABLE(G).slice(0, 5)) && !lw.worlds.seg.some((d) => ["7d", "18d", "25d"].includes(d)), "Two worlds offers no expiry whose curve failed the gate: " + (lw.worlds && lw.worlds.seg.join(",")));
    say(lw.vol && lw.vol.keys.length > 0 && lw.vol.keys.every((k) => SOUND(G).includes(k)), "the Smile view draws sound curves only: " + (lw.vol && lw.vol.keys.join(",")));
    say(lw.flow && lw.flow.text.includes(TRT(START)) && !lw.flow.text.includes(TRT(new Date(Date.parse(START) + 160 * 60000).toISOString())), "the flow path prints its start and never the start plus the active minutes");
    say(page.__errors.length === 0, "no page error: " + page.__errors[0]);
    await page.context().close();
  }
  {
    const page = await boot(clocked(K, true), o);
    const f = await facts(page, K);
    say(f.open === "2026-08-31", "with no sound curve in the window the page opens where it always did, on the first expiry at seven days (" + f.open + ")");
    say(f.curve === 0 && f.d25 === 0, "and draws no curve and no 25-delta marker there");
    say(f.atm !== null && f.tags.length >= 1 && /^ATM \d/.test(f.tags[0].t), "the at-the-money level stands alone: " + JSON.stringify(f.tags.map((t) => t.t)));
    say(f.tags.every((t) => t.x1 <= f.atm - 2 || t.x0 >= f.atm + 2), "and its label never crosses its own line");
    say(/bends more sharply than its quotes can show/.test(f.desc), "the chart's description says why in the leaf's words");
    const row = f.rows.find((r) => r.e === "2026-08-31");
    say((row.quotes > 0) === (f.heads[1].startsWith("Quotes")) && (row.quotes > 0 ? f.dots > 0 : true), "the column is named for what it holds: " + f.heads[1]);
    say(JSON.stringify(f.flowLabels) === JSON.stringify([TRT(START), TRT(END) + " TRT"]), "WITH BOTH ENDS THE FLOW CARD NAMES BOTH, in TRT: " + JSON.stringify(f.flowLabels));
    const lw = await lower(page);
    say(lw.flow && lw.flow.text.includes(TRT(END)), "and the flow path's axis ends at the last print");
    say(lw.vol && lw.vol.keys.every((k) => SOUND(K).includes(k)), "the Smile view still draws sound curves only: " + (lw.vol && lw.vol.keys.join(",")));
    await page.context().close();
  }
  return out;
}

eq(await judge(), [], "the gated page passes every check the planted builds must fail");

{
  const page = await boot(clocked(stuck(), false), { vp: { width: 390, height: 844 } });
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, mini: [...document.querySelectorAll(".ftg-msvg text.ftg-cap")].map((n) => n.textContent) }));
  ok(m.sw <= m.vw + 1, "no sideways scroll on a phone with a withheld curve (" + m.sw + " of " + m.vw + ")");
  ok(m.mini.some((t) => /kinked fit$/.test(t)), "and the phone's smile title names the reason: " + JSON.stringify(m.mini));
  await page.context().close();
}

const cite = (id, label, display) => ({ id, label, display, asOf: "2026-08-24T20:00:00.000Z", kind: id.split(".")[0], grade: 3 });
const READ = { version: 1, status: "ready", ticker: T, generated: true, label: "Model wording", asOf: "2026-08-24T20:00:00.000Z", provenance: "x", coverage: { ok: 9, partial: 2, withheld: 0, pending: 1 }, tags: [], refused: [],
  sections: { identity: null, now: { text: "The report is close.", cites: [cite("events.sessions", "Sessions until that report", "4 sessions")] },
    drivers: [{ text: "The report is dated.", cites: [cite("events.next", "Next earnings report", "Aug 28")] }, { text: "A move is priced for it.", cites: [cite("earnings.next.priced", "Move the options price for the next report", "7.00%")] }],
    tensions: [], unknown: [], watch: [] } };
function reporting(sessions) {
  const c = clone(BASE);
  const d = new Date(Date.parse(c.sessionDate + "T12:00:00Z"));
  for (let k = 0; k < sessions;) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6 !== 0) k++; }
  c.gate = { ...(c.gate || {}), earnings: d.toISOString().slice(0, 10) };
  return { card: c, day: d.toISOString().slice(0, 10) };
}
async function marks(o = {}) {
  const out = [];
  for (const sessions of [3, 16]) {
    const { card, day } = reporting(sessions);
    const x = clone(X);
    x.earnings = { ...(x.earnings || {}), status: (x.earnings && x.earnings.status) || "ok", next: { d: day, sessions, when: "postmarket", confirmed: true } };
    const page = await boot(card, { ...o, read: READ, cardX: x });
    const g = await page.evaluate(() => {
      const svg = document.querySelector(".ftg-svg");
      const box = (n) => { const b = n.getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height]; };
      const label = svg.querySelector('[data-layer="event"] text.ftg-ev-tx');
      const line = svg.querySelector("line.ftg-ev");
      return { label: label ? box(label) : null, anchor: label ? label.getAttribute("text-anchor") : null, ex: line ? +line.getAttribute("x1") : null,
        marks: [...svg.querySelectorAll('g.ftg-mk[data-mark]')].map((m) => ({ id: m.dataset.mark, c: box(m.querySelector("circle.ftg-mk-c")) })) };
    });
    const hit = (a, b) => a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5;
    const onEvent = g.marks.filter((m) => Math.abs((m.c[1] + m.c[3]) / 2 - (g.label ? g.label[1] : -99)) < 24 && g.ex !== null && Math.abs((m.c[0] + m.c[2]) / 2 - g.ex) < 80);
    if (!g.label || !onEvent.length) out.push("the report " + sessions + " sessions out draws its label and its claim markers (" + JSON.stringify(g) + ")");
    else if (onEvent.some((m) => hit(m.c, g.label))) out.push("a claim marker sits on the report label when the report is " + sessions + " sessions out (label anchored " + g.anchor + ")");
    out.anchors = (out.anchors || []).concat(g.anchor);
    await page.context().close();
  }
  return out;
}
{
  const got = await marks();
  eq([...got], [], "claim markers stand clear of the report label");
  ok(got.anchors.includes("end"), "with the label on the side the markers used to stack on: " + got.anchors.join(","));
}

async function legendFailures(o = {}) {
  const out = [];
  for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const page = await boot(BASE, { ...o, vp, read: READ, cardX: X });
    const g = await page.evaluate(() => ({
      keys: [...document.querySelectorAll(".ftg-legend .ftg-key")].map((k) => k.textContent.trim()),
      long: document.querySelectorAll(".ftg-legend rect.ftg-gl").length,
      short: document.querySelectorAll(".ftg-legend rect.ftg-gs-sw").length,
      strip: document.querySelectorAll(".ftg-mini .ftg-gl, .ftg-mini .ftg-gs").length,
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    const tag = vp.width + " px: ";
    if (vp.width < 600 && g.strip === 0) out.push(tag + "the stacked chart draws no gamma strip, so there is nothing for the legend to name");
    if (g.keys.filter((k) => k === "Long/short γ").length !== 1) out.push(tag + "the legend names the long and short gamma once (" + g.keys.join(" | ") + ")");
    if (g.long !== 1 || g.short !== 1) out.push(tag + "the legend carries one long and one short swatch (" + g.long + ", " + g.short + ")");
    if (g.keys.includes("Dealer γ")) out.push(tag + "the old legend word is gone");
    if (g.over > 0) out.push(tag + "the page scrolls sideways by " + g.over + " px");
    await page.context().close();
  }
  return out;
}
eq(await legendFailures(), [], "the gamma legend names its long and short swatches on the stacked chart as on the wide one");

const GL = "/assets/js/flows-ticker-glance.js", TK = "/assets/js/flows-ticker.js", VOL = "/assets/js/flows-ticker-vol.js";
const PLANTS = [
  ["a curve that failed the gate is drawn", GL, (s) => s.replace("const held = gate && !gate.sound ? HELD[gate.state] || HELD.none : null;", "const held = null;")],
  ["every withheld curve is called no fit", GL, (s) => s.replace("const held = gate && !gate.sound ? HELD[gate.state] || HELD.none : null;", "const held = gate && !gate.sound ? HELD.none : null;")],
  ["the page opens on the first expiry at seven days whatever its curve", GL, (s) => s.replace("const r = q && typeof q.openingExpiry === \"function\" ? q.openingExpiry(rows) : rows.find((x) => x.dte >= 7) || rows[rows.length - 1];", "const r = rows.find((x) => x.dte >= 7) || rows[rows.length - 1];")],
  ["the row does not tell the leaf which curves are sound", GL, (s) => s.replace("sound: !!(gate && gate.sound), held:", "sound: true, held:")],
  ["the flow card invents its end from the active minutes", GL, (s) => s.replace("t1: ck.end === null ? null : F.time(ck.end), net: num(path.netPremium)", "t1: F.time((ck.end === null ? ck.start + 60000 * path.minutes : ck.end)), net: num(path.netPremium)")],
  ["the flow card drops the end it was given", GL, (s) => s.replace("t1: ck.end === null ? null : F.time(ck.end), net: num(path.netPremium)", "t1: null, net: num(path.netPremium)")],
  ["an expiry tick named by its fitting method", GL, (s) => s.replace('"aria-label": "Expiry " + F.day(e.r.expiry) + ", " + e.r.dte + " days, " + fitSaid(e.r) }, G.ticks);', '"aria-label": "Expiry " + F.day(e.r.expiry) + ", " + e.r.dte + " days, " + e.r.label.toLowerCase() }, G.ticks);')],
  ["the rail described by its fitting method", GL, (s) => s.replace('row.dte + " days, " + fitSaid(row) + "."]', 'row.dte + " days, " + row.label.toLowerCase() + "."]')],
  ["the held label is drawn across its line", GL, (s) => s.replace("const tx = start ? Math.min(ax + 4, R.s1 - wd) : Math.max(ax - 4, R.s0 + wd);", "const tx = start ? ax - wd / 2 : ax + wd / 2;")],
  ["the description keeps the old sentence for a withheld curve", GL, (s) => s.replace("(row.heldWhy || \"No curve was fitted at this expiry.\")", "\"No fitted smile.\"")],
  ["Two worlds draws a density from a curve that failed", TK, (s) => s.replace("const drawable = (e) => { const g = curveOf(e); return g.sound || g.state === \"flat\"; };", "const drawable = () => true;")],
  ["the Smile view draws curves that failed", VOL, (s) => s.replace("const ex = eng.expiries.filter((e) => e.smile && e.forward && curveOf(e).sound);", "const ex = eng.expiries.filter((e) => e.smile && e.forward);")],
  ["the flow path steps the start by the active minutes", TK, (s) => s.replace("const t = ck.at(i, ser.length); return t !== null ? F.time(t, false)", "const t = ck.at(i, ser.length); return t !== null ? F.time(t, false) : ck.start !== null ? F.time(ck.start + (i + 1) * (P.minutes / ser.length) * 60000, false)")],
];
for (const [name, file, fn] of PLANTS) {
  const src = fs.readFileSync(path.join(ROOT, file.slice(1)), "utf8");
  ok(fn(src) !== src, `planted wrong build "${name}" changes the module`);
  const failed = await judge({ mutate: { [file]: fn } });
  ok(failed.length > 0, `planted wrong build "${name}" is caught (${failed[0] || "NOT CAUGHT"})`);
}
{
  const fn = (s) => s.replace("((L.rail || L.stack) && m.xp.basis)) add(", "(L.rail && m.xp.basis)) add(");
  const src = fs.readFileSync(path.join(ROOT, GL.slice(1)), "utf8");
  ok(fn(src) !== src, "planted wrong build \"the stacked chart's legend left out\" changes the module");
  const failed = await legendFailures({ mutate: { [GL]: fn } });
  ok(failed.length > 0, `planted wrong build "the stacked chart's legend left out" is caught (${failed[0] || "NOT CAUGHT"})`);
}
{
  const fn = (s) => s.replace("const away = layerName === \"event\" && evLeft;", "const away = false;");
  const src = fs.readFileSync(path.join(ROOT, GL.slice(1)), "utf8");
  ok(fn(src) !== src, "planted wrong build \"claim markers stack over the report label\" changes the module");
  const failed = await marks({ mutate: { [GL]: fn } });
  ok(failed.length > 0, `planted wrong build "claim markers stack over the report label" is caught (${failed[0] || "NOT CAUGHT"})`);
}

await browser.close();
console.log(`flows-gate-render: ${checks} checks passed - a withheld curve is never drawn, the page opens on a sound one, the flow clock invents no end, and ${PLANTS.length} planted wrong builds`);
