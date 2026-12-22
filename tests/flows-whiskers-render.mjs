import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import { sliceFromSummary } from "../shared/flows-quant-card.js";
import { sliceVolK } from "../shared/flows-quant-smile.js";
import { packBands, readBands } from "../shared/flows-quant-bands.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { launch } from "./lib/browser.mjs";
import { cardX as fixtureCardX } from "./dossier-fixtures.mjs";
import { surfaceCard } from "./lib/surface-card.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ONLY = process.env.WHISKER_ONLY ? new RegExp(process.env.WHISKER_ONLY) : null, SHOTS = process.env.WHISKER_SHOTS || null;
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };

const BASE = surfaceCard(JSON.parse(fs.readFileSync(path.join(nightlyEmit(), "-card-AAPL.json"), "utf8")));
BASE.engine.structures = [];
BASE.engine.pLaw = null;
const T = BASE.ticker, S = BASE.engine.spot, X = fixtureCardX(T);
const OPEN = "2026-08-31", HELD = "2026-09-11", SPARE = "2026-09-25";
const day = (iso) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+iso.slice(5, 7) - 1] + " " + +iso.slice(8, 10);
const byDay = (card, d) => card.engine.expiries.find((e) => e.expiry === d);

function quoted(wings) {
  const card = JSON.parse(JSON.stringify(BASE));
  for (const e of card.engine.expiries) {
    if (wings && wings !== "fund" && e.expiry === OPEN) { const w = 0.16 * e.T, s = Math.sqrt(w); Object.assign(e.smile, { method: "svi", params: { a: 0.39 * w, b: 0.51 * s, rho: 0, m: 0, sigma: 1.2 * s }, atmIv: 0.4 }); }
    const slice = sliceFromSummary(e), sd = e.smile.atmIv * Math.sqrt(e.T), F = e.forward.F, crowd = wings === "crowd" && e.expiry === OPEN, fund = wings === "fund", n = fund ? 48 : crowd ? 36 : 24, points = [];
    for (let i = 0; i < n; i++) {
      const z = crowd ? -3.4 + 6.8 * i / (n - 1) : -2.2 + 4 * i / (n - 1), K = Math.round(F * Math.exp(z * sd) * 100) / 100, k = Math.log(K / F), iv = sliceVolK(slice, k), half = i === 9 || fund ? 0.0004 : (crowd ? 15 : wings && e.expiry === OPEN ? 5 : 1) * (0.006 + 0.004 * Math.abs(z)), off = i === 14 ? 3 * half : i % 2 ? 0.4 * half : -0.3 * half;
      points.push({ K, k, ivBid: iv + off - half, ivAsk: iv + off + half });
    }
    e.bands = packBands(points, sd, (p) => { const v = sliceVolK(slice, p.k); return v < p.ivBid || v > p.ivAsk; });
    Object.assign(e.smile, { twoSided: n, fitInTwoSided: Math.round(1e4 * points.filter((p) => { const v = sliceVolK(slice, p.k); return v >= p.ivBid && v <= p.ivAsk; }).length / n) / 1e4, kq: [points[0].k, points[n - 1].k] });
  }
  byDay(card, HELD).smile.n = 5;
  return card;
}
const CARD = quoted(false), WINGS = quoted(true), CROWD = quoted("crowd"), FUND = quoted("fund"), PLAIN = JSON.parse(JSON.stringify(BASE));
eq([byDay(CARD, OPEN).smile.fitInTwoSided, readBands(byDay(CARD, OPEN).bands).length], [0.9583, 24], "the synthetic card's opening expiry has twenty-three of its twenty-four quotes around the curve");
eq([byDay(FUND, OPEN).smile.fitInTwoSided, readBands(byDay(FUND, OPEN).bands).length], [0.9792, 32], "the synthetic index fund's has forty-seven of its forty-eight, each eight hundredths of a point wide, and carries thirty-two");

const HTML = FLOWS_PAGES.tickerPage({ username: "u", scenes: true });
const NEW = FLOWS_PAGES.designShell(FLOWS_PAGES.tickerPage({ username: "u", scenes: true, design: true, bars: true }), true);

const browser = await launch();
async function boot(card, o = {}) {
  const ctx = await browser.newContext({ viewport: o.vp || { width: 1440, height: 900 }, reducedMotion: "reduce", hasTouch: !!o.touch, isMobile: !!o.touch });
  const page = await ctx.newPage(), mutate = o.mutate || {};
  page.__errors = [];
  page.on("pageerror", (e) => page.__errors.push(String(e)));
  const api = { card, summary: { status: "ok", scope: T, summary: null, ideas: [], tier: "family", code: null, why: "x", read: { status: "generating", sections: {}, version: 1, ticker: T } }, "card-x": X, hist: { status: "pending" }, tape: { status: "pending" }, meta: { status: "pending" }, events: { status: "pending", rows: [] },
    now: { serverNow: Date.parse(card.generatedAt || "2026-08-24T22:00:00Z"), phase: { phase: "closed", session: card.sessionDate, trading: false, endsAt: null }, keys: {} } };
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (mutate[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: mutate[u.pathname](fs.readFileSync(f, "utf8")) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/flows/")) { const key = u.pathname.slice("/api/flows/".length); return route.fulfill({ contentType: "application/json", body: JSON.stringify(api[key] === undefined ? { status: "pending" } : api[key]) }); }
    if (u.pathname.startsWith("/flows/ticker")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: o.html || HTML });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.goto("https://example.test/flows/ticker/?t=" + T);
  await page.waitForFunction(() => { const s = document.getElementById("ftStatus"); return s && s.textContent !== "Loading the name…"; }, null, { timeout: 20000 });
  await page.waitForSelector(".ftg-svg", { timeout: 15000 });
  await page.waitForTimeout(400);
  return page;
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png") }); };

const smileFacts = (page, scope) => page.evaluate((scope) => {
  const root = document.querySelector(scope), svgs = root ? [root, ...root.querySelectorAll("svg")].filter((n) => n.tagName === "svg") : [], svg = svgs.find((n) => n.querySelector("path.ftg-wk, circle.ftg-qd, polyline.ftg-sm, .ftg-nf"));
  if (!svg) return null;
  const all = (q) => [...svg.querySelectorAll(q)], a = (n, k) => +n.getAttribute(k), box = (n) => { const b = n.getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height]; };
  const wk = svg.querySelector("path.ftg-wk"), wo = svg.querySelector("path.ftg-wo"), sm = svg.querySelector("polyline.ftg-sm") || svg.querySelector('path[stroke-width="1.5"]:not([class])'), said = svg.querySelector("text.ftg-in"), sig = svg.querySelector(".ftg-sig"), order = [...(sm ? sm.parentNode : svg).children];
  const beam = (n) => { const len = n.getTotalLength(); return Array.from({ length: 241 }, (v, i) => { const q = n.getPointAtLength(len * i / 240); return [q.x, q.y]; }); };
  const band = (n) => { if (n.tagName === "rect") return { x: a(n, "x"), y: a(n, "y"), w: a(n, "width"), h: a(n, "height") }; const [x, y, r, b] = /^M(\S+) (\S+)H(\S+)V([^HVMZ]+)/.exec(n.getAttribute("d")).slice(1).map(Number); return { x, y, w: r - x, h: b - y }; };
  return {
    label: svg.getAttribute("aria-label") || "",
    d: wk ? wk.getAttribute("d") : null, n: wk ? +wk.dataset.n : 0, width: wk ? getComputedStyle(wk).strokeWidth : null, paint: wk ? getComputedStyle(wk).stroke : null, under: wk && sm ? order.indexOf(wk) < order.indexOf(sm) : null,
    rings: wo ? [...wo.getAttribute("d").matchAll(/M(-?[\d.]+),(-?[\d.]+)a([\d.]+)/g)].map((m) => [+m[1] + +m[3], +m[2]]) : [], ringed: wo ? [getComputedStyle(wo).fill, getComputedStyle(wo).stroke, sm ? order.indexOf(wo) > order.indexOf(sm) : null] : null,
    dots: all("circle.ftg-qd").length, curve: !sm ? [] : sm.tagName === "path" ? beam(sm) : sm.getAttribute("points").trim().split(" ").map((p) => p.split(",").map(Number)),
    said: said ? [...said.querySelectorAll("tspan")].map((n) => n.textContent.trim()).join(" ") : null, title: said && said.querySelector("title") ? said.querySelector("title").textContent : null, saidBox: said ? box(said) : null, size: said ? parseFloat(getComputedStyle(said).fontSize) : null,
    pct: all("text").filter((n) => n !== said && /^\d+%$/.test(n.textContent)).map((n) => [parseInt(n.textContent, 10) / 100, a(n, "x"), a(n, "y")]), grid: all("path.ftg-grid").pop() ? all("path.ftg-grid").pop().getAttribute("d") : all("path.lx-hair").map((n) => n.getAttribute("d").replace(/M(\S+) (\S+)H/, "M$1,$2H")).join(""),
    price: all("text.ftg-tx").filter((n) => n.getAttribute("text-anchor") === "end" && /^\d+(\.\d+)?$/.test(n.textContent) && a(n, "x") < 60).map((n) => [+n.textContent, a(n, "y") - 3.5]),
    sig: sig ? band(sig) : null, heads: all("text.ftg-rh, text.ftg-cap").map((n) => n.childNodes[0].nodeValue), others: all("text").filter((n) => n !== said && n.textContent.trim()).map((n) => [n.childNodes[0].nodeValue, box(n)]),
    vb: [svg.viewBox.baseVal.width || a(svg, "width"), svg.viewBox.baseVal.height || a(svg, "height")],
    desc: svg.getAttribute("aria-describedby") ? document.getElementById(svg.getAttribute("aria-describedby")).textContent : "",
  };
}, scope);

const segs = (d, across) => [...d.matchAll(across === "H" ? /M(-?[\d.]+),(-?[\d.]+)H(-?[\d.]+)/g : /M(-?[\d.]+),(-?[\d.]+)V(-?[\d.]+)/g)].map((m) => (across === "H" ? { at: +m[2], p: +m[1], r: +m[3] } : { at: +m[1], p: +m[2], r: +m[3] }));
const line = ([[u0, x0], [u1, x1]]) => (u) => x0 + (u - u0) * (x1 - x0) / (u1 - u0);
const hit = (a, b) => a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5;
const onCurve = (f, b) => f.curve.some(([x, y], i) => { const [u, v] = f.curve[Math.max(0, i - 1)]; for (let j = 0; j <= 8; j++) { const px = u + (x - u) * j / 8, py = v + (y - v) * j / 8; if (px > b[0] - 2 && px < b[2] + 2 && py > b[1] && py < b[3]) return true; } return false; });
const onQuotes = (f, b, across) => segs(f.d || "", across).some((g) => (across === "H" ? hit([g.p, g.at - 0.75, g.r, g.at + 0.75], b) : hit([g.at - 0.75, Math.min(g.p, g.r), g.at + 0.75, Math.max(g.p, g.r)], b)));
const clearWords = (f, across) => !!f && !!f.saidBox && !onCurve(f, f.saidBox) && !onQuotes(f, f.saidBox, across) && f.others.every(([, b]) => !hit(b, f.saidBox)) && f.saidBox[0] >= 0 && f.saidBox[2] <= f.vb[0] && f.size >= 10.5;
const whereIs = (f) => JSON.stringify(f && [f.said, f.saidBox, f.saidBox && onCurve(f, f.saidBox) ? "on the curve" : "", f.saidBox && onQuotes(f, f.saidBox, "H") ? "on a quote" : "", f.saidBox ? f.others.filter(([, b]) => hit(b, f.saidBox)).map((v) => v[0]) : []]);

function axisOf(f, card, expiry, strikeAt, across) {
  const e = byDay(card, expiry), slice = sliceFromSummary(e), h = across === "H", sum = (a) => a.reduce((x, y) => x + y, 0);
  const pts = f.curve.map((p) => [sliceVolK(slice, Math.log(strikeAt(p[h ? 1 : 0]) / e.forward.F)), p[h ? 0 : 1]]), mv = sum(pts.map((p) => p[0])) / pts.length, mp = sum(pts.map((p) => p[1])) / pts.length;
  const slope = sum(pts.map((p) => (p[0] - mv) * (p[1] - mp))) / sum(pts.map((p) => (p[0] - mv) ** 2)), at = (v) => mp + slope * (v - mv);
  const lines = [...f.grid.matchAll(h ? /M(-?[\d.]+),/g : /M-?[\d.]+,(-?[\d.]+)H/g)].map((m) => +m[1]);
  return { at, back: (p) => mv + (p - mp) / slope, out: Math.max(...pts.map((p) => Math.abs(at(p[0]) - p[1]))), lost: f.pct.filter(([v, x, y]) => !lines.some((g) => Math.abs(g - at(v)) < 1 && Math.abs(g - (h ? x : y)) < (h ? 0.2 : 13))).map((p) => p[0]), named: f.pct.length };
}

function judgeSmile(say, f, card, expiry, where, { across, strike, strikeAt, lo, hi }) {
  const e = byDay(card, expiry), bands = readBands(e.bands).filter((b) => b.K >= lo && b.K <= hi), slice = sliceFromSummary(e), got = segs(f.d || "", across), ax = axisOf(f, card, expiry, strikeAt, across), vol = ax.at;
  const drawn = got.flatMap((g) => [g.p, g.r]).concat(f.curve.map((p) => p[across === "H" ? 0 : 1])).map(ax.back), axis = [Math.min(...drawn), Math.max(...drawn)];
  say(ax.out < 0.6 && ax.named >= 1 && ax.lost.length === 0, `${where}: THE CURVE DRAWN IS THE STORED ONE, on the axis its labels name (${ax.out.toFixed(2)} px out, ${ax.named} named, astray: ${ax.lost.join()})`);
  const seen = bands.filter((b) => vol(b.hi) !== vol(b.lo) && b.hi >= axis[0] && b.lo <= axis[1]);
  say(got.length === seen.length && f.n === got.length && got.length >= 8, `${where}: one mark for each quote in view (${got.length} of ${seen.length})`);
  let off = 0, tiny = 0, crossed = 0, want = 0;
  seen.forEach((b, i) => {
    const g = got[i]; if (!g) return;
    const p = vol(Math.max(b.lo, axis[0])), r = vol(Math.min(b.hi, axis[1])), short = Math.abs(r - p) < 2.5, mid = (p + r) / 2;
    off = Math.max(off, Math.abs(g.at - strike(b.K)), short ? Math.abs((g.p + g.r) / 2 - mid) : Math.max(Math.abs(g.p - p), Math.abs(g.r - r)));
    if (short) { tiny++; if (Math.abs(Math.abs(g.r - g.p) - 2.5) > 0.11) off = Math.max(off, 9); }
    const c = vol(sliceVolK(slice, Math.log(b.K / e.forward.F)));
    if ((c - p) * (c - r) <= 0) want++;
    const at = f.curve.findIndex((q, j) => j > 0 && (f.curve[j - 1][across === "H" ? 1 : 0] - g.at) * (q[across === "H" ? 1 : 0] - g.at) <= 0);
    if (at > 0) { const [a, z] = [f.curve[at - 1], f.curve[at]], u = across === "H" ? [1, 0] : [0, 1], c1 = a[u[1]] + (z[u[1]] - a[u[1]]) * (z[u[0]] === a[u[0]] ? 0 : (g.at - a[u[0]]) / (z[u[0]] - a[u[0]])); if ((c1 - g.p) * (c1 - g.r) <= 0.3) crossed++; }
  });
  say(off < 1.2, `${where}: EACH MARK STANDS AT ITS STRIKE AND RUNS FROM ITS BID TO ITS ASK, on the drawing's own axes (${off.toFixed(2)} px out)`);
  say(tiny >= 1, `${where}: a quote tighter than a pixel is still a mark`);
  const wide = (b) => Math.abs(vol(Math.min(b.hi, axis[1])) - vol(Math.max(b.lo, axis[0]))), spot = (b) => { const v = (vol(Math.max(b.lo, axis[0])) + vol(Math.min(b.hi, axis[1]))) / 2; return across === "H" ? [v, strike(b.K)] : [strike(b.K), v]; }, by = ([x, y], [u, v]) => Math.hypot(x - u, y - v) < 1.3;
  say(seen.filter((b) => wide(b) < 3.6).every((b) => f.rings.some((r) => by(r, spot(b)))) && f.rings.every((r) => seen.some((b) => wide(b) < 4.4 && by(r, spot(b)))) && f.rings.length >= 1, `${where}: A QUOTE TOO TIGHT TO SEE IS A RING AT ITS MIDDLE, and no other is (${f.rings.length} rings, ${seen.filter((b) => wide(b) < 3.6).length} tight)`);
  say(f.ringed && f.ringed[0] === "none" && !/none|, 0\)$/.test(f.ringed[1]) && f.ringed[2] !== false, `${where}: hollow, and drawn over the curve: ` + JSON.stringify(f.ringed));
  say(f.dots === 0 && f.width === "1.5px" && !/none|, 0\)$/.test(f.paint || "none"), `${where}: drawn 1.5 px wide in the page's light, with no dot beside it (${f.width}, ${f.dots} dots)`);
  return { crossed, want };
}

const WORLDS = {
  async rail(say, o) {
    const page = await boot(CARD, o), f = await smileFacts(page, ".ftg-svg");
    await shot(page, "rail");
    if (!f || !f.d) { say(false, "rail: the quotes are drawn"); await page.context().close(); return; }
    const e = byDay(CARD, OPEN), sd = e.smile.atmIv * Math.sqrt(e.T), y = line([[S * Math.exp(sd), f.sig.y], [S * Math.exp(-sd), f.sig.y + f.sig.h]]);
    const top = Math.min(...f.curve.map((p) => p[1])), bot = Math.max(...f.curve.map((p) => p[1])), back = line([[f.sig.y, S * Math.exp(sd)], [f.sig.y + f.sig.h, S * Math.exp(-sd)]]);
    const r = judgeSmile(say, f, CARD, OPEN, "rail", { across: "H", strike: y, strikeAt: back, lo: back(bot), hi: back(top) });
    say(f.price.length > 3 && f.price.every(([K, at]) => Math.abs(y(K) - at) < 1.2), "rail: the strikes read off the price axis: " + JSON.stringify(f.price.map(([K, at]) => [K, +(y(K) - at).toFixed(2)])));
    say(r.crossed === r.want && r.want >= 7, `rail: the curve drawn passes through the quotes it lies inside (${r.crossed} of ${r.want})`);
    say(f.under === true, "rail: the curve is drawn over them");
    say(f.said === "95% of quotes inside", "rail: THE SHARE INSIDE IS SAID IN WORDS, never rounded up: " + f.said);
    say(/^\d+ of 24 two-sided quotes drawn, each from bid to ask$/.test(f.title || ""), "rail: and its title says how many: " + f.title);
    say(clearWords(f, "H"), "rail: the words stand clear of the curve, of the quotes and of every other label: " + whereIs(f));
    say(/The curve passes inside 95% of its 24 two-sided quotes\./.test(f.desc), "rail: the description says the same");
    await page.evaluate((d) => window.FlowsUI && document.querySelector('.ftg-xt[data-expiry="' + d + '"]').dispatchEvent(new MouseEvent("click", { bubbles: true })), HELD);
    await page.waitForTimeout(150);
    const h = await smileFacts(page, ".ftg-svg");
    say(h && h.n > 6 && h.curve.length === 0 && h.said === null && h.heads.some((t) => t === "Quotes · " + day(HELD)) && !/passes inside/.test(h.desc), "rail: AN EXPIRY WHOSE CURVE IS WITHHELD KEEPS ITS QUOTES AND CLAIMS NO SHARE: " + JSON.stringify(h && [h.n, h.curve.length, h.said, h.heads]));
    say(page.__errors.length === 0, "rail: no page error: " + page.__errors[0]);
    await page.context().close();
  },
  async dots(say, o) {
    const page = await boot(PLAIN, o), f = await smileFacts(page, ".ftg-svg");
    say(f && f.d === null && f.said === null && f.curve.length > 20, "a card with no quotes stored is drawn as it was, and says no share");
    await page.evaluate(() => document.querySelector('.ftg-xt[data-expiry="2026-08-26"]').dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await page.waitForTimeout(150);
    const g = await smileFacts(page, ".ftg-svg");
    say(g && g.dots > 0 && g.d === null, "with the feed's own volatilities as dots where it has them (" + (g && g.dots) + ")");
    await page.context().close();
  },
  async phone(say, o) {
    const page = await boot(CARD, { ...o, vp: { width: 390, height: 844 }, touch: true }), f = await smileFacts(page, ".ftg-mini");
    await shot(page, "phone");
    const m = await page.evaluate(() => [...document.querySelectorAll(".ftg-mini svg")].map((n) => n.getAttribute("aria-label")));
    if (!f || !f.d) { say(false, "phone: the quotes are drawn (" + m.join(" | ") + ")"); await page.context().close(); return; }
    const e = byDay(CARD, OPEN), sd = e.smile.atmIv * Math.sqrt(e.T), x = line([[S * Math.exp(-sd), f.sig.x], [S * Math.exp(sd), f.sig.x + f.sig.w]]), back = line([[f.sig.x, S * Math.exp(-sd)], [f.sig.x + f.sig.w, S * Math.exp(sd)]]);
    const r = judgeSmile(say, f, CARD, OPEN, "phone", { across: "V", strike: x, strikeAt: back, lo: back(8), hi: back(f.vb[0] - 8) });
    say(r.crossed === r.want && r.want >= 7, `phone: the curve drawn passes through the quotes it lies inside (${r.crossed} of ${r.want})`);
    say(f.said === "95% of quotes inside" && clearWords(f, "V"), "phone: the share is said beside the title, clear of it: " + whereIs(f));
    say(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "phone: nothing runs past the screen");
    await page.context().close();
  },
  async design(say, o) {
    const page = await boot(CARD, { ...o, html: NEW }), f = await smileFacts(page, ".ftg-svg");
    await shot(page, "design");
    say(f && f.n >= 8 && f.width === "1.5px" && f.dots === 0 && f.said === "95% of quotes inside", "in the new design the rail beside the candles draws the same marks and says the same share: " + JSON.stringify(f && [f.n, f.width, f.dots, f.said]));
    say(clearWords(f, "H"), "with its words clear of the curve, the quotes and the labels: " + whereIs(f));
    say(page.__errors.length === 0, "design: no page error: " + page.__errors[0]);
    await page.context().close();
  },
};

WORLDS.tablet = async (say, o) => {
  for (const [name, card] of [["tablet", CARD], ["tablet, two wings", WINGS]]) {
    const page = await boot(card, { ...o, html: NEW, vp: { width: 1024, height: 768 } }), f = await smileFacts(page, ".ftg-svg");
    await shot(page, name.replace(/[^a-z]+/g, "-"));
    say(f && f.n >= 8 && /^95% (of quotes )?inside$/.test(f.said || "") && clearWords(f, "H"), name + ": a rail too narrow for the sentence still says the share, clear of all it draws: " + whereIs(f));
    say(f && f.heads.includes("Smile · " + day(OPEN)), name + ": and while the plot has room the heading keeps its day: " + JSON.stringify(f && f.heads));
    say(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ": nothing runs past the screen");
    await page.context().close();
  }
};

WORLDS.crowd = async (say, o) => {
  const page = await boot(CROWD, { ...o, html: NEW, vp: { width: 1024, height: 768 } }), f = await smileFacts(page, ".ftg-svg");
  await shot(page, "crowd");
  say(f && f.n >= 8 && /^\d+% inside$/.test(f.said || "") && f.heads.includes("Smile · ") && clearWords(f, "H"), "crowd: WHERE NO PLACE IN THE RAIL IS FREE THE HEADING SAYS THE SHARE, clear of the heading beside it: " + whereIs(f) + JSON.stringify(f && f.heads));
  say(f && !!f.saidBox && f.others.filter(([t]) => /^Gamma/.test(t)).every(([, b]) => b[2] + 4 <= f.saidBox[0]) && /two-sided quotes drawn/.test(f.title || ""), "crowd: with its title kept");
  await page.context().close();
};

WORLDS.wings = async (say, o) => {
  const page = await boot(WINGS, { ...o, html: NEW }), f = await smileFacts(page, ".ftg-svg");
  await shot(page, "wings");
  say(f && f.curve.length > 20 && f.curve[0][0] > f.curve[Math.floor(f.curve.length / 2)][0] + 30 && f.curve[f.curve.length - 1][0] > f.curve[Math.floor(f.curve.length / 2)][0] + 30, "wings: the smile rises on both sides, so neither top corner is free");
  say(f && /^\d+% of quotes inside$/.test(f.said || "") && clearWords(f, "H"), "wings: A SMILE THAT FILLS BOTH CORNERS KEEPS ITS WORDS BESIDE IT, clear of the curve, the quotes and the labels: " + whereIs(f));
  const deltas = f ? f.others.filter(([t]) => /^25Δ[pc]$/.test(t)) : [];
  say(deltas.length === 2 && deltas.every(([, b]) => !onQuotes(f, b, "H")), "wings: and a delta label stands past the quote on its row: " + JSON.stringify(deltas));
  await page.context().close();
};

function judgeStrikes(say, f, where) {
  if (!f || !f.d || !f.sig) { say(false, where + ": the quotes are drawn"); return; }
  const e = byDay(CARD, OPEN), sd = e.smile.atmIv * Math.sqrt(e.T), ends = [[S * Math.exp(-sd), f.sig.x], [S * Math.exp(sd), f.sig.x + f.sig.w]], x = line(ends), back = line(ends.map(([a, b]) => [b, a])), xs = f.curve.map((p) => p[0]);
  const r = judgeSmile(say, f, CARD, OPEN, where, { across: "V", strike: x, strikeAt: back, lo: back(Math.min(...xs) - 0.5), hi: back(Math.max(...xs) + 0.5) });
  say(r.crossed === r.want && r.want >= 7, `${where}: the curve drawn passes through the quotes it lies inside (${r.crossed} of ${r.want})`);
  say(f.under === true, where + ": the curve is drawn over them");
  say(f.said === "95% of quotes inside" && clearWords(f, "V"), where + ": THE SHARE IS SAID CLEAR OF THE CURVE, THE QUOTES AND THE LABELS: " + whereIs(f));
  say(/^\d+ of 24 two-sided quotes drawn, each from bid to ask$/.test(f.title || "") && /The curve passes inside 95% of its 24 two-sided quotes\./.test(f.label), where + ": the words' title and the drawing's name say the same: " + f.label);
}
WORLDS.pocket = async (say, o) => {
  const page = await boot(CARD, { ...o, html: NEW, vp: { width: 390, height: 844 }, touch: true });
  await page.waitForSelector(".ln-strikes svg", { timeout: 15000 }).catch(() => null);
  const f = await smileFacts(page, ".ln-strikes");
  await page.evaluate(() => { const n = document.querySelector(".ln-strikes"); if (n) n.scrollIntoView({ block: "center" }); });
  await shot(page, "pocket");
  judgeStrikes(say, f, "phone, new design");
  say(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "phone, new design: nothing runs past the screen");
  await page.evaluate((d) => document.querySelector('.ftg-xchip[data-expiry="' + d + '"]').click(), HELD);
  await page.waitForTimeout(150);
  const h = await smileFacts(page, ".ln-strikes");
  say(h && h.n > 6 && h.curve.length === 0 && h.said === null && h.others.some(([t]) => t === "Quotes · " + day(HELD) + " · few quotes") && !/passes inside/.test(h.label), "phone, new design: an expiry whose curve is withheld keeps its quotes and claims no share: " + JSON.stringify(h && [h.n, h.curve.length, h.said, h.others.slice(0, 3).map((v) => v[0])]));
  say(page.__errors.length === 0, "phone, new design: no page error: " + page.__errors[0]);
  await page.context().close();
};
WORLDS.surface = async (say, o) => {
  const page = await boot(CARD, { ...o, html: NEW });
  await page.locator("#ftGTabs button", { hasText: "Surface" }).first().click();
  await page.waitForSelector(".ftsf-smile .ln-strikes svg", { timeout: 20000 }).catch(() => null);
  await page.waitForTimeout(300);
  const f = await smileFacts(page, ".ftsf-smile");
  await shot(page, "surface");
  judgeStrikes(say, f, "Surface view");
  say(page.__errors.length === 0, "Surface view: no page error: " + page.__errors[0]);
  await page.context().close();
};
WORLDS.valley = async (say, o) => {
  const page = await boot(WINGS, { ...o, html: NEW });
  await page.locator("#ftGTabs button", { hasText: "Surface" }).first().click();
  await page.waitForSelector(".ftsf-smile .ln-strikes svg", { timeout: 20000 }).catch(() => null);
  await page.waitForTimeout(300);
  const f = await smileFacts(page, ".ftsf-smile"), low = f && f.curve.length ? Math.max(...f.curve.map((p) => p[1])) : 0;
  await shot(page, "valley");
  say(f && f.curve.length > 20 && f.curve[0][1] < low - 30 && f.curve[f.curve.length - 1][1] < low - 30, "valley: the smile rises at both ends of the Surface view");
  say(f && /^\d+% (of quotes )?inside$/.test(f.said || "") && clearWords(f, "V"), "valley: ITS WORDS STAND BETWEEN THE WINGS OR UNDER THEM, clear of the curve, the quotes and the labels: " + whereIs(f));
  await page.context().close();
};

WORLDS.fund = async (say, o) => {
  for (const [name, html, vp, scope, across] of [["fund", NEW, undefined, ".ftg-svg", "H"], ["fund, phone", HTML, { width: 390, height: 844 }, ".ftg-mini", "V"]]) {
    const page = await boot(FUND, { ...o, html, vp, touch: !!vp }), f = await smileFacts(page, scope);
    await shot(page, name.replace(/[^a-z]+/g, "-"));
    say(f && f.n >= 12 && f.rings.length === f.n && f.said === "97% of quotes inside" && /^\d+ of 48 two-sided quotes drawn, each from bid to ask$/.test(f.title || ""), name + ": WHERE EVERY QUOTE IS TIGHTER THAN THE CURVE'S OWN LINE EACH ONE IS A RING ON IT: " + JSON.stringify(f && [f.n, f.rings.length, f.said, f.title]));
    const near = f ? f.rings.filter(([x, y]) => f.curve.some(([u, v], i) => { const [a, b] = f.curve[Math.max(0, i - 1)]; for (let j = 0; j <= 8; j++) if (Math.hypot(a + (u - a) * j / 8 - x, b + (v - b) * j / 8 - y) < 1.5) return true; return false; })).length : 0;
    say(f && near === f.rings.length, name + ": and the curve runs through every ring (" + near + ")");
    say(clearWords(f, across), name + ": with the words clear of them: " + whereIs(f));
    await page.context().close();
  }
  const page = await boot(FUND, { ...o, html: NEW });
  await page.evaluate(() => { const a = document.querySelector('#ftDock [data-mod="m-volmap"]'); a.scrollIntoView(); a.click(); });
  await page.waitForFunction(() => document.querySelector("#m-volmap .vm-svg .vm-band"), null, { timeout: 20000 }).catch(() => null);
  await page.waitForTimeout(300);
  const f = await mapFacts(page), marks = f && f.d ? segs(f.d.replace(/M(\S+) (\S+)V/g, "M$1,$2V"), "V") : [];
  await shot(page, "fund-map");
  say(f && f.n === 32 && f.rings.length === 32 && f.rings.every(([x, y], i) => Math.abs(x - marks[i].at) < 0.06 && Math.abs(y - (marks[i].p + marks[i].r) / 2) < 0.06) && f.ringed, "fund, map: each quote is a ring under the map too: " + JSON.stringify(f && [f.n, f.rings.length, f.ringed]));
  say(f && f.said === day(OPEN) + " · 97% of quotes inside · 32 of 48 drawn" && f.title === "32 of 48 two-sided quotes drawn, each from bid to ask" && f.out.length === 0, "fund, map: AND WHERE NOT ALL OF THEM ARE DRAWN THE LINE SAYS HOW MANY: " + JSON.stringify(f && [f.said, f.title, f.out]));
  await page.context().close();
};

const mapFacts = (page) => page.evaluate(() => {
  const vm = document.querySelector("#m-volmap .vm"), svg = vm && vm.querySelector(".vm-svg");
  if (!svg) return null;
  const api = window.FlowsUI.volMap.of(vm.parentNode), wk = svg.querySelector(".vm-wk"), t = svg.querySelector(".vm-smile-t"), c = svg.querySelector(".vm-smile-c"), vb = svg.viewBox.baseVal;
  const texts = [...svg.querySelectorAll("text")].map((n) => { const b = n.getBBox(); return [n.childNodes[0].nodeValue, b.x, b.y, b.x + b.width, b.y + b.height, parseFloat(getComputedStyle(n).fontSize)]; });
  const wo = svg.querySelector(".vm-wo"), all = [...(c ? c.parentNode : svg).children];
  return { rings: wo ? [...wo.getAttribute("d").matchAll(/M(-?[\d.]+) (-?[\d.]+)a([\d.]+)/g)].map((m) => [+m[1] + +m[3], +m[2]]) : [], ringed: !!wo && getComputedStyle(wo).fill === "none" && !/none|, 0\)$/.test(getComputedStyle(wo).stroke) && all.indexOf(wo) > all.indexOf(c),
    d: wk ? wk.getAttribute("d") : null, n: wk ? +wk.dataset.n : 0, width: wk ? getComputedStyle(wk).strokeWidth : null, curve: c ? c.getAttribute("d") : null, said: t ? t.childNodes[0].nodeValue : null, title: t && t.querySelector("title") ? t.querySelector("title").textContent : null,
    figs: [...svg.querySelectorAll(".vm-fig")].map((n) => n.textContent), strip: api.layout.strip, rows: api.layout.rows.map((r) => r.smile || null), expiries: api.model.rows.map((r) => r.expiry), read: vm.querySelector(".vm-read").textContent, keys: [...vm.querySelectorAll(".vm-key")].map((k) => k.textContent),
    out: texts.filter((q) => q[1] < -0.5 || q[3] > vb.width + 0.5 || q[2] < -0.5 || q[4] > vb.height + 0.5).map((q) => q[0]), sizes: [...new Set(texts.map((q) => q[5]))], desc: document.getElementById(svg.getAttribute("aria-describedby")).textContent,
    stage: [vm.querySelector(".vm-stage").clientHeight, svg.getBoundingClientRect().height] };
});
WORLDS.map = async (say, o) => {
  for (const [name, html] of [["map", HTML], ["map, new design", NEW]]) {
    const page = await boot(CARD, { ...o, html });
    await page.evaluate(() => { const a = document.querySelector('#ftDock [data-mod="m-volmap"]'); a.scrollIntoView(); a.click(); });
    await page.waitForFunction(() => document.querySelector("#m-volmap .vm-svg .vm-band"), null, { timeout: 20000 }).catch(() => null);
    await page.waitForTimeout(300);
    const f = await mapFacts(page);
    await shot(page, name.replace(/[^a-z]+/g, "-"));
    if (!f || !f.d) { say(false, name + ": the quotes of one expiry open under the map"); await page.context().close(); continue; }
    const i = f.expiries.indexOf(OPEN), marks = segs(f.d.replace(/M(\S+) (\S+)V/g, "M$1,$2V"), "V"), want = f.rows[i].marks;
    say(f.read.startsWith(day(OPEN)) && f.said === day(OPEN) + " · 95% of quotes inside", name + ": UNDER THE MAP STAND THE QUOTES OF THE EXPIRY THE LINE READS, with the share inside in words: " + f.said);
    say(marks.length === want.length && f.n === want.length && marks.length >= 20 && marks.every((m, j) => Math.abs(m.at - want[j][0]) < 0.06 && Math.abs(m.p - want[j][1]) < 0.06 && Math.abs(m.r - want[j][2]) < 0.06) && f.width === "1.5px" && f.curve !== null, name + ": each mark stands where the layout puts it, 1.5 px wide, with the curve through them (" + marks.length + ")");
    say(/^\d+ of 24 two-sided quotes drawn, each from bid to ask$/.test(f.title || "") && f.keys.includes("quotes, bid to ask") && /one expiry's quotes are drawn from bid to ask/.test(f.desc), name + ": the title, the key and the description say what a mark is");
    say(f.figs.includes("24 · 95%") && f.figs.includes("24"), name + ": the column beside the map counts the same quotes, and claims no share for a withheld curve: " + JSON.stringify(f.figs.filter((q) => /^\d+( · |$)/.test(q))));
    say(f.out.length === 0 && f.sizes.join() === "11", name + ": every label is 11 px and inside the drawing: " + f.out.join(" | "));
    const cell = await page.evaluate((i) => { const c = document.querySelector('#m-volmap .vm-c[data-i="' + i + '"]') || document.querySelectorAll("#m-volmap .vm-band")[i]; const b = c.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, f.expiries.indexOf(SPARE));
    await page.mouse.move(...cell);
    await page.waitForTimeout(120);
    const g = await mapFacts(page);
    say(g.said && g.said.startsWith(day(SPARE) + " · ") && g.d !== f.d, name + ": pointing at another expiry opens its quotes instead: " + g.said);
    const held = await page.evaluate((i) => { const b = document.querySelectorAll("#m-volmap .vm-band")[i].getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, f.expiries.indexOf(HELD));
    await page.mouse.move(...held);
    await page.waitForTimeout(120);
    const h = await mapFacts(page);
    say(h.said === day(HELD) + " · few quotes, no curve" && h.n >= 20 && h.curve === null, name + ": an expiry whose curve is withheld shows its quotes alone and says why: " + h.said);
    say(page.__errors.length === 0, name + ": no page error: " + page.__errors[0]);
    await page.context().close();
  }
};

async function judge(names, o = {}) {
  const out = [];
  for (const name of names) await WORLDS[name]((c, m) => { if (!c) out.push(m); else if (!o.mutate) checks++; }, o);
  return out;
}
const run = (names) => names.filter((n) => !ONLY || ONLY.test(n));
eq(await judge(run(["rail", "dots", "phone", "design", "tablet", "crowd", "wings", "pocket", "surface", "valley", "map", "fund"])), [], "EACH QUOTE IS DRAWN FROM ITS BID TO ITS ASK, with the curve through them and the share inside in words");

const GL = "/assets/js/flows-ticker-glance.js", LN = "/assets/js/flows-lux-name.js", VM = "/assets/js/flows-ticker-volmap.js", CSS = "/assets/css/flows-ticker.css";
const PLANTS = [
  ["the dots kept beside the quotes", "rail", GL, "      if (!wk.n) for (const [K, v] of row.quotes) if (K >= m.y0", "      for (const [K, v] of row.quotes) if (K >= m.y0"],
  ["a quote drawn from its middle to its ask", "rail", GL, "let p = at(Math.max(b.lo, dm.lo)), r", "let p = at(Math.max((b.lo + b.hi) / 2, dm.lo)), r"],
  ["a tight quote drawn thinner than a mark", "rail", GL, "if (Math.abs(r - p) < WHISKER) {", "if (Math.abs(r - p) < 0) {"],
  ["a tight quote with no ring", "rail", GL, "if (Math.abs(r - p) < RING.under) rings +=", "if (false) rings +="],
  ["every quote ringed", "rail", GL, "if (Math.abs(r - p) < RING.under) rings +=", "if (true) rings +="],
  ["a ring at the bid", "rail", GL, "rings += ringAt(spot(b.K, (p + r) / 2));", "rings += ringAt(spot(b.K, p + 3));"],
  ["the rings under the curve", "rail", GL, "if (wk.rings) s(\"path\", { d: wk.rings, class: \"ftg-wo\" }, G.rail);", "if (wk.rings) G.rail.prepend(s(\"path\", { d: wk.rings, class: \"ftg-wo\" }, null));"],
  ["the rings filled in", "rail", CSS, ".ftg-wo { fill: none;", ".ftg-wo { fill: var(--label-1);"],
  ["the phone's tight quotes with no ring", "phone", GL, "if (wk.rings) s(\"path\", { d: wk.rings, class: \"ftg-wo\" }, sv);", ""],
  ["the new phone's tight quotes with no ring", "pocket", LN, "if (wk.rings) s(\"path\", { class: \"ftg-wo\", d: wk.rings }, svg);", ""],
  ["the map's tight quotes with no ring", "fund", VM, "const tight = a - c < GEO.RING_UNDER;", "const tight = false;"],
  ["the quotes left out not counted", "fund", VM, "q.two !== null && q.kept < q.two && ", "false && "],
  ["the share rounded up", "rail", GL, "F.pct(Math.floor(100 * r.share + 1e-6) / 100, 0) + \" of quotes inside\"", "F.pct(r.share, 0) + \" of quotes inside\""],
  ["a share claimed for a curve that is withheld", "rail", GL, "const insideSaid = (r) => (r.state === \"none\" || !r.slice || !(r.bands || []).length || r.share === null ? null", "const insideSaid = (r) => (!(r.bands || []).length || r.share === null ? null"],
  ["the words set down without looking", "wings", GL, "const free = (a) => shut.every((b) => a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3]);", "const free = () => true;"],
  ["the short words never set on two lines", "tablet", GL, "short = [[n + \" inside\"], [n, \"inside\"]].map(sized);", "short = [[n + \" inside\"]].map(sized);"],
  ["the share left out where the rail is full", "crowd", GL, "else if (said) sayInHead(row, wk.n, said, gEl, sEl);", ""],
  ["a delta label printed over the quote on its row", "wings", GL, "(dir > 0 ? Math.max(v, b + 4) : Math.min(v, a - 4))", "v"],
  ["the curve drawn under its quotes", "rail", GL, "if (wk.n) s(\"path\", { d: wk.d, class: \"ftg-wk\", \"data-n\": wk.n }, G.rail);", "if (wk.n) setTimeout(() => G.rail.append(s(\"path\", { d: wk.d, class: \"ftg-wk\", \"data-n\": wk.n }, null)), 0);"],
  ["the quotes three pixels wide", "rail", CSS, ".ftg-wk { fill: none; stroke: var(--label-1); stroke-width: 1.5;", ".ftg-wk { fill: none; stroke: var(--label-1); stroke-width: 3;"],
  ["the phone's quotes at the wrong strikes", "phone", GL, "[(K, a, b) => \"M\" + f1(X(K)) + \",\" + a + \"V\" + b", "[(K, a, b) => \"M\" + f1(X(K) + 4) + \",\" + a + \"V\" + b"],
  ["the phone's share printed over its title", "phone", GL, "{ lines: [said], x: W - PR, y: 10, anchor: \"end\" }", "{ lines: [said], x: PL, y: 10, anchor: \"start\" }"],
  ["the new phone's smile left with dots", "pocket", LN, "wk = d.quoted(X, Y);", "wk = { n: 0, d: \"\", ends: [], rings: \"\" };"],
  ["the new phone's quotes at the wrong strikes", "pocket", LN, "wk = d.quoted(X, Y);", "wk = d.quoted((K) => X(K) + 4, Y);"],
  ["the new drawing's quotes over its curve", "pocket", LN, "if (wk.n) s(\"path\", { class: \"ftg-wk\", d: wk.d, \"data-n\": wk.n }, svg);", "if (wk.n) setTimeout(() => s(\"path\", { class: \"ftg-wk\", d: wk.d, \"data-n\": wk.n }, svg), 0);"],
  ["the Surface view's words set down without looking", "valley", LN, "shut: wk.ends.map(([K, a, b]) => [X(K) - 3, a - 3, X(K) + 3, b + 3]).concat(", "run: [], shut: [].concat("],
  ["the map's quotes of the first expiry whatever is read", "map", VM, "if (L.strip) smile(L, at ? at[0] : m.rows.indexOf(restRow(m, api.want ? api.want() : null)));", "if (L.strip) smile(L, 0);"],
  ["the map's share rounded up", "map", VM, "F.pct(whole(q.share), 0) + \" of quotes inside\"", "F.pct(q.share, 0) + \" of quotes inside\""],
  ["the map's column counting one-sided quotes beside the words", "map", VM, "(r.smile && r.smile.two !== null ? {", "(false ? {"],
  ["the map's quotes drawn with no word for a withheld curve", "map", VM, "(said || (WORD[r.state] || WORD.none).toLowerCase() + \", no curve\")", "(said || \"100% of quotes inside\")"],
];
for (const [title, world, file, from, to] of PLANTS) {
  if (ONLY && !ONLY.test("plant " + title) && !ONLY.test("plants")) continue;
  const src = fs.readFileSync(path.join(ROOT, file.slice(1)), "utf8");
  ok(src.split(from).length === 2, `planted wrong build "${title}" applies once`);
  const found = await judge([world], { mutate: { [file]: (s) => s.replace(from, () => to) } });
  ok(found.length > 0, `PLANTED WRONG BUILD FAILS: ${title} (${found[0] || "NOT CAUGHT"})`);
  if (process.env.WHISKER_SHOW) console.log("  " + title + " -> " + found[0]);
  planted++;
}
await browser.close();
console.log(`flows-whiskers-render: ${checks} checks, ${planted} planted wrong builds each failed: each quote from its bid to its ask on the strike rail, the phone's smile and under the volatility map, the curve through them, and the share inside in words`);
