import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import * as Q from "../shared/flows-quant-browser.js";
import { PAYOFFS_RULE } from "../shared/flows-payoffs.js";
import { NOW, nightWorld, strategyWorld, STRATEGY_TICKER } from "./lib/strategy-world.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PART = (() => { const m = /^--part=(\d+)\/(\d+)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : [0, 1]; })();
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const JS = read("assets/js/flows-strategy.js"), PIC = read("assets/js/flows-lux-payoff.js"), CSS = read("assets/css/flows-strategy.css");
const HTML = PAGES.designShell(PAGES.strategyPage({ username: "test" }), true);
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };
const MINUS = "\u2212", DASH = "\u2014", LOT = 100;
const SAID = /\b(conviction|unlimited|guaranteed|will|should|expect(?:ed)? to|tape)\b/i;

{
  const text = HTML.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "");
  eq((HTML.match(/<h1[ >]/g) || []).length, 1, "one h1");
  for (const id of ["sgStatus", "sgMain", "sgTitle", "sgViews", "sgStamp", "sgEntry", "sgTicker", "sgInfo", "sgSay", "sgFacts", "sgNote", "sgPay", "sgPayT", "sgPayM", "sgActs", "sgRail", "sgPayoff", "sgPick", "sgExp", "sgList", "sgTiles", "sgAll", "sgPos", "sgPosB", "sgMore", "sgCopy", "sgRefusePanel"]) ok(new RegExp('id="' + id + '"').test(HTML), "the shell carries #" + id);
  const order = ["flows-quant.bundle.js", "flows-lux-payoff.js", "flows-strategy.js"].map((f) => HTML.indexOf("/assets/js/" + f));
  ok(order.every((i, k) => i > 0 && (!k || i > order[k - 1])) && !/<script[^>]*flows-chart\.js|flows-tools\.css/.test(HTML), "the engine runs before the picture and the picture before the page, and neither the old chart nor the old sheet is asked for; the bar names the chart library for its answers and loads it with them");
  ok(!SAID.test(text.slice(text.indexOf('id="sgMain"'))), "no hype and no forecast in the page's own words");
  const copy = [...HTML.slice(HTML.indexOf('id="sgCopy"')).matchAll(/<p data-k="([a-z-]+)">([^<]+)<\/p>/g)].map((m) => [m[1], m[2]]);
  for (const [k, t] of copy) { ok(JS.includes('"' + k + '"'), "every sentence kept is printed somewhere: " + k); for (const line of t.split(/(?<=[.;:])\s+/)) ok(line.split(/\s+/).length <= 24, k + ": a sentence stays short: " + line.slice(0, 60)); }
  for (const k of new Set([...JS.matchAll(/\bT\("([a-z-]+)"/g)].map((m) => m[1]))) ok(copy.some(([c]) => c === k), "and every sentence the page asks for is there: " + k);
}

const pure = (src) => { const box = { globalThis: null }; box.globalThis = box; vm.runInNewContext(src, box); return box.__PayoffSceneTest; };
function pictureBattery(src) {
  const P = pure(src), bad = [], near = (a, b, e = 1e-9) => Math.abs(a - b) <= e, T = (name, f) => { try { if (!f()) bad.push(name); } catch (e) { bad.push(name + " threw " + e.message); } };
  T("the value between two points", () => near(P.valueAt([[0, 0], [10, 20]], 2.5), 5) && P.valueAt([[0, 3], [10, 20]], -4) === 3 && P.valueAt([[0, 3], [10, 20]], 40) === 20 && P.valueAt([], 1) === null);
  T("the area of a triangle", () => near(P.areaOf([[0, 0], [2, 3], [4, 0]]), 6));
  T("the outcomes of an even law are evenly spaced", () => { const o = P.outcomes([[0, 1], [10, 1]], 5); return o.length === 5 && o.every((v, i) => near(v, 1 + 2 * i, 1e-6)); });
  T("the outcomes of a rising law follow its square root", () => P.outcomes([[0, 0], [1, 2]], 200).every((v, i) => near(v, Math.sqrt((i + 0.5) / 200), 1e-6)));
  T("no mass, no outcome", () => P.outcomes([[0, 0], [1, 0]], 9).length === 0 && P.outcomes(null, 9).length === 0);
  T("the share above a price", () => near(P.shareWhere([[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]], (x) => x > 3), 0.25) && P.shareWhere([[0, 0], [1, 0]], () => true) === null);
  T("a line is cut where it crosses zero", () => { const r = P.split([[0, -10], [10, 10], [20, 10]]); return r.length === 2 && r[0].sign === -1 && r[1].sign === 1 && near(r[0].pts[1][0], 5) && near(r[1].pts[0][0], 5) && r[1].pts[0][1] === 0; });
  T("a line that starts at zero takes the sign it goes to", () => { const r = P.split([[0, 0], [5, 0], [10, 8]]); return r.every((q) => q.sign === 1); });
  T("the range holds the least and the most", () => { const r = P.reach({ lo: 0, hi: 10, exp: [[0, -5], [10, 30]], pu: false, lu: false, mp: 30, ml: -5 }); return r.lo === -5 && r.hi === 30; });
  T("a side with no end is cut at a multiple of the other", () => near(P.reach({ lo: 0, hi: 10, exp: [[0, -5], [10, 900]], pu: true, lu: false, ml: -5 }).hi, 5 * P.CAP) && near(P.reach({ lo: 0, hi: 10, exp: [[0, 4], [10, -900]], lu: true, pu: false, mp: 4 }).lo, -4 * P.CAP));
  T("the lights stand on their price and stay in their room", () => { const xs = Array.from({ length: 300 }, (_, i) => 50 + 20 * Math.sin(i)), s = P.stack(xs, (v) => v * 10, 11, 60); return s.lights.length === 300 && s.lights.every((l) => Math.abs(l.x - l.v * 10) <= s.p / 2 + 1e-9 && l.y <= 60 + 1e-9) && new Set(s.lights.map((l) => l.x + "|" + l.row)).size === 300; });
  T("a thousand at one price still fit", () => P.stack(Array(300).fill(5), (v) => v, 11, 60).lights.every((l) => l.y <= 60 + 1e-9));
  T("labels take a second row before they touch", () => { const r = P.rows([{ x: 50, w: 40 }, { x: 60, w: 40 }, { x: 200, w: 40 }], 400, 8); return r[0].row === 0 && r[1].row === 1 && r[2].row === 0; });
  T("a label stays inside", () => P.rows([{ x: 2, w: 40 }], 400, 8)[0].at === 20);
  T("the ticks are round", () => P.ticksOf(83, 121, 6).every((v) => v % 10 === 0) && P.ticksOf(0, 1, 4).length >= 3);
  T("the gain stands on the side it lies", () => P.sides([{ sign: 1, pts: [[0, 1], [40, 1]] }, { sign: -1, pts: [[40, -1], [100, -1]] }], 0, 100) === "left" && P.sides([{ sign: -1, pts: [[0, -1], [40, -1]] }, { sign: 1, pts: [[40, 1], [100, 1]] }], 0, 100) === "right" && P.sides([{ sign: -1, pts: [[0, -1], [40, -1]] }, { sign: 1, pts: [[40, 1], [60, 1]] }, { sign: -1, pts: [[60, -1], [100, -1]] }], 0, 100) === "right");
  return bad;
}
eq(pictureBattery(PIC), [], "THE PICTURE'S ARITHMETIC holds every case worked by hand");
const PURE_PLANTS = [
  ["the outcomes start at the first edge", "((k + 0.5) / n) * total", "(k / n) * total"],
  ["a cell read as flat", "Math.abs(slope) < 1e-12 ? (y0 > 0 ? left / y0 : w / 2)", "true ? (y0 > 0 ? left / y0 : w / 2)"],
  ["the crossing at the middle of the cell", "q[0] + ((0 - q[1]) / (p[1] - q[1])) * (p[0] - q[0])", "(q[0] + p[0]) / 2 + 1"],
  ["no cut on a side with no end", "if (d.pu && finite(d.ml) && d.ml < 0)", "if (false)"],
  ["the lights pile out of their room", "tall * p > H ? H / tall : p", "p"],
  ["two lights in one place", "tops.set(col, row + 1);", ""],
  ["labels over labels", "x - q.w / 2 < lanes[i] + gap", "false"],
  ["a label past the edge", "const x = hold(q.x, q.w / 2, W - q.w / 2);", "const x = q.x;"],
  ["the gain always on the right", 'g / gw < l / lw - (hi - lo) * 0.04 ? "left"', 'false ? "left"'],
  ["the end value for the value between", "a[1] + ((x - a[0]) / w) * (b[1] - a[1])", "b[1]"],
];
for (const [name, from, to] of PURE_PLANTS) { ok(PIC.split(from).length === 2, "the planted build changes the picture once: " + name); ok(pictureBattery(PIC.replace(from, to)).length > 0, "PLANTED WRONG BUILD CAUGHT: " + name); }

const night = nightWorld(), rowsOf = night.body.rows, by = new Map(rowsOf.map((r) => [r.t, r])), LEAD = rowsOf[0].t;
const usd = (v) => (Math.abs(v) >= 1e5 ? null : (v < 0 ? MINUS : v > 0 ? "+" : "") + (v !== 0 && Math.round(Math.abs(v)) === 0 ? "<$1" : "$" + Math.round(Math.abs(v)).toLocaleString("en-US")));
const cash = (v) => (Math.abs(v) < 10 ? "$" + Math.abs(v).toFixed(2) : "$" + Math.round(Math.abs(v)).toLocaleString("en-US"));
const perDollar = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "") + (v !== 0 && Math.abs(v) < 0.005 ? "<$0.01" : "$" + Math.abs(v).toFixed(2));
const NAME = { "long-call": "long call", "put-debit-spread": "put debit spread", "iron-condor": "iron condor", "long-calendar": "calendar", "short-put": "short put", "covered-call": "covered call" };
const sentence = (r) => r.t + " " + NAME[r.id] + (r.ev === null ? (r.cost < 0 ? " pays " : " costs ") + "$" + Math.round(Math.abs(r.cost * LOT)).toLocaleString("en-US") + " a lot at the fill." : " averages " + usd(r.ev) + " a lot, within " + usd(r.lo) + " to " + usd(r.hi) + ".");
const wantFacts = (r) => [[r.cost < 0 ? "Pays you" : "Costs", cash(r.cost * LOT)], ["Most it makes", r.pu ? "no cap" : usd(r.mp)], ["Most it loses", r.lu ? "no floor" : usd(r.ml)], ["Per dollar at risk", r.score === null ? DASH : perDollar(r.score)], ["Grade", r.g + " of 3"]];
const chance = (v) => Math.round(v * 100) + "%";

const TAPS = [["if (!el.scene) el.scene = PS.scene(", "if (!el.scene) el.scene = window.__scene = PS.scene("], ["    el.scene.set(d);", "    window.__d = d; el.scene.set(d);"]];
const tapped = (src) => TAPS.reduce((s, [a, b]) => { assert.equal(s.split(a).length, 2, "the suite's own tap applies once"); return s.replace(a, b); }, src);
const settle = (page, ms = 60) => page.evaluate((t) => new Promise((r) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), t)), ms);
const PHONE = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
let browser = null;
async function mount(w, h, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", ...(w < 500 ? PHONE : {}) }), page = await ctx.newPage(), errors = [], asked = [], state = { payoffs: o.payoffs ?? 200, card: o.card ?? 200, lab: o.lab ?? 200 }, lab = strategyWorld(NOW);
  await page.clock.setFixedTime(new Date(NOW));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url()), json = (body, status = 200, headers = {}) => r.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(body) });
    if (u.pathname === "/assets/js/flows-strategy.js") return r.fulfill({ contentType: "text/javascript", body: tapped(o.js || JS) });
    if (u.pathname === "/assets/js/flows-lux-payoff.js" && o.pic) return r.fulfill({ contentType: "text/javascript", body: o.pic });
    if (u.pathname === "/assets/css/flows-strategy.css" && o.css) return r.fulfill({ contentType: "text/css", body: o.css });
    if (u.pathname.startsWith("/assets/")) { const f = path.join(ROOT, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" }) : r.fulfill({ status: 404, body: "" }); }
    if (u.pathname.startsWith("/api/")) asked.push(u.pathname.replace("/api/flows/", "") + u.search);
    if (u.pathname === "/api/flows/payoffs") return state.payoffs === 200 ? json(o.night || night.body) : json({}, state.payoffs);
    if (u.pathname === "/api/flows/card") { const c = night.cards.get(u.searchParams.get("t")); return state.card === 200 && c ? json(c) : json({}, state.card === 200 ? 404 : state.card); }
    if (u.pathname === "/api/flows/strategy") { const body = state.lab === 200 ? lab("strategy", u) : null; return body ? json(body, 200, { "X-Chain-Age": "12" }) : json({ error: { code: "chain_upstream", message: "x" } }, state.lab === 200 ? 502 : state.lab); }
    if (u.pathname.startsWith("/api/")) return json({}, 404);
    return r.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
  });
  await page.goto("https://example.test/flows/strategy/" + (o.at || ""));
  await page.waitForFunction((lone) => { const t = document.getElementById("sgStatus").textContent; return !/^Reading/.test(t) || lone; }, Boolean(o.lone), { timeout: 20000 }).catch(() => {});
  await settle(page, 120);
  return { ctx, page, errors, asked, state };
}
const txt = (page, id) => page.evaluate((i) => document.getElementById(i).textContent, id);
const facts = (page) => page.evaluate(() => Array.from(document.querySelectorAll("#sgFacts .sg-fact"), (r) => [r.querySelector("dt").textContent, r.querySelector("dd").textContent]));
const table = (page, q = "#sgList") => page.evaluate((s) => Array.from(document.querySelectorAll(s + " .lx-tb .lx-tr")).filter((r) => r.getClientRects().length).map((r) => { const g = (k) => { const n = r.querySelector('[data-k="' + k + '"]'); return n ? (n.querySelector(".lx-tv") || n).textContent : null; }; return { t: r.querySelector(".lx-tk").textContent, st: g("st"), x: g("x"), c: g("c"), p: g("p"), ev: g("ev"), band: g("band"), g: g("g"), on: r.dataset.on === "1", drawn: Boolean(r.querySelector('[data-k="po"] svg path')) }; }), q);
const heat = (page) => page.evaluate(() => ({ head: Array.from(document.querySelectorAll(".sg-heat thead th"), (n) => n.textContent).slice(1), rows: Array.from(document.querySelectorAll(".sg-heat tbody tr"), (r) => [r.querySelector("th").textContent, ...Array.from(r.querySelectorAll("td"), (n) => n.textContent)]), here: document.querySelectorAll(".sg-heat .is-here").length }));
const drawn = (page) => page.evaluate(() => { const g = window.__scene.geo, d = window.__d, svg = Array.from(document.querySelectorAll("#sgPayoff svg")).pop(), t = (q) => Array.from(document.querySelectorAll("#sgPayoff " + q), (n) => n.textContent); return g && d ? { lo: d.lo, hi: d.hi, n: g.n, W: g.W, H: g.H, base: g.base, zero: g.zero, v0: g.v0, v1: g.v1, pile: g.pile ? { p: g.pile.p, step: g.pile.step, below: g.pile.below, above: g.pile.above, lights: g.pile.lights.map((l) => [l.v, l.x, l.y]) } : null, X: [d.lo, d.spot, d.hi].map((v) => g.X(v)), Y: [0, 100, -100].map((v) => g.Y(v)), exp: d.exp, spot: d.spot, be: d.be, q: d.q ? d.q.length : 0, curve: svg.querySelectorAll("path").length, win: t(".po-odds.is-up .po-n"), lose: t(".po-odds.is-down .po-n"), under: t(".po-odds text:last-child"), tags: t(".po-tag"), flags: t("svg text").filter((x) => /^(?:last|now|spot|today) /.test(x)), past: t(".po-past"), rings: document.querySelectorAll("#sgPayoff circle[r='3.6']").length, winSide: document.querySelector("#sgPayoff .po-odds.is-up .po-n") ? document.querySelector("#sgPayoff .po-odds.is-up .po-n").getAttribute("text-anchor") : null } : null; });
const pick = async (page, i, seg) => { await page.click(`${seg} .ui-seg-i:nth-of-type(${i + 1})`); await settle(page); };
const choose = async (page, t) => { await page.evaluate((x) => Array.from(document.querySelectorAll("#sgList .lx-tb .lx-tr")).find((r) => r.querySelector(".lx-tk").textContent === x).querySelector(".lx-go").click(), t); await page.waitForFunction((x) => document.getElementById("sgStatus").textContent.startsWith(x) && !/^Reading/.test(document.getElementById("sgStatus").textContent), t, { timeout: 8000 }).catch(() => {}); await settle(page, 90); };
const cut = (page) => page.evaluate(() => {
  const out = [], root = document.querySelector("dialog[open]") || document.getElementById("sgMain");
  for (const e of root.querySelectorAll("*")) {
    if (e.closest("svg, canvas, .visually-hidden, .is-cut, .is-strip, .lx-tf") || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const c = getComputedStyle(e), r = e.getBoundingClientRect(), say = (why) => out.push(why + " " + (e.id || e.className || e.tagName) + ": " + e.textContent.trim().slice(0, 40));
    if (c.visibility === "hidden" || r.width < 2 || r.height < 2) continue;
    if (c.display !== "inline" && c.overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1) say("cut");
    const pane = e.closest(".ui-mod, dialog"), b = pane && pane.getBoundingClientRect(), rolls = e.closest(".sg-exp, .sg-tiles, .body, .tl-scroll");
    if (b && !(rolls && rolls.scrollWidth + rolls.scrollHeight > rolls.clientWidth + rolls.clientHeight) && (r.right > b.right + 1 || r.left < b.left - 1 || r.bottom > b.bottom + 1 || r.top < b.top - 1)) say("outside");
  }
  return out;
});
const met = (page) => page.evaluate(() => {
  const all = Array.from(document.querySelectorAll("#sgPayoff svg text"), (n) => { const r = n.getBoundingClientRect(), y = Number(n.getAttribute("y")), size = parseFloat(getComputedStyle(n).fontSize); return { t: n.textContent, r: { left: r.left, right: r.right, width: r.width, top: y - 0.72 * size, bottom: y + 0.2 * size } }; }).filter((q) => q.t && q.r.width), out = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i].r, b = all[j].r, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 1 && h > 0.5) out.push(all[i].t + " on " + all[j].t);
  }
  return out;
});
const fit = (page) => page.evaluate(() => { const s = document.scrollingElement, m = document.querySelector(".flows-main"); return { down: s.scrollHeight - innerHeight, side: s.scrollWidth - innerWidth, main: m.scrollHeight - m.clientHeight }; });

function engineOf(t) {
  const e = night.cards.get(t).engine, s = e.structures.find((x) => x.id === e.ideas[0]);
  return { e, s };
}

async function nightBlock(o, P, same) {
  const { ctx, page, errors, asked } = await mount(1440, 900, o);
  P(asked[0] === "payoffs" && asked.includes("card?t=" + LEAD) && asked.every((a) => /^(payoffs|card\?t=|names|calib)/.test(a)), "IT OPENS WITHOUT A READ OF THE FEED: the ideas, then the first one's stored card: " + asked.join(", "));
  same([await txt(page, "sgSay"), await facts(page)], [sentence(rowsOf[0]), wantFacts(rowsOf[0])], "the first line and its figures are the stored ones");
  same(await txt(page, "sgStamp"), "Session Aug 24, priced 01:00 TRT", "the session and the time of the quotes");
  const rows = await table(page);
  same(rows.map((r) => [r.t, r.st.toLowerCase(), r.x, r.c, r.p, r.ev, r.band, r.g]), rowsOf.map((r) => [r.t, NAME[r.id], "Sep 18", r.cost < 0 ? "pays " + cash(r.cost * LOT) : cash(r.cost * LOT), chance(r.p === null ? r.q : r.p), r.ev === null ? DASH : usd(r.ev), r.score === null ? DASH : perDollar(r.score), r.g + " of 3"]), "the ideas stand in the stated order with the body's figures");
  P(rows.every((r) => r.drawn) && rows.filter((r) => r.on).map((r) => r.t).join() === LEAD, "each with its payoff in small, the chosen one marked");
  P((await txt(page, "sgPickM")) === PAYOFFS_RULE, "under the rule that orders them");
  for (const r of rowsOf) {
    if (r.t !== LEAD) await choose(page, r.t);
    const d = await drawn(page), { s } = engineOf(r.t), tag = r.t + " " + NAME[r.id];
    same([await txt(page, "sgSay"), await facts(page)], [sentence(r), wantFacts(r)], tag + ": its sentence and its figures");
    if (!d) { P(false, tag + ": a picture is drawn"); continue; }
    const value = (x) => { for (let i = 1; i < d.exp.length; i++) if (x <= d.exp[i][0]) { const a = d.exp[i - 1], b = d.exp[i]; return a[1] + ((x - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1]); } return d.exp[d.exp.length - 1][1]; };
    const want = (x) => (r.legs.reduce((a, [n, type, K]) => a + n * (type === "S" ? x : type === "C" ? Math.max(0, x - K) : Math.max(0, K - x)), 0) - r.cost) * LOT;
    if (r.end) P(r.end.filter(([x]) => x > d.lo && x < d.hi).every(([x, v]) => Math.abs(value(x) - v) < Math.max(3, 0.03 * r.cost * LOT)), tag + ": with two expiries the line is the stored value at the first of them");
    else P(Array.from({ length: 41 }, (_, i) => d.lo + ((d.hi - d.lo) * i) / 40).every((x) => Math.abs(value(x) - want(x)) < 0.02), tag + ": the line is arithmetic on its strikes and its cost");
    P(Math.abs(d.X[0]) < 1e-6 && Math.abs(d.X[2] - d.W) < 1e-6 && Math.abs(d.X[1] - ((r.px - d.lo) / (d.hi - d.lo)) * d.W) < 1e-6 && d.Y[1] < d.Y[0] && d.Y[2] > d.Y[0], tag + ": prices run across, profit up");
    same(await met(page), [], tag + ": no label of the picture stands on another");
    same([d.spot, d.be.length, d.rings], [r.px, r.be.filter((b) => b >= d.lo && b <= d.hi).length, d.be.length], tag + ": the last price and a ring at each breakeven");
    same(d.flags, ["last " + (r.px >= 1000 ? r.px.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : r.px.toFixed(2))], tag + ": a stored price is the last one, as Draw your view calls it, and never the one now");
    const w = r.p === null ? r.q : r.p;
    same([d.win, d.lose], [[chance(w)], [100 - Math.round(w * 100) + "%"]], tag + ": the two corners hold the chance of profit and the rest");
    P(d.under.some((t) => (r.p === null ? /market-implied/ : new RegExp("options say " + chance(r.q))).test(t)), tag + ": with the options' own chance beside it: " + d.under.join(" | "));
    const left = r.id.startsWith("put") || r.id === "short-put" ? r.id !== "short-put" : r.id === "covered-call" ? false : false;
    same(d.winSide, left ? "start" : "end", tag + ": the gain on the side it lies");
    if (r.p === null) { P(d.pile.lights.length === 0 && d.q > 100, tag + ": with no model no light is drawn, only what options priced"); }
    else {
      const L = d.pile.lights, gain = L.filter(([v]) => value(v) > 0).length + (value(d.hi) > 0 ? d.pile.above : 0) + (value(d.lo) > 0 ? d.pile.below : 0);
      same(L.length + d.pile.below + d.pile.above, 1000, tag + ": a thousand outcomes, those past the ends counted");
      P(Math.abs(gain / 1000 - r.p) < 0.012, tag + ": as many of them gain as the stored chance says: " + gain + " of 1000, " + r.p);
      P(L.every(([v, x, y]) => Math.abs(x - ((v - d.lo) / (d.hi - d.lo)) * d.W) <= d.pile.p / 2 + 1e-6 && y <= d.H), tag + ": each on its price");
      P(new Set(L.map(([, x, y]) => Math.round(x * 100) + "|" + Math.round(y * 100))).size === L.length, tag + ": none on another");
      same(d.past.map((t) => Number(t.replace(/\D/g, ""))), [d.pile.below, d.pile.above].filter(Boolean), tag + ": and the ones past an end are said there");
    }
    const said = await page.evaluate(() => document.getElementById("sgMain").innerText + " " + Array.from(document.querySelectorAll("#sgMain [title]"), (n) => n.title).join(" "));
    P(!/\b(?:edge|fit|liq|model|event|risk|card)\.[a-z]+[a-z-]*\b/.test(said) && (!s.gradeWhy.length || /[A-Z][a-z][^.]{12,}\./.test(await page.evaluate(() => Array.from(document.querySelectorAll("#sgFacts .sg-fact")).pop().title))), tag + ": what holds its grade back is said in words, never as a code");
    const h = await heat(page), g = s.grid, F0 = g.vol.indexOf(0);
    same(h.rows.map((q) => q.slice(1)), g.days.map((_, j) => Array.from({ length: 7 }, (__, i) => { const v = g.pnl[i][F0][j]; return Math.abs(v) >= 1e4 ? h.rows[j][i + 1] : usd(v); })), tag + ": the table by price and day is the stored grid at unchanged volatility");
    same([h.rows[0][0], h.rows[h.rows.length - 1][0], h.head[3]], ["Now", "Sep 18", r.px >= 100 ? String(Math.round(r.px)) : r.px.toFixed(2)], tag + ": from now to the expiry, the last price in the middle");
  }
  const first = await heat(page);
  await pick(page, 2, ".sg-heat-h");
  const up = await heat(page), last = rowsOf[rowsOf.length - 1], g = engineOf(last.t).s.grid;
  P(up.rows[0][1] === usd(g.pnl[0][g.vol.indexOf(0.05)][0]) && up.here === 0 && first.here === 1, "five points of volatility up is the grid's own third, and the ring is only on today unchanged");
  await choose(page, rowsOf[1].t);
  await choose(page, rowsOf[0].t);
  P(asked.filter((a) => a.startsWith("card?t=")).length === rowsOf.length && !asked.some((a) => a.startsWith("strategy")), "each card is read once, however often its idea is pressed, and the feed never");
  P(errors.length === 0, "no page error: " + errors.join(" | "));
  await ctx.close();
}

async function chooseBlock(o, P, same) {
  const { ctx, page, asked, errors } = await mount(1440, 900, o), second = rowsOf[1].t, third = rowsOf[2].t;
  await choose(page, second);
  P(new URL(page.url()).hash === "#idea=" + second && (await table(page)).find((r) => r.on).t === second, "a pressed row is read, marked and kept in the address");
  same(await page.evaluate(() => document.querySelector("#sgActs a").getAttribute("href")), "/flows/ticker/?t=" + second, "with the way to its page");
  await page.focus("#sgPayoff");
  await page.keyboard.press("End");
  const r = by.get(second), end = await txt(page, "sgPayM"), d = await drawn(page);
  P(end.startsWith("at " + d.hi.toFixed(2)) && end.includes("by Sep 18 " + usd(r.ml)) && await page.evaluate(() => document.getElementById("sgPayM").classList.contains("is-read")), "the keys read the picture: " + end);
  await page.keyboard.press("Home");
  P((await txt(page, "sgPayM")).includes(usd(r.mp)), "from end to end");
  await page.keyboard.press("Escape");
  P(/a light, one outcome in 1,000/.test(await txt(page, "sgPayM")) && !(await page.evaluate(() => document.getElementById("sgPayM").classList.contains("is-read"))), "and Escape gives the legend back, quiet again: " + await txt(page, "sgPayM"));
  const b = await page.locator("#sgPayoff").boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + 40);
  P(new RegExp("^at " + ((d.lo + d.hi) / 2).toFixed(0)).test(await txt(page, "sgPayM")), "the pointer reads the price under it: " + await txt(page, "sgPayM"));
  await page.mouse.move(b.x + b.width / 2, b.y - 60);
  await page.click("#sgMore");
  await settle(page);
  const fig = await page.evaluate(() => { const dl = document.querySelector("dialog[open]"); return { title: dl.querySelector("h2").textContent, on: document.activeElement === dl.querySelector("h2"), kv: Object.fromEntries(Array.from(dl.querySelectorAll(".sg-pairs > div"), (n) => [n.querySelector("dt").textContent, n.querySelector("dd").textContent])), text: dl.textContent }; }), { s } = engineOf(second), two = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  P(fig.on && fig.title.startsWith(second), "every figure opens in a sheet that takes the focus");
  same([fig.kv["Under the model"], fig.kv["Under the options' own odds"], fig.kv["At the natural price"], fig.kv["In profit, model"], fig.kv["In profit, options"], fig.kv["Mean of the worst 5%"], fig.kv["Theta, for a day"]], [two(s.ev.p), two(s.ev.q), two(s.ev.pNatural), (s.prob.popP * 100).toFixed(1) + "%", (s.prob.popQ * 100).toFixed(1) + "%", two(s.tail.cvar5P), two(s.greeks.thetaDay)], "holding the stored figures to the cent");
  P(!/\b(?:edge|fit|liq|model|event|risk|card)\.[a-z-]+/.test(fig.text) && !/undefined|NaN|\bnull\b/.test(fig.text), "in words and never a code");
  P(Object.keys(fig.kv).some((k) => /the stock at zero/.test(k)) && fig.kv["$" + String(+r.be[0].toFixed(2)) + ", breakeven"] === "$0.00", "with the payoff at every turning point, nothing at a breakeven");
  await page.keyboard.press("Escape");
  await settle(page);
  P(await page.evaluate(() => document.querySelector("dialog[open]") === null && document.activeElement.id === "sgMore"), "Escape closes it and gives the focus back");
  await page.click("#sgInfo");
  await settle(page);
  const about = await page.evaluate(() => document.querySelector("dialog[open]").textContent);
  P(/Best grade first/.test(about) && /not advice/.test(about) && /Buying power/.test(about) && !SAID.test(about.replace(/short call's loss/, "")), "the page says how it is read, its order and what it does not tell");
  await page.keyboard.press("Escape");
  P(errors.length === 0, "no page error: " + errors.join(" | "));
  await ctx.close();
  const deep = await mount(1440, 900, { ...o, at: "#idea=" + third });
  P((await txt(deep.page, "sgSay")) === sentence(by.get(third)) && !deep.asked.includes("card?t=" + LEAD), "an address with an idea opens on it and reads no other card");
  await deep.ctx.close();
  const lost = await mount(1440, 900, { ...o, at: "#idea=ZZZZ" });
  P((await txt(lost.page, "sgSay")) === sentence(rowsOf[0]), "and one the night does not hold opens on the first");
  await lost.ctx.close();
}

async function statesBlock(o, P, same) {
  const seen = (page) => page.evaluate(() => ({ say: document.getElementById("sgSay").textContent, note: document.getElementById("sgNote").hidden ? "" : document.getElementById("sgNote").innerText.replace(/\s+/g, " ").trim(), panes: Array.from(document.querySelectorAll("#sgMain > .ui-mod")).filter((e) => getComputedStyle(e).visibility !== "hidden").length, lights: window.__scene && window.__scene.geo ? 1 : 0 }));
  const pending = await mount(1440, 900, { ...o, night: { v: 1, status: "pending", rows: [] } });
  same(await seen(pending.page), { say: "Tonight's ideas are not published yet.", note: "Enter a symbol above to build one on its live book.", panes: 0, lights: 0 }, "before the night is published the page says so and draws nothing");
  await pending.ctx.close();
  const none = await mount(1440, 900, { ...o, night: { ...night.body, rows: [], n: 0 } });
  P((await seen(none.page)).say === "No structure cleared the engine's checks tonight.", "a night with no idea is not a failure");
  await none.ctx.close();
  const down = await mount(1440, 900, { ...o, payoffs: 500 });
  same(await seen(down.page), { say: "Tonight's ideas could not be read.", note: "The request failed (HTTP 500). Retry", panes: 0, lights: 0 }, "a failed read says so and offers Retry");
  down.state.payoffs = 200;
  await down.page.click("#sgNote .ui-more");
  await down.page.waitForFunction(() => document.querySelectorAll("#sgList .lx-tr").length > 2, null, { timeout: 8000 }).catch(() => {});
  await settle(down.page, 200);
  P((await txt(down.page, "sgSay")) === sentence(rowsOf[0]) && (await seen(down.page)).note === "", "and Retry brings the page");
  await down.ctx.close();
  const bare = await mount(1440, 900, { ...o, card: 500 }), pos = await txt(bare.page, "sgPosB"), pic = await drawn(bare.page);
  P(pic && pic.pile === null && pic.win.length === 0 && /odds could not be read, so only the payoff is drawn\. Retry$/.test(pos), "WITHOUT THE CARD the payoff still stands on the stored legs, no chance is drawn, and it says why: " + pos.slice(-80));
  same(await facts(bare.page), wantFacts(rowsOf[0]), "with the stored figures");
  bare.state.card = 200;
  await bare.page.click("#sgPosB .ui-more");
  await bare.page.waitForFunction(() => window.__scene.geo && window.__scene.geo.lights > 0, null, { timeout: 8000 }).catch(() => {});
  P((await drawn(bare.page)).pile !== null, "and Retry brings the odds");
  await bare.ctx.close();
  const feed = await mount(1440, 900, { ...o, lab: 502 });
  await feed.page.click("#sgActs button");
  await feed.page.waitForFunction(() => !document.getElementById("sgNote").hidden, null, { timeout: 8000 }).catch(() => {});
  await settle(feed.page, 120);
  const kept = await seen(feed.page);
  P(kept.panes === 3 && kept.lights === 1 && kept.say === sentence(rowsOf[0]) && kept.note.startsWith(LEAD + ": ") && /did not answer/.test(kept.note) && kept.note.endsWith("Retry"), "A LIVE READ THAT FAILS LEAVES THE NIGHT'S PICTURE and says why with Retry: " + JSON.stringify(kept));
  P(feed.asked.filter((a) => a.startsWith("strategy")).length === 1, "one read of the feed, on the reader's own press: " + feed.asked.join(", "));
  await feed.page.fill("#sgTicker", "9x!");
  await feed.page.click(".sg-load");
  await settle(feed.page);
  P(/is not a symbol/.test((await seen(feed.page)).note) && await feed.page.locator("#sgTicker").getAttribute("aria-invalid") === "true" && feed.asked.filter((a) => a.startsWith("strategy")).length === 1, "what is no symbol is refused before any read");
  P(feed.errors.length === 0, "no page error: " + feed.errors.join(" | "));
  await feed.ctx.close();
}

const labBody = () => { const w = strategyWorld(NOW), url = (q) => new URL("https://x.test/api/flows/strategy?t=" + STRATEGY_TICKER + q); return { ctx: w("strategy", url("")), book: (e) => w("strategy", url("&expiry=" + e + "&engine=1")) }; };
function priced(family, expiry, legs, basis) {
  const b = labBody().book(expiry), e = b.engine, setup = Q.labSetup({ asOfMs: e.asOfMs, spot: e.spot, facts: e.facts, state: e.state, pLaw: e.pLaw, levels: e.levels, event: e.event, stale: e.stale, books: [{ fit: e.fits[0], rows: Q.bookRows(b.calls, b.puts, STRATEGY_TICKER) }] });
  const fam = Q.STRUCTURES.find((f) => f.id === family), built = legs || Q.structureLegs(setup, family, (Q.DELTA_TARGETS[family] || [{}])[0], expiry).legs;
  return { legs: built, res: Q.priceStructure(setup, { family: fam ? family : "custom", fam: fam ? null : { id: "custom", risk: "defined", dir: "neutral" }, expiry, legs: built.map((l) => ({ ...l, expiry })), dir: fam ? Q.familyDirection(fam, setup.state) : "neutral", basis }, { detail: true }) };
}
const legsRead = (page) => page.evaluate(() => Array.from(document.querySelectorAll(".sg-leg"), (r) => [r.querySelector(".sg-side").textContent, r.querySelector(".sg-step b").textContent, r.querySelector(".sg-strike b").textContent, r.querySelector(".sg-kind").textContent]));
const wantLegs = (legs, day = "Sep 18") => legs.map((l) => [l.side > 0 ? "Buy" : "Sell", String(l.qty), String(l.K), (l.type === "C" ? "call" : "put") + ", " + day]);
const wantLab = (r, basis = "fill") => { const c = r.price[basis] * LOT; return [[c < 0 ? "Pays you" : "Costs", cash(c)], ["Most it makes", r.profitUnbounded ? "no cap" : usd(r.maxProfit)], ["Most it loses", r.lossUnbounded ? "no floor" : usd(r.maxLoss)], ["Per dollar at risk", perDollar(r.score)], ["Grade", r.grade + " of 3"]]; };
const label = (page) => page.evaluate(() => Array.from(document.querySelectorAll("#sgRail .sg-handle"), (b) => [b.textContent, b.getAttribute("aria-valuenow"), b.getAttribute("role")]));

async function labBlock(o, P, same) {
  const { ctx, page, asked, errors } = await mount(1440, 900, { ...o, at: "?t=" + STRATEGY_TICKER + "&s=iron-condor" }), want = priced("iron-condor", "2026-09-18");
  P(asked.filter((a) => a.startsWith("strategy")).length === 2, "a symbol in the address is read: its expiries and one book");
  same([await facts(page), await legsRead(page)], [wantLab(want.res), wantLegs(want.legs)], "the structure is the engine's own, priced as the engine prices it");
  P((await txt(page, "sgSay")).startsWith(STRATEGY_TICKER + " iron condor averages " + usd(want.res.ev.p) + " a lot"), "and said in one line: " + await txt(page, "sgSay"));
  same((await label(page)).map((h) => [h[0], h[2]]), want.legs.slice().sort((a, b) => a.K - b.K).map((l) => [(l.side > 0 ? "+" : MINUS) + l.K + (l.type === "C" ? " call" : " put"), "slider"]), "a handle on each strike");
  const d = await drawn(page);
  P(d.winSide === "end" && d.win[0] === chance(want.res.prob.popP), "with its chance: " + d.win);
  const tiles = await page.evaluate(() => ({ n: document.querySelectorAll("#sgTiles .sg-tile").length, on: document.querySelector('#sgTiles [aria-checked="true"]').dataset.family, drawn: Array.from(document.querySelectorAll("#sgTiles .sg-tp")).every((p) => p.querySelector("svg path")), days: Array.from(document.querySelectorAll("#sgExp .sg-day"), (b) => [b.dataset.expiry, b.getAttribute("aria-checked"), b.classList.contains("is-in")]) }));
  P(tiles.n === Q.STRUCTURES.filter((f) => f.id !== "no-position").length && tiles.on === "iron-condor" && tiles.drawn, "every structure of the engine stands beside it as a small payoff: " + tiles.n);
  same(tiles.days.filter((q) => q[1] === "true").map((q) => q[0]), ["2026-09-18"], "and the expiry it chose");
  P(tiles.days.every(([e, , inside]) => { const n = Math.round((Date.parse(e) - Date.parse("2026-08-24")) / 864e5); return inside === (n >= 21 && n <= 45); }), "the ones inside its window brighter");
  await pick(page, 1, "#sgDirC");
  const up = await page.evaluate(() => Array.from(document.querySelectorAll("#sgTiles .sg-tile"), (b) => b.dataset.family));
  P(up.length > 2 && up.every((f) => Q.familyDirection(Q.STRUCTURES.find((q) => q.id === f), labBody().book("2026-09-18").engine.state) === "bull"), "Up keeps the ones that gain when it rises: " + up.join(", "));
  await pick(page, 0, "#sgDirC");
  await pick(page, 2, "#sgBasisC");
  same(await facts(page), wantLab(priced("iron-condor", "2026-09-18", want.legs, "natural").res, "natural"), "at the natural price everything is priced again");
  P(new URL(page.url()).searchParams.get("basis") === "natural", "and the address says so");
  await pick(page, 1, "#sgBasisC");
  await page.click('#sgTiles [data-family="long-call"]');
  await settle(page, 200);
  const call = await page.evaluate(() => document.querySelector('#sgExp [aria-checked="true"]').dataset.expiry), wc = priced("long-call", call);
  const away = Math.round((Date.parse(call) - Date.parse("2026-08-24")) / 864e5), window30 = Q.STRUCTURES.find((f) => f.id === "long-call").window;
  P(call !== "2026-09-18" && away >= window30.min && away <= window30.max, "a structure whose window the expiry is outside of moves to one inside it: " + call + ", " + away + " days");
  same([await facts(page), (await legsRead(page)).length], [wantLab(wc.res), 1], "and is priced there");
  await page.click('#sgExp [data-expiry="2026-10-16"]');
  await page.waitForFunction(() => /^Oct 16/.test(document.getElementById("sgPayT").textContent.replace("Profit or loss by ", "")), null, { timeout: 8000 }).catch(() => {});
  await settle(page, 120);
  same(await facts(page), wantLab(priced("long-call", "2026-10-16").res), "another expiry is read and priced");
  P(errors.length === 0, "no page error: " + errors.join(" | "));
  await ctx.close();
}

async function editBlock(o, P, same) {
  const { ctx, page, errors } = await mount(1440, 900, { ...o, at: "?t=" + STRATEGY_TICKER + "&s=put-credit-spread&expiry=2026-09-18" }), want = priced("put-credit-spread", "2026-09-18"), legs = want.legs.map((l) => ({ ...l }));
  same(await legsRead(page), wantLegs(legs), "the spread stands with its two legs");
  const priceIs = async (say, fam = "custom") => same(await facts(page), wantLab(priced(fam, "2026-09-18", legs).res), say);
  const strikes = labBody().book("2026-09-18").puts.filter((r) => r.bid > 0 && r.ask >= r.bid).map((r) => r.k), j = strikes.indexOf(legs[0].K);
  await page.click('.sg-leg[data-leg="0"] .sg-strike button:last-child');
  await settle(page);
  legs[0].K = strikes[j + 1];
  same((await legsRead(page))[0][2], String(legs[0].K), "a press moves a strike to the next listed one");
  await priceIs("and the whole position is priced again", "put-credit-spread");
  P(await page.evaluate(() => document.activeElement.closest('[data-leg="0"]') !== null), "the focus stays on the leg");
  await page.focus('#sgRail [data-leg="0"]');
  await page.keyboard.press("ArrowLeft");
  await settle(page);
  legs[0].K = strikes[j];
  same([(await legsRead(page))[0][2], (await label(page)).find((h) => h[1] === String(legs[0].K)) !== undefined], [String(legs[0].K), true], "the handle moves with the arrow keys");
  const box = await page.locator('#sgRail [data-leg="0"]').boundingBox(), from = legs[0].K, plot = await page.locator("#sgPayoff").boundingBox(), d = await drawn(page), px = (K) => plot.x + ((K - d.lo) / (d.hi - d.lo)) * plot.width;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(px(strikes[j - 1]) + 1, box.y + 8, { steps: 6 });
  await page.mouse.up();
  await settle(page, 120);
  legs[0].K = strikes[j - 1];
  same((await legsRead(page))[0][2], String(legs[0].K), "and under the pointer, stopping at a listed strike (" + from + " to " + legs[0].K + ")");
  await priceIs("priced as it stands", "put-credit-spread");
  await page.click('.sg-leg[data-leg="1"] .sg-step button:nth-of-type(2)');
  await settle(page);
  legs[1].qty = 2;
  P((await page.evaluate(() => document.querySelector('#sgTiles [aria-checked="true"]').dataset.family)) === "custom" && (await txt(page, "sgSay")).startsWith(STRATEGY_TICKER + " position "), "a changed count makes it a position of its own");
  await priceIs("priced by the same engine");
  const url = page.url(), q = new URL(url).searchParams;
  P(q.get("s") === "custom" && q.get("legs") === legs.map((l) => STRATEGY_TICKER + "260918" + l.type + String(l.K * 1000).padStart(8, "0") + "@" + (l.side < 0 ? "-" : "") + l.qty).join(",") && !/\d+\.\d\d/.test(q.get("legs")), "the address carries the contracts and never a price: " + q.get("legs"));
  await page.click("#sgAdd");
  await settle(page);
  const heard = await page.evaluate(() => (document.getElementById("fxLive") || {}).textContent || ""), cost = (await facts(page))[0];
  P((await legsRead(page)).length === 3 && /^Added Long 1 Sep 18 .* call\./.test(heard) && heard.includes(cost[0] === "Pays you" ? "Pays " + cost[1] : "Costs " + cost[1]), "a leg can be added, and is said with the price of the whole as it now stands: " + heard);
  await page.click('.sg-leg[data-leg="2"] .sg-side');
  await settle(page);
  same((await facts(page))[2], ["Most it loses", "no floor"], "a call sold bare has no floor and no figure");
  await page.click('.sg-leg[data-leg="2"] .sg-x');
  await settle(page);
  await priceIs("and removing it brings the position back");
  P(errors.length === 0, "no page error: " + errors.join(" | "));
  await ctx.close();
  const again = await mount(1440, 900, { ...o, at: new URL(url).search });
  same([await legsRead(again.page), await facts(again.page)], [wantLegs(legs), wantLab(priced("custom", "2026-09-18", legs).res)], "THE ADDRESS OPENED AGAIN is the same position on the book as it is now");
  await again.ctx.close();
}

async function fitBlock(o, P, same) {
  for (const [w, h] of [[1440, 900], [1440, 820], [2560, 1440], [1024, 768], [390, 844], [320, 640]]) for (const at of ["#idea=SYX203", "#idea=" + rowsOf.find((r) => r.end).t, "?t=" + STRATEGY_TICKER + "&s=iron-condor"]) {
    const { ctx, page, errors } = await mount(w, h, { ...o, at }), tag = w + "x" + h + (at[0] === "?" ? " lab" : " " + at.slice(6)), f = await fit(page), c = await cut(page);
    P(f.side <= 0 && (w < 900 || (f.down <= 0 && f.main <= 1)), tag + ": one screen on a desk and never sideways " + JSON.stringify(f));
    P(c.length === 0, tag + ": no text is cut or leaves its pane: " + c.slice(0, 4).join(" | "));
    P((await drawn(page)).pile.lights.length > 150, tag + ": the picture is drawn");
    same(await met(page), [], tag + ": no label of the picture stands on another");
    if (at[0] === "#") { const r = by.get(at.slice(6)), said = await page.evaluate(() => Array.from(document.querySelectorAll("#sgPayoff .po-tag"), (n) => n.textContent)); P(said.includes(usd(r.mp)), tag + ": and the best case is named on it: " + said.join(", ")); }
    const text = await page.evaluate(() => document.getElementById("sgMain").innerText);
    P(!/NaN|undefined|\bnull\b|UTC|GMT/.test(text) && !/(^|[\s(])-\d/.test(text) && !SAID.test(text), tag + ": no broken figure, no hyphen for a minus, no other clock");
    const rows = await page.evaluate(() => { const b = document.getElementById("sgPosB"), t = b.querySelector(".sg-heat"); return [b.scrollHeight - b.clientHeight, t.querySelectorAll("tbody tr:last-child td").length, t.getBoundingClientRect().bottom <= document.getElementById("sgPos").getBoundingClientRect().bottom]; });
    P(rows[0] <= 1 && rows[1] >= 5 && rows[2], tag + ": the table by price and day stands whole in its pane " + rows);
    if (w < 900) {
      const small = await page.evaluate((least) => Array.from(document.querySelectorAll("#sgMain button, #sgMain a, #sgMain input"), (b) => { const r = b.getBoundingClientRect(), a = getComputedStyle(b, "::after"), grow = a.content !== "none" && a.position === "absolute" ? -parseFloat(a.top || 0) * 2 : 0; return r.width && Math.min(r.width + grow, r.height + grow) < least ? b.className + " " + Math.round(r.width) + "x" + Math.round(r.height) : null; }).filter(Boolean), w < 360 ? 23.5 : 31.5);
      P(small.length === 0, tag + ": what a thumb presses is large enough: " + small.join(" | "));
      await page.evaluate(() => window.scrollTo(0, 99999));
      await settle(page);
      P(await page.evaluate(() => { const a = document.getElementById("sgPos").getBoundingClientRect().bottom, t = document.getElementById("fxTabs"), b = t && t.getClientRects().length ? t.getBoundingClientRect().top : innerHeight; return a <= b + 0.5; }), tag + ": the end of the page clears the tab bar");
      P(await page.evaluate(() => document.getElementById("sgTiles").scrollWidth > document.getElementById("sgTiles").clientWidth && !document.querySelector("#sgTiles").hidden), tag + ": the small payoffs lie in one line to swipe");
    }
    P(errors.length === 0, tag + ": no page error " + errors.join(" | "));
    await ctx.close();
  }
}

const BLOCKS = { night: nightBlock, choose: chooseBlock, states: statesBlock, lab: labBlock, edit: editBlock, fit: fitBlock };
class Stop extends Error {}
async function exercise(o, early, names) {
  const problems = [], P = (c, m) => { if (c) { checks++; return; } problems.push(m); if (early) throw new Stop(m); };
  const same = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); P(x === y, m + (x === y ? "" : " " + x + " != " + y)); };
  for (const n of names) { try { await BLOCKS[n](o, P, same); } catch (e) { if (!(e instanceof Stop)) problems.push(n + " threw: " + String(e && e.message).split("\n")[0]); if (early) return problems; } }
  return problems;
}

const MUTANTS = [
  ["night", "the page reads the feed when it opens", "  loadNight();\n})();", '  loadNight();\n  fetch("/api/flows/strategy?t=SYX101");\n})();'],
  ["night", "the band printed the wrong way round", 'strong(whole(P.band[0])), " to ", strong(whole(P.band[1]))', 'strong(whole(P.band[1])), " to ", strong(whole(P.band[0]))'],
  ["night", "a number where there is no cap", 'P.pu ? "no cap" : P.maxP === null ? DASH : whole(P.maxP), P.pu', 'P.maxP === null ? "+$0" : whole(P.maxP), P.pu'],
  ["night", "the mid sold as the fill", "cost: row.cost * LOT, maxP", "cost: (row.cost - 0.05) * LOT, maxP"],
  ["night", "the options' chance in the model's place", "w = isNum(P.popP) === null ? P.popQ : P.popP, win", "w = P.popQ, win"],
  ["night", "the lights drawn from the options' odds", "p: laws && laws.p ? bell(laws.p,", "p: laws && laws.p ? bell(laws.q,"],
  ["night", "the lower volatility shown as unchanged", 'basis: "fill", vol: 1,', 'basis: "fill", vol: 0,'],
  ["night", "a share's strike read as a put", "norm = legs.map((l) => ({ type: l.type, K: l.K, side: l.side, qty: l.qty })), many", 'norm = legs.map((l) => ({ type: l.type === "S" ? "P" : l.type, K: l.K || 0, side: l.side, qty: l.qty })), many'],
  ["night", "a calendar drawn as if both legs ended together", "if (!many && P.cost !== null)", "if (P.cost !== null)"],
  ["night", "days run upward in the table", 'j === 0 ? "Now" : j === last', 'j === last ? "Now" : j === 0'],
  ["night", "the ideas sorted by the page", "    el.table.set(rows);\n  }\n\n  function allIdeas", "    el.table.set(rows.slice().reverse());\n  }\n\n  function allIdeas"],
  ["night", "a card asked for on every press", "    if (night.cards.has(t)) return;\n", ""],
  ["choose", "a pressed idea never kept in the address", 'night.pinned && night.sel ? "#idea=" + encodeURIComponent(night.sel) : ""', '""'],
  ["choose", "an address with an idea ignored", 'if (asked && st.mode === "ideas")', "if (false)"],
  ["night", "a code printed for a reason", "const gradeText = (c) => GRADE_WHY[c]", "const gradeText = (c) => c || GRADE_WHY[c]"],
  ["choose", "the average at the natural price is the one at the fill", "evNat: v.lead.ev.pNatural", "evNat: v.lead.ev.p"],
  ["choose", "the reading stays when the keys let go", 'm.classList.toggle("is-read", Boolean(q));', 'if (q) m.classList.add("is-read"); else return;'],
  ["choose", "a cent of rounding read as a loss at the breakeven", "v = Math.abs(raw) < 0.02 ? 0 : raw;", "v = raw - 0.01;"],
  ["states", "a failed live read empties the page", 'if (f && night.state === "ok") { st.mode = "ideas"; st.fell = f; seg(0); }', ""],
  ["states", "a missing card passed off as no odds at all", "if (!card) return P;", "if (!card) return { ...P, popP: 0.5, popQ: 0.5, res: null, setup: null, state: \"ok\" };"],
  ["states", "Retry after a failed night does nothing", 'night.state = "wait"; paint(); loadNight();', 'night.state = "wait"; paint();'],
  ["states", "a night not yet published called empty", 'body.status !== "ok" ? "pending" : body.rows.length', "body.rows.length"],
  ["states", "a bad symbol sent on", "if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(t)) {\n      status(", "if (false) {\n      status("],
  ["lab", "the mid priced under the fill's name", 'basis: st.basis === "fill" ? undefined : st.basis,', 'basis: "mid",'],
  ["lab", "the structure kept on an expiry outside its window", "if (!fits && st.ctx)", "if (false)"],
  ["lab", "Up shows the ones that gain when it falls", "({ bull: 1, bear: 2 }[", "({ bull: 2, bear: 1 }["],
  ["lab", "the window's expiries not marked", '(inside ? " is-in" : "")', '""'],
  ["edit", "a step skips a strike", "onclick: () => step(1) }", "onclick: () => step(2) }"],
  ["edit", "a moved strike not priced again", "    l.K = K;\n    st.moved = true;\n    price();", "    l.K = K;\n    st.moved = true;"],
  ["edit", "a dragged strike stops between listings", "K = snapTo(l, el.X.inv(px));", "K = Math.round(el.X.inv(px) * 100) / 100;"],
  ["edit", "a sold leg written as bought", '"@" + (l.side < 0 ? "-" : "") + l.qty', '"@" + l.qty'],
  ["edit", "a changed count still called the structure", "    toCustom();\n    reprice();\n    said(l.qty > 0", "    reprice();\n    said(l.qty > 0"],
  ["edit", "the focus lost after a press", "if (b) b.focus({ preventScroll: true }); }\n  }\n\n  function trim", "}\n  }\n\n  function trim"],
  ["edit", "an added leg said before it is priced", 'reprice();\n    said("Added " + legName(l));', 'said("Added " + legName(l));\n    reprice();'],
  ["edit", "an uncovered call given a floor", "lu: r ? r.lossUnbounded", "lu: r ? false"],
];
const PIC_MUTANTS = [
  ["night", "a loss lit as a gain", 'tone: v > 0 ? "up" : v < 0 ? "down" : "white", k: 0.62', 'tone: "up", k: 0.62', false],
  ["night", "outcomes past the ends not said", "if (pile && hl >= 92) for", "if (false) for", true],
  ["night", "profit drawn downward", "      const Y = (v) => floor - (", "      const Y = (v) => top + (", true],
  ["fit", "no room kept for the names of the legs", "Math.max(narrow || d.edit ? 32 : 30, (deep + 23 - HEAD * floor) / (1 - HEAD))", "(narrow || d.edit ? 32 : 30)", true],
  ["night", "a stored price called the one now", 'spot = "last " + F.px(d.spot)', 'spot = "now " + F.px(d.spot)', true],
  ["night", "a breakeven left out", "for (const b of d.be || []) {", "for (const b of (d.be || []).slice(1)) {", true],
  ["choose", "the keys walk the wrong way", "Home: d.lo, End: d.hi", "Home: d.hi, End: d.lo", true],
];
const CSS_MUTANTS = [
  ["fit", "the end of the page under the tab bar", "@media (min-width: 900px) {\n  .flows-body[data-flows-page=\"strategy\"] .flows-main { padding-bottom: 12px; }\n}", ".flows-body[data-flows-page=\"strategy\"] .flows-main { padding-bottom: 12px; }"],
  ["fit", "four legs push the table out of its pane", ".is-tight .sg-leg { height: 25px; }", ".is-tight .sg-leg { height: 40px; }"],
];

browser = await launch();
const only = process.env.SG_PLANT ? new RegExp(process.env.SG_PLANT) : null, blocks = Object.keys(BLOCKS).filter((k) => !process.env.SG_BLOCK || new RegExp(process.env.SG_BLOCK).test(k));
if (PART[0] === 0) { const bad = await exercise({}, false, blocks); eq(bad, [], "THE SHIPPED PAGE passes the whole exercise: " + bad.slice(0, 8).join("\n   ")); }
const PLANTS = [...MUTANTS.map(([block, name, from, to]) => ({ block, name, from, to, of: "js" })), ...PIC_MUTANTS.filter((p) => p[4]).map(([block, name, from, to]) => ({ block, name, from, to, of: "pic" })), ...CSS_MUTANTS.map(([block, name, from, to]) => ({ block, name, from, to, of: "css" }))], SOURCE = { js: JS, pic: PIC, css: CSS };
for (const p of PLANTS) ok(SOURCE[p.of].split(p.from).length === 2 && p.from !== p.to, "the planted build changes the page exactly once: " + p.name);
const missed = [];
for (const [i, p] of PLANTS.entries()) {
  if (i % PART[1] !== PART[0] || (only && !only.test(p.name))) continue;
  const bad = await exercise({ [p.of]: SOURCE[p.of].replace(p.from, p.to) }, true, [p.block]);
  if (process.env.SG_SAY) console.log("  " + p.name + " -> " + String(bad[0]).slice(0, 170));
  if (bad.length) checks++; else missed.push(p.name);
}
eq(missed, [], "EVERY PLANTED WRONG BUILD IS CAUGHT: " + missed.join("; "));
await browser.close();
console.log(`\u2713 flows-strategy-render${PART[1] > 1 ? ` (part ${PART[0] + 1} of ${PART[1]})` : ""}: ${checks} assertions; ${PURE_PLANTS.length + PLANTS.length} planted wrong builds`);
