import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { ATTRIB, yearBin } from "../shared/flows-attrib.js";
import { formatFixed } from "../shared/flows-display-round.js";
import { phaseAt } from "../shared/flows-freshness.js";
import { earningsState } from "../shared/flows-horizon.js";
import { phaseView } from "../shared/flows-live-worker.js";
import { memberShell } from "../shared/flows-member-shell.js";
import * as PAGES from "../shared/flows-pages.js";
import { launch } from "./lib/browser.mjs";
import * as FX from "./lib/moves-fixture.mjs";
import { stepper } from "./lib/virtual-clock.mjs";
import { makeRng } from "./truth/rng.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OWN = "/assets/js/flows-moves-own.js", MOVES = "/assets/js/flows-moves.js", SCENE = "/assets/js/flows-lux-moves.js", CSS = "/assets/css/flows-moves.css";
const ONLY = process.env.OWN_ONLY ? new RegExp(process.env.OWN_ONLY) : null, SHOW = process.env.OWN_SHOW;
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const file = (p) => readFileSync(path.join(ROOT, p.slice(1)), "utf8");
const plain = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v)), same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b)), near = (a, b, e) => Math.abs(a - b) <= e;
const once = (src, from, to) => { const n = src.split(from).length - 1; if (n !== 1) throw new Error("planted build did not apply: " + JSON.stringify(from.slice(0, 70)) + " matched " + n + " times"); return src.replace(from, () => to); };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], dayOf = (d) => MONTHS[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10);
const pct = (v, dp) => formatFixed(v, { dp, shift: 2, suffix: "%", plus: true }), signed = (v) => formatFixed(v, { dp: 1, plus: true }), DASH = "\u2014";
const words = (t) => String(t).split(/(?<=[.!?;]) /).every((x) => x.trim().split(/\s+/).length <= 14);
const HTML = PAGES.designShell(memberShell(PAGES.movesPage({ username: "test" }), { slug: "moves", on: true, exportOpen: true, exportsOn: true }), true);

const LIST = FX.names(150), BODY = FX.universe(LIST), KNOWN = new Map(FX.decoded(BODY).map((k) => [k.t, k])), MARKET = "SPY", N = 251;
const year = new Array(2 * (ATTRIB.YEAR_EDGE / ATTRIB.YEAR_STEP) + 2).fill(0);
{ const rng = makeRng("own:year"); for (let i = 0; i < 40000; i++) year[yearBin(rng.normal() * (rng.uniform() < 0.1 ? 2.2 : 0.95))]++; }
const UNSURE = { MIDUP: 4, N003: 30 };
const PLANTED = { BIGUP: 4.35, N001: 2.05, N002: -3.15, N003: 0.02, BIGDN: -3.62, MIDUP: 2.4, EARNUP: 5.2, FLAT: 0, EDGE: -2.0, NOSIG: 1.99, NOIV: 3.0 };
function ownBody({ live = false, readAt = null, day = FX.NIGHT, seed = "own:night", over = {}, most = Infinity } = {}) {
  const rng = makeRng(seed), rows = BODY.t.filter((t) => t !== MARKET && t !== "NOCAP").map((t, i) => {
    const unsplit = i % 47 === 5, usual = 0.006 + rng.uniform() * 0.02, z = Object.hasOwn(over, t) ? over[t] : Object.hasOwn(PLANTED, t) ? PLANTED[t] : Math.round(rng.normal() * 105) / 100, held = Math.max(-most, Math.min(most, z)), own = Math.round(held * usual * 1e4), rest = Math.round(rng.normal() * 90);
    return { t, z: unsplit ? null : Math.round(held * 100), own: unsplit ? null : own, chg: own + rest, span: unsplit ? null : Object.hasOwn(UNSURE, t) ? Math.abs(own) + UNSURE[t] : Math.min(12 + (i % 40), Math.max(1, Math.abs(own) - 1)), o2: t === "MIDUP" ? null : i % 13, o3: t === "BIGUP" ? 0 : i % 4, n: N };
  });
  const col = (k) => rows.map((r) => r[k]);
  return { status: "ok", day, live, readAt, fitted: FX.NIGHT, market: { t: MARKET, chg: 63 }, t: col("t"), z: col("z"), own: col("own"), chg: col("chg"), span: col("span"), o2: col("o2"), o3: col("o3"), n: col("n"), year, reacted: [] };
}
const NIGHT = ownBody();
const rowsOf = (b) => b.t.map((t, i) => (b.z[i] === null ? null : { t, day: b.day, m: b.z[i] / 100, a: Math.abs(b.z[i]) / 100, own: b.own[i] / 1e4, chg: b.chg[i] / 1e4, span: b.span[i] / 1e4, o2: b.o2[i], o3: b.o3[i], n: b.n[i], k: KNOWN.get(t) })).filter(Boolean);
const NIGHTS = [FX.NIGHT, ...BODY.ahead], eventful = (x) => !["clear", "undated"].includes(earningsState(x.k, BODY.hz, NIGHTS.indexOf(x.day)));
const often = (x) => { const level = x.a >= 3 ? 3 : x.a >= 2 ? 2 : 0, hits = level === 3 ? x.o3 : x.o2; return !level ? DASH + " under 2x" : !Number.isInteger(hits) ? DASH + " no count" : hits ? "1 in " + Math.round(x.n / hits) : "none in " + x.n; };
const ordered = (rows) => rows.slice().sort((a, b) => b.a - a.a || (a.t < b.t ? -1 : 1));

const load = (src) => { const ctx = { Math, Number, Array, Object, String, Date, JSON, Map, Set }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx); return ctx.__MovesOwnTest; };
const PURE = file(OWN);
function battery(M) {
  const bad = [], rule = (name, pass) => { if (pass !== true) bad.push(name); };
  const got = plain(M.rowsOf(NIGHT, KNOWN, () => ({ event: false }))), want = rowsOf(NIGHT);
  rule("EVERY SPLIT NAME BECOMES ONE ROW with its own part, its size in usual days and its place in the universe, and an unsplit one none", got.length === want.length && got.length < NIGHT.t.length && got.every((r, i) => { const w = want[i]; return r.t === w.t && near(r.m, w.m, 1e-12) && near(r.own, w.own, 1e-12) && near(r.chg, w.chg, 1e-12) && near(r.span, w.span, 1e-12) && r.sure === Math.abs(w.own) > w.span && r.sector === w.k.sector && r.cap === w.k.cap; }));
  const x = (a, o = {}) => ({ t: "Q", a, m: a, z: a, o2: 9, o3: 2, n: 250, event: false, ...o });
  rule("HOW OFTEN counts at the size the move reached, in the name's own sessions", M.rarity(x(1.99)) === null && M.rarity(x(2)).short === "1 in 28" && M.rarity(x(3)).short === "1 in 125" && M.rarity(x(3.4, { o3: 0 })).short === "none in 250" && M.rarity(x(2.5, { o2: null })) === null && M.rarity(x(2.5, { o2: 251 })) === null && M.rarity(x(2)).text === "2 usual days or more on its own: 9 of its last 250 sessions");
  rule("a missing count and a small move are two reasons", M.whyShort(x(1.2)) === "under 2x" && M.whyShort(x(2.4, { o2: null })) === "no count" && M.why(x(1.2)) !== M.why(x(2.4, { o2: null })));
  rule("THE TEST KEEPS REPORTS OUT, counts the small moves in and adds one to every count", M.sig(x(3.1)).p === 3 / 251 && M.sig(x(2.1)).p === 10 / 251 && M.sig(x(1)).p === 1 && M.sig(x(3.1, { event: true })).p === null && M.sig(x(3.1, { event: true })).state === "event" && M.sig(x(3.1, { event: undefined })).state === "unplaced" && M.sig(x(3.1, { o3: null })).p === null);
  const usual = M.usual(want.map((w) => ({ ...w, event: false })), () => ({ two: { up: 1, down: 1 }, three: { up: 0, down: 0 } }));
  rule("an ordinary day has as many as the names' own years hold", near(usual.two.want, want.reduce((a, w) => a + (Number.isInteger(w.o2) ? w.o2 / w.n : 0), 0), 1e-9) && near(usual.three.want, want.reduce((a, w) => a + (Number.isInteger(w.o3) ? w.o3 / w.n : 0), 0), 1e-9) && M.usual([], () => null) === null);
  const f = M.curve(year), all = year.reduce((a, b) => a + b, 0), inner = year.slice(1, -1), spline = (t) => { const a = Math.abs(t); return a < 1 ? (4 - 6 * a * a + 3 * a ** 3) / 6 : a < 2 ? (2 - a) ** 3 / 6 : 0; };
  rule("THE CURVE IS THE NAMES' OWN DAYS, smoothed and no more", [-3.3, -1.1, -0.2, 0, 0.4, 1.7, 2.9].every((z) => near(f(z), inner.reduce((a, c, i) => a + (c / all / ATTRIB.YEAR_STEP) * spline((z - (-ATTRIB.YEAR_EDGE + (i + 0.5) * ATTRIB.YEAR_STEP)) / ATTRIB.YEAR_STEP), 0), 1e-9)) && M.curve(null) === null && M.curve([1, 2]) === null && M.curve(year.map(() => 0)) === null);
  rule("each night without a split says which", M.lack(NIGHT) === null && /after the next nightly run/.test(M.lack({ status: "pending" })) && /too few sessions/.test(M.lack({ status: "thin" })) && /could not be read/.test(M.lack({ status: "constructor" })) && /could not be read/.test(M.lack(null)));
  const now = Date.parse("2026-10-19T15:00:00Z"), at = (min) => ({ live: true, readAt: new Date(now - min * 6e4).toISOString() });
  rule("live rows are asked for again a minute after the next are due, a night's every five minutes, and none once the market is closed", M.due(at(6), now, true) === 10 * 6e4 && M.due(at(40), now, true) === 6e4 && M.due({ live: false }, now, true) === 5 * 6e4 && M.due(at(6), now, false) === null);
  rule("no sentence runs past fourteen words", [...plain(M.INFO), M.BELOW, ...["pending", "thin", "x"].map((s) => M.lack({ status: s })), M.why(x(1)), M.why(x(2.2))].every(words));
  return bad;
}
{
  const bad = battery(load(PURE));
  assert.deepEqual(bad, [], "the view's own reading breaks a rule: " + bad.join(" | "));
  checks += 10;
}
for (const [name, from, to] of [
  ["an unsplit name drawn at zero", "if (z === null || own === null || chg === null) return null;", "if (chg === null) return null;"],
  ["a three-times move counted at two", "const levelOf = (x) => (x.a >= 3 ? 3 : x.a >= 2 ? 2 : 0);", "const levelOf = (x) => (x.a >= 2 ? 2 : 0);"],
  ["a count of none told as one in the year", '"none in " + x.n, text', '"1 in " + x.n, text'],
  ["a report's move put to the test", 'if (x.event === true) return { ...out, state: "event", level: null };', ""],
  ["a range that holds zero taken as a decided sign", "sure: span === null || Math.abs(own) > span", "sure: true"],
  ["a chance of nothing", "p: (hits + 1) / (x.n + 1)", "p: hits / x.n"],
  ["small moves left out of the correction", 'if (!level) return { ...out, state: "below", p: 1 };', 'if (!level) return { ...out, state: "below", p: null };'],
  ["an ordinary day counted for one name", 'reduce((a, x) => a + (x.n > 0 && Number.isInteger(x[key]) ? x[key] / x.n : 0), 0)', 'reduce((a, x) => Math.max(a, x.n > 0 && Number.isInteger(x[key]) ? x[key] / x.n : 0), 0)'],
  ["a bell drawn for the names' own days", "return (z) => { const u", "return (z) => { return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI); const u"],
  ["a thin night told as one not read", 'Object.hasOwn(LACK, body.status) ? body.status : "unreadable"', '"unreadable"'],
  ["live rows never asked for again", "return Number.isFinite(at) ? Math.max(SLACK_MS, at + CADENCE_MS + SLACK_MS - now) : AGAIN_MS;", "return Number.isFinite(at) ? null : AGAIN_MS;"],
]) {
  let bad;
  try { bad = battery(load(once(PURE, from, to))); } catch (e) { if (/planted build/.test(e.message)) throw e; bad = ["it threw: " + e.message]; }
  assert.ok(bad.length > 0 && !/^it threw/.test(bad[0]), `PLANTED, ${name}: ${bad[0] || "no rule caught it"}`);
  if (SHOW) console.log("  planted " + name + ": " + bad[0]);
  planted++;
}
ok(/<i hidden data-defer="own" data-src="[^"]+flows-moves-own\.js\?v=\d+"><\/i>/.test(HTML) && !/<script[^>]+flows-moves-own/.test(HTML), "the view's file is declared as its own group and is not on the page until it is asked for");

{
  const scene = (src) => { const ctx = { Math, Number, Array, Object, String, JSON, Map, Set }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx); return ctx.__MovesSceneTest.toneOf; };
  const holds = (tone) => tone({ z: 2.4, sure: false }) === "flat" && tone({ z: 2.4, sure: true }) === "up" && tone({ z: -2.4 }) === "down" && tone({ z: 0 }) === "flat";
  ok(holds(scene(file(SCENE))), "THE PICTURE LEAVES AN OPEN SIGN GREY, and a decided one its colour");
  ok(!holds(scene(once(file(SCENE), 'q.sure === false ? "flat" : ', ""))), "PLANTED, a light coloured by a sign its range leaves open");
  planted++;
}

const CLOSED = Date.parse("2026-10-16T22:10:00Z"), OPEN = Date.parse("2026-10-19T15:00:00Z"), MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };
const CLOSES = (t) => Array.from({ length: 60 }, (_, i) => (i < 18 ? 200 - i : 40 + i) + (t.length % 3));
async function visit(browser, { size = [1440, 820], now = CLOSED, own = () => ({ body: NIGHT }), hash = "#view=own", patch = {}, phone = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: "reduce", hasTouch: phone, isMobile: phone }), page = await ctx.newPage();
  const W = { page, asked: [], errors: [], gone: 0, now: () => now + W.gone, close: () => ctx.close() };
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => W.errors.push(String(e.message)));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url()), json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "X-Server-Now": String(W.now()), "X-Payload-Updated": String(Date.parse(FX.GENERATED_AT)) }, body: JSON.stringify(body) });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: patch[u.pathname](readFileSync(f, "utf8")) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/rt/")) return json({ error: { code: "rt_off" } }, 404);
    if (!u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
    W.asked.push(u.pathname.replace("/api/flows/", "") + u.search);
    if (u.pathname === "/api/flows/universe") return json(BODY);
    if (u.pathname === "/api/flows/relations") { const a = await own(W); return json(a.body, a.status || 200); }
    if (u.pathname === "/api/flows/now") return json({ status: "ok", serverNow: W.now(), phase: phaseView(phaseAt(W.now())), keys: {} });
    if (u.pathname === "/api/flows/closes") return json({ names: Object.fromEntries(u.searchParams.get("t").split(",").map((t) => [t, { c: CLOSES(t) }])) });
    if (u.pathname === "/api/flows/card") return json(FX.CARD(u.searchParams.get("t")));
    return json({ status: "pending" });
  });
  await page.clock.install({ time: new Date(now) });
  W.run = await stepper(page, W, { step: 200, rest: 30 });
  await page.goto("https://example.test/flows/moves/" + hash, { waitUntil: "load" });
  W.until = async (test, arg, most = 160) => { for (let i = 0; i < most; i++) { if (await page.evaluate(test, arg)) return true; W.gone += 100; await page.clock.runFor(100); await page.waitForTimeout(30); } return false; };
  return W;
}
const drawn = (w) => w.until(() => document.getElementById("mv").dataset.view === "own" && document.querySelectorAll("#mvField .mv-tail-n").length === 2 && document.querySelectorAll("#mvNow .lx-tb .lx-tr").length > 3);
const read = (w) => w.page.evaluate(() => {
  const flat = (n) => (n ? n.textContent.replace(/\s+/g, " ").trim() : null), id = (k) => document.getElementById(k), se = document.scrollingElement, svg = id("mvField").querySelectorAll("svg"), last = svg[svg.length - 1];
  const line = last ? [...last.querySelectorAll("path")].map((p) => p.getAttribute("d")).filter((d) => d && (d.match(/L/g) || []).length > 60)[0] : null, cut = [];
  for (const e of id("mv").querySelectorAll("*")) {
    if (e.closest("svg, canvas, select, .visually-hidden, .tl-scroll") || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const c = getComputedStyle(e), r = e.getBoundingClientRect(), pane = e.closest(".ui-mod"), b = pane && pane.getBoundingClientRect();
    if (c.visibility === "hidden" || r.width < 2 || r.height < 2) continue;
    if (c.display !== "inline" && c.overflowX !== "visible" && c.textOverflow !== "ellipsis" && e.scrollWidth > e.clientWidth + 1) cut.push("cut " + flat(e).slice(0, 40));
    if (b && (r.right > b.right + 1 || r.left < b.left - 1)) cut.push("outside " + flat(e).slice(0, 40));
  }
  return {
    tabs: [...document.querySelectorAll("#mvView .ui-seg-i")].map(flat), on: flat(document.querySelector('#mvView .ui-seg-i[aria-selected="true"], #mvView .ui-seg-i[aria-pressed="true"], #mvView .ui-seg-i[aria-checked="true"]')), hash: location.hash, stamp: flat(id("mvStamp")), say: flat(id("mvSay")), retry: [...id("mvSay").querySelectorAll("button, a")].map(flat), facts: [...document.querySelectorAll("#mvFacts .mv-fact")].map((r) => [flat(r.querySelector("dt")), flat(r.querySelector("dd"))]),
    title: flat(id("mvHeroT")), count: flat(id("mvCount")), legend: flat(id("mvHeroM")), label: id("mvField").getAttribute("aria-label"), tails: [...document.querySelectorAll("#mvField .mv-tail")].map((g) => [...g.querySelectorAll("text")].map(flat)), note: flat(document.querySelector("#mvField .mv-priced")), line, H: last ? last.viewBox.baseVal.height : 0,
    head: flat(id("mvNowH")), cols: [...document.querySelectorAll("#mvNow .lx-th [data-k], #mvNow .lx-tb [role=columnheader]")].map(flat), rows: [...document.querySelectorAll("#mvNow .lx-tb .lx-tr")].filter((r) => r.getClientRects().length).map((r) => { const g = (k) => flat(r.querySelector('[data-k="' + k + '"]')); return { t: flat(r.querySelector(".lx-tk")), chg: g("chg"), own: g("own"), m: g("m"), how: g("how"), rng: g("rng"), ev: g("ev"), sp: g("im"), td: g("td"), tone: (r.querySelector('[data-k="m"]') || { dataset: {} }).dataset.tone || null, label: r.querySelector(".lx-go").getAttribute("aria-label"), h: r.getBoundingClientRect().height }; }),
    card: { t: flat(id("mvCardT")), days: [...document.querySelectorAll(".mv-dn .lx-pair")].map(flat), parts: [...document.querySelectorAll(".mv-pt")].map((e) => [...e.children].map(flat)), kv: Object.fromEntries([...document.querySelectorAll(".mv-kvs .kv")].map((r) => [flat(r.querySelector("dt")), flat(r.querySelector("dd"))])), say: flat(document.querySelector('[data-k="say"]')), sig: flat(document.querySelector('[data-k="sig"]')) },
    panes: [...document.querySelectorAll("#mv .ui-mod")].filter((e) => e.getClientRects().length).length, foot: flat(id("mvFnote")), side: se.scrollWidth - innerWidth, down: se.scrollHeight - innerHeight, cut,
  };
});

function flagged(rows) {
  const p = rows.map((x) => { if (eventful(x)) return null; const level = x.a >= 3 ? 3 : x.a >= 2 ? 2 : 0, hits = level === 3 ? x.o3 : x.o2; return !level ? 1 : Number.isInteger(hits) ? (hits + 1) / (x.n + 1) : null; }), kept = p.filter((v) => v !== null).sort((a, b) => a - b);
  let cut = -1;
  kept.forEach((v, i) => { if (v <= (0.1 * (i + 1)) / kept.length + 1e-15) cut = i; });
  return { m: kept.length, tested: p.filter((v, i) => v !== null && rows[i].a >= 2).length, flagged: cut + 1 };
}

const UNTIL = "Below, every move in its implied day.";
const stood = (w) => w.until(() => document.getElementById("mvHeroT").textContent.trim() === "Every name" && document.querySelectorAll("#mvField .mv-tail").length === 2 && document.querySelectorAll("#mvNow .lx-tb .lx-tr").length > 5 && [...document.querySelectorAll("#mvFacts .mv-fact dt")].some((e) => e.textContent.trim() === "Against priced"));
function standIn(rule, g, where) {
  rule(where + "NO BLACK PAGE STANDS UNDER THE SENTENCE: the day is there on the scale options priced, under that scale's own names", g.on === "On its own" && /view=own/.test(g.hash) && g.panes === 3 && g.title === "Every name" && g.head === "Largest moves" && g.rows.length > 5 && g.tails.length === 2 && g.tails.every((t) => /^options priced \d+$/.test(t[2])) && g.facts.some(([k]) => k === "Against priced"));
  rule(where + "and nothing on it is called a name's own", g.rows.every((r) => r.own === null && !/on its own|usual days/.test(r.label)) && !/on its own|own part|usual/.test([g.legend, g.label, g.foot, g.card.days.join(" ")].join(" ")));
  rule(where + "nothing is cut, on one screen", g.side <= 0 && g.down <= 0 && g.cut.length === 0);
}

function viewRules(rule, g, b, where, o = {}) {
  const rows = rowsOf(b), up = rows.filter((x) => x.m > 2).length, down = rows.filter((x) => x.m < -2).length, usual = rows.reduce((a, x) => a + (Number.isInteger(x.o2) ? x.o2 / x.n : 0), 0), far = rows.filter((x) => x.a > 3).length, usual3 = rows.reduce((a, x) => a + (Number.isInteger(x.o3) ? x.o3 / x.n : 0), 0), mid = rows.map((x) => x.m).sort((p, q) => p - q), median = (mid[(mid.length - 1) >> 1] + mid[mid.length >> 1]) / 2, int = (v) => String(Math.round(v));
  rule(where + "THE SENTENCE COUNTS THE NAMES THAT MOVED ON THEIR OWN beside what an ordinary day has", g.say === (up + down) + " of " + rows.length + " names moved past two usual days on their own; an ordinary day has " + int(usual) + ".");
  rule(where + "the stamp is the split's own day and time", g.stamp === "Session " + dayOf(b.day) + (b.live ? " \u00b7 " + new Date(Date.parse(b.readAt) + 3 * 36e5).toISOString().slice(11, 16) + " TRT" : " \u00b7 at the close"));
  const fact = Object.fromEntries(g.facts);
  rule(where + "the facts are the rows' own", fact[MARKET] === pct(b.market.chg / 1e4, 1) && fact["Beyond three"] === far + (usual3 < 1 ? "" : ", usual " + int(usual3)) && fact.Median === signed(median) && fact.Rose === String(rows.filter((x) => x.m > 0).length) && fact.Fell === String(rows.filter((x) => x.m < 0).length));
  rule(where + "THE TAILS OF THE PICTURE carry the same counts, and what is usual", same(g.tails, [[String(down), "fell more than two", "usually " + int(usual / 2)], [String(up), "rose more than two", "usually " + int(usual / 2)]]) && g.title === "On its own" && g.count === rows.length + " names");
  if (g.line) {
    const pts = [...g.line.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]), base = Math.max(...pts.map((p) => p[1])), peak = Math.min(...pts.map((p) => p[1])), mean = pts.reduce((a, p) => a + p[0] * (base - p[1]), 0) / pts.reduce((a, p) => a + base - p[1], 0), wide = Math.sqrt(pts.reduce((a, p) => a + (p[0] - mean) ** 2 * (base - p[1]), 0) / pts.reduce((a, p) => a + base - p[1], 0)), half = pts.filter((p) => base - p[1] > (base - peak) / 2), full = half[half.length - 1][0] - half[0][0];
    rule(where + "THE CURVE HAS THE FAT TAILS OF THEIR OWN YEAR, not a bell's", full / wide < 2.2);
  } else rule(where + "the curve is drawn", false);
  const want = ordered(rows.filter((x) => !eventful(x)));
  rule(where + "THE LIST RUNS BY THE OWN PART IN USUAL DAYS, reports kept out of it", g.head === "On their own" && g.rows.length > 3 && g.rows.every((r, i) => r.t === want[i].t));
  rule(where + "EACH ROW'S FIGURES ARE THE SPLIT'S: the day, its own part, its size and how often", g.rows.every((r, i) => { const x = want[i]; return (r.chg === null || r.chg === pct(x.chg, 1)) && r.own === pct(x.own, 2) && r.m === signed(x.m) && (r.how === null || r.how === often(x)) && (r.rng === null || r.rng === "\u00b1" + formatFixed(x.span, { dp: 2, shift: 2, suffix: "%" })) && r.tone === (x.m === 0 || Math.abs(x.own) <= x.span ? "mut" : x.m > 0 ? "up" : "down") && r.td === null; }));
  const some = want.some((x) => !often(x).startsWith(DASH));
  rule(where + "HOW OFTEN STANDS ONLY WHERE A NAME OF THE LIST HAS A COUNT, and each own part's range where none has", some ? o.slim || g.rows.every((r) => r.how !== null) : g.rows.every((r) => r.how === null && (o.slim || r.rng !== null)));
  if (g.rows.some((r, i) => Math.abs(want[i].own) <= want[i].span)) rule(where + "A SIGN THE SPLIT LEAVES OPEN is left uncoloured in the list and said to be open", g.rows.every((r, i) => /Its sign is not decided\./.test(r.label) === Math.abs(want[i].own) <= want[i].span));
  else if (o.open) rule(where + "a row whose sign is open is on the list", false);
  rule(where + "a row is spoken with both figures", g.rows.every((r, i) => r.label.includes(signed(want[i].m) + " usual days on its own, " + pct(want[i].own, 2) + " in a day of " + pct(want[i].chg, 2) + ".")));
  const test = flagged(rows);
  rule(where + "the foot says who was not split and what the correction left", g.foot.includes(b.t.length - rows.length + " names are not split: too few of the group priced, or no price.") && g.foot.includes(test.tested ? "Corrected for " + test.m + " names, " + test.flagged + " of " + test.tested + " large moves" + (test.flagged === 1 ? " stands out." : " stand out.") : "Outside a report, no name moved two usual days."));
  if (SHOW && (g.side > 0 || g.cut.length || (o.one && g.down > 0))) console.log(JSON.stringify({ where, side: g.side, down: g.down, cut: g.cut }));
  rule(where + "nothing is cut or runs sideways" + (o.one ? ", and the page is one screen" : ""), g.side <= 0 && g.cut.length === 0 && (!o.one || g.down <= 0));
}

const WORLDS = {
  async night(go, rule) {
    const w = await go({ hash: "" });
    await w.until(() => document.querySelectorAll("#mvNow .lx-tb .lx-tr").length > 3);
    await w.run(600);
    const before = await read(w);
    rule("UNTIL IT IS ASKED FOR nothing of it is read", before.tabs.length === 4 && before.tabs[2] === "On its own" && !w.asked.some((a) => a.startsWith("relations")) && !(await w.page.evaluate(() => Boolean(window.FlowsUI.movesOwn))));
    await w.page.click("#mvView .ui-seg-i:nth-of-type(3)");
    if (!(await drawn(w))) { rule("the view is drawn", false); return w; }
    await w.run(600);
    let g = await read(w);
    rule("one read brings every name, and the address keeps the view", w.asked.filter((a) => a.startsWith("relations")).join() === "relations?own=1" && /view=own/.test(g.hash) && g.on === "On its own");
    viewRules(rule, g, NIGHT, "after the close: ", { one: true, open: true });
    rule("the legend says what is taken out and what grey means", /^each move less its market and group parts; hollow, a report within \d+ sessions; grey, no sign decided$/.test(g.legend) && /own usual days/.test(g.label));
    const first = rowsOf(NIGHT).find((x) => x.t === "BIGUP");
    await w.page.evaluate(() => { const r = [...document.querySelectorAll("#mvNow .lx-tb .lx-tr")].find((e) => e.querySelector(".lx-tk").textContent === "BIGUP"); r.querySelector(".lx-go").click(); });
    await w.until(() => document.getElementById("mvCardT").textContent === "BIGUP" && !/Reading the year/.test(document.getElementById("mvDetail").textContent));
    g = await read(w);
    rule("THE CARD SPLITS THE DAY in two parts that add to it, its own with its range", g.card.t === "BIGUP" && g.card.days.join() === signed(first.m) + " usual days on its own" && same(g.card.parts, [["Market and group", pct(first.chg - first.own, 2)], ["Its own", pct(first.own, 2), "\u00b1 " + formatFixed(first.span * 100, { dp: 2 })]]) && g.card.kv["Usual day alone"] === formatFixed(Math.abs(first.own / first.m), { dp: 2, shift: 2, suffix: "%" }));
    rule("and says how rare such a day was for it, by its own count", /3 usual days or more on its own: none of its last 251 sessions/.test(g.card.say || JSON.stringify(g.card)));
    await w.page.focus("#mvField");
    await w.page.keyboard.press("End");
    await w.run(200);
    g = await read(w);
    const top = rowsOf(NIGHT).sort((a, b) => b.m - a.m)[0];
    rule("the keyboard reads the picture name by name, in this scale", g.legend.startsWith(top.t + " ") && g.legend.includes(pct(top.own, 2) + " on its own \u00b7 " + signed(top.m) + " usual days"));
    await w.page.click("#mvView .ui-seg-i:nth-of-type(1)");
    await w.run(600);
    g = await read(w);
    rule("LEAVING IT GIVES THE FIRST PICTURE BACK in implied days", g.title === "Every name" && /implied days/.test(g.say) && g.head === "Largest moves" && !/view=own/.test(g.hash) && g.rows.every((r) => r.own === null));
    return w;
  },
  async report(go, rule) {
    const w = await go({ hash: "#view=own&earn=1" });
    if (!(await w.until(() => document.getElementById("mvNowH").textContent === "Around a report" && document.querySelectorAll("#mvNow .lx-tb .lx-tr").length > 3))) { rule("the reports are listed", false); return w; }
    await w.run(400);
    const g = await read(w), want = ordered(rowsOf(NIGHT).filter((x) => eventful(x)));
    rule("NAMES AROUND A REPORT HAVE THEIR OWN LIST, in the same scale", g.rows.length > 3 && g.rows.every((r, i) => r.t === want[i].t && r.m === signed(want[i].m)));
    return w;
  },
  async live(go, rule) {
    const at = (W) => new Date(OPEN - 7 * 6e4 + Math.floor((W.now() - OPEN + 7 * 6e4) / (15 * 6e4)) * 15 * 6e4).toISOString(), first = ownBody({ live: true, day: "2026-10-19", seed: "own:live" }), next = ownBody({ live: true, day: "2026-10-19", seed: "own:live", over: { N003: 6.6, N004: -5.5 } });
    const w = await go({ now: OPEN, own: (W) => { const t = at(W); return { body: { ...(t > new Date(OPEN).toISOString() ? next : first), readAt: t } }; } });
    if (!(await drawn(w))) { rule("the view is drawn", false); return w; }
    await w.run(600);
    viewRules(rule, await read(w), { ...first, readAt: new Date(OPEN - 7 * 6e4).toISOString() }, "in the session: ", { one: true });
    const count = () => w.asked.filter((a) => a.startsWith("relations")).length, n = count();
    await w.run(7 * 6e4, 3e4);
    rule("rows that are not yet old are not asked for again", count() === n);
    await w.run(4 * 6e4, 3e4);
    await w.run(600);
    const g = await read(w);
    rule("THE NEXT ROWS ARE READ A MINUTE AFTER THEY ARE DUE, once", count() === n + 1);
    viewRules(rule, g, { ...next, readAt: new Date(OPEN + 8 * 6e4).toISOString() }, "with the next rows: ", { one: true });
    return w;
  },
  async calm(go, rule) {
    const body = ownBody({ seed: "own:calm", most: 1.9 }), w = await go({ own: () => ({ body }) });
    if (!(await drawn(w))) { rule("the view is drawn", false); return w; }
    await w.run(600);
    const g = await read(w);
    rule("a day on which no name passed two usual days", rowsOf(body).every((x) => x.a < 2) && g.say.startsWith("0 of "));
    viewRules(rule, g, body, "on a calm day: ", { one: true, calm: true });
    rule("THE CARD SAYS ONCE that a day under two is neither counted nor tested", g.card.say === "No count is kept below 2 usual days." && g.card.sig === "Nor is it tested, though it counts in the correction.");
    return w;
  },
  async pending(go, rule) {
    const w = await go({ own: () => ({ body: { status: "pending" } }) });
    await w.until(() => /nightly run/.test(document.getElementById("mvSay").textContent));
    await stood(w);
    const g = await read(w);
    rule("A NIGHT WITH NO SPLIT YET says when it comes, once, and which scale the day is shown on until then", g.say === "The split of every name appears after the next nightly run. " + UNTIL && g.retry.length === 0);
    standIn(rule, g, "with no split yet: ");
    await w.page.click("#mvView .ui-seg-i:nth-of-type(1)");
    await w.until(() => document.getElementById("mv").dataset.view === "field");
    rule("and the other pictures stand as they did", (await read(w)).panes === 3);
    return w;
  },
  async failed(go, rule) {
    let down = true;
    const w = await go({ own: () => (down ? { status: 500, body: { error: { code: "x" } } } : { body: NIGHT }) });
    await w.until(() => /could not be read/.test(document.getElementById("mvSay").textContent));
    await stood(w);
    const g = await read(w);
    rule("A READ THAT FAILED says so once and offers another beside it", g.say === "The split of every name could not be read. Retry " + UNTIL && g.retry.join() === "Retry");
    standIn(rule, g, "after a failed read: ");
    down = false;
    await w.page.evaluate(() => [...document.querySelectorAll("#mvSay button, #mvSay a")][0].click());
    if (!(await drawn(w))) { rule("a retry draws the view", false); return w; }
    await w.run(500);
    viewRules(rule, await read(w), NIGHT, "after a retry: ", { one: true, open: true });
    return w;
  },
  async tablet(go, rule) {
    const w = await go({ size: [1024, 768] });
    if (!(await drawn(w))) { rule("the view is drawn", false); return w; }
    await w.run(500);
    viewRules(rule, await read(w), NIGHT, "at 1024: ", { one: true });
    return w;
  },
  async wide(go, rule) {
    const w = await go({ size: [2560, 1440] });
    if (!(await drawn(w))) { rule("the view is drawn", false); return w; }
    await w.run(500);
    const g = await read(w);
    viewRules(rule, g, NIGHT, "at 2560: ", { one: true });
    rule("a large screen holds more names", g.rows.length >= 18);
    return w;
  },
  async phone(go, rule) {
    const w = await go({ size: [390, 844], phone: true });
    if (!(await drawn(w))) { rule("the view is drawn", false); return w; }
    await w.run(500);
    const g = await read(w), seg = () => w.page.evaluate(() => {
      const s = document.querySelector("#mvView .ui-seg"), r = s.getBoundingClientRect(), tools = [...document.querySelectorAll(".mv-title .mv-tools :is(button, summary)")].map((e) => e.getBoundingClientRect()).filter((q) => q.width), stamp = document.getElementById("mvStamp"), of = stamp.getBoundingClientRect();
      const reach = (b, q, by) => { let k = 0; while (k < 22 && b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2 + by * (k + 1)))) k++; return k; };
      const all = [...s.querySelectorAll(".ui-seg-i")].map((b) => { const q = b.getBoundingClientRect(); return { q, fits: b.scrollWidth <= b.clientWidth + 1, tall: reach(b, q, -1) + reach(b, q, 1) + 1 }; });
      return {
        side: s.scrollWidth - s.clientWidth, wide: all.map((b) => Math.round(b.q.width * 10) / 10),
        tall: all.map((b) => b.tall),
        all: all.map((b) => b.fits && b.tall >= 44 && b.q.left >= r.left - 1 && b.q.right <= r.right + 1 && b.q.width >= 43.5),
        stamp: [...stamp.querySelectorAll("span")].map((e) => ({ t: e.textContent, q: e.getBoundingClientRect() })).filter((e) => e.q.width && e.q.bottom <= of.bottom + 1).map((e) => ({ t: e.t, free: e.q.right <= of.right + 1 && tools.every((q) => e.q.right <= q.left + 4) })),
        clear: r.left >= 0 && r.right <= innerWidth && tools.length === 3 && tools.every((q) => q.right <= innerWidth && (q.left >= r.right || q.top >= r.bottom || q.bottom <= r.top)),
      };
    }), told = "Session " + dayOf(NIGHT.day), stands = (q, all = true) => q.side <= 0 && q.all.length === 4 && q.all.every(Boolean) && q.clear && q.stamp.length > 0 && q.stamp[0].t === told && q.stamp.every((e) => e.free) && (!all || q.stamp.length === 2);
    viewRules(rule, g, NIGHT, "on a phone: ", { slim: true });
    const first = await seg();
    if (SHOW && !stands(first)) console.log(390, JSON.stringify(first));
    rule("ON A PHONE all four pictures stand in the switch, whole, a thumb wide and tall, the session's time beside the tools, over rows a thumb tall", stands(first) && g.rows.every((r) => r.h >= 43.5));
    for (const [width, height] of [[375, 667], [360, 740], [320, 568]]) {
      await w.page.setViewportSize({ width, height });
      await w.run(500);
      const q = await seg();
      if (SHOW && !stands(q, width >= 360)) console.log(width, JSON.stringify(q));
      rule("and on one " + width + " wide", stands(q, width >= 360) && (await read(w)).side <= 0);
    }
    return w;
  },
};

const PLANTS = [
  ["the list ranked by the whole move", ["night"], { [MOVES]: (s) => once(s, "const byA = (a, b) => b.a - a.a || cmp(a.t, b.t);", "const byA = (a, b) => (b.own !== undefined ? Math.abs(b.chg) - Math.abs(a.chg) : b.a - a.a) || cmp(a.t, b.t);") }],
  ["a size rounded in binary", ["night"], { [MOVES]: (s) => once(s, "const usual = (m) => F.signed(m, 1);", "const usual = signed;") }],
  ["the whole move printed as the name's own", ["night"], { [MOVES]: (s) => once(s, "put(n, F.pct(r.own, 2, true), openSign(r)", "put(n, F.pct(r.chg, 2, true), openSign(r)") }],
  ["A BELL DRAWN AS IF IT WERE THEIR YEAR", ["night"], { [MOVES]: (s) => once(s, "{ curve: M.own ? OWN().curve(M.own.year) : null,", "{ curve: null,") }],
  ["what options priced printed in the tails", ["night"], { [MOVES]: (s) => once(s, 'want: "usually ", grow: true', 'want: "options priced ", grow: true') }],
  ["the split read on every visit", ["night"], { [MOVES]: (s) => once(s, 'if (S.view === "own" && !S.own && !S.ownAsked) loadOwn(false);', "if (!S.own && !S.ownAsked) loadOwn(false);") }],
  ["names that are not split left unsaid", ["night"], { [MOVES]: (s) => once(s, "if (few > 0) notes.push(", "if (false) notes.push(") }],
  ["two parts that do not add to the day", ["night"], { [MOVES]: (s) => once(s, '["market", "Market and group", x.bp.chg - own, ""]', '["market", "Market and group", x.bp.chg, ""]') }],
  ["THE LIVE ROWS NEVER READ AGAIN", ["live"], { [MOVES]: (s) => once(s, "if (w !== null) S.ownTimer = setTimeout(() => loadOwn(true), w);", "") }],
  ["last night's day on live rows", ["live"], { [MOVES]: (s) => once(s, '(b.live ? " \u00b7 " + F.time(b.readAt) : " \u00b7 at the close")', '" \u00b7 at the close"') }],
  ["a failed read with no way back", ["failed"], { [MOVES]: (s) => once(s, "S.ownRetry = true;", "") }],
  ["a night with no split drawn at zero", ["pending"], { [OWN]: (s) => once(s, 'const lack = (body) => (body && body.status === "ok" && Array.isArray(body.t) ? null :', 'const lack = (body) => (body && Array.isArray(body.t) ? null : body && body.status === "pending" ? "" :') }],
  ["an open sign coloured like any other", ["night"], { [MOVES]: (s) => once(s, 'v === null ? null : openSign(r) ? "mut" : toneOf(dirOf(v)));', "v === null ? null : toneOf(dirOf(v)));") }],
  ["A NIGHT WITH NO SPLIT LEFT AS A BLACK PAGE", ["pending"], { [MOVES]: (s) => once(s, 'const shown = () => (S.view === "own" && !S.own && S.ownWhy ? "field" : S.view);', "const shown = () => S.view;") }],
  ["moves in implied days left to be read as the names' own", ["pending"], { [MOVES]: (s) => once(s, '...(d ? [" Below, every move in its implied day."] : [])', "") }],
  ["A SWITCH SQUEEZED BESIDE THE TOOLS, its words over one another", ["phone"], { [CSS]: (s) => once(s, "  .mv-view { flex: 1 0 100%; }\n", "") }],
  ["a button under the switch that takes its presses", ["phone"], { [CSS]: (s) => once(s, "  .flows-body[data-lux=\"1\"] .mv .mv-ibtn::after { inset: 0; }\n", "") }],
  ["a phone that never says which session it shows", ["phone"], { [CSS]: (s) => once(s, "  .mv .mv-stamp { display: flex; flex-wrap: wrap; flex: 1 1 0; height: 44px; line-height: 44px; }\n", "") }],
  ["A COLUMN THAT SAYS UNDER 2x ONCE A ROW", ["calm"], { [MOVES]: (s) => once(s, 'const counted = (rows) => shown() !== "own" || rows.some((r) => rarityParts(r) !== null);', "const counted = () => true;") }],
  ["the same limit given twice in the card", ["calm"], { [OWN]: (s) => once(s, '"Nor is it tested, though it counts in the correction."', '"Below 2 usual days: not tested, but counted in the correction."') }],
  ["a range printed as the own part's size", ["calm"], { [MOVES]: (s) => once(s, '"\\u00b1" + F.pct(r.span, 2), "mut")', '"\\u00b1" + F.pct(Math.abs(r.own), 2), "mut")') }],
  ["reports mixed into the list of the day", ["night"], { [MOVES]: (s) => once(s, "return { now: S.earn ? ev : ok.filter((x) => !x.event).sort(byA)", "return { now: S.earn ? ev : ok.slice().sort(byA)") }],
];
for (const [name, , patch] of PLANTS) for (const [f, build] of Object.entries(patch)) ok(build(file(f)) !== file(f), `PLANTED, ${name}: the build applies`);
void SCENE;

const need = Object.keys(WORLDS).filter((n) => !ONLY || ONLY.test(n)), browser = need.length || (ONLY && ONLY.test("plants")) ? await launch() : null;
async function run(names, patch = {}) {
  const bad = [];
  for (const name of names) {
    let ruled = 0;
    const go = (o) => visit(browser, { ...o, patch }), rule = (what, pass) => { ruled++; if (pass !== true) bad.push(name + ": " + what); };
    try { const w = await WORLDS[name](go, rule); if (w.errors.length) bad.push(name + ": a page error, " + w.errors[0].slice(0, 160)); await w.close(); } catch (e) { bad.push(name + ": could not finish, " + String(e && e.message ? e.message : e).split("\n")[0].slice(0, 180)); }
    if (!Object.keys(patch).length) checks += ruled;
  }
  return bad;
}
for (const name of need) {
  const t0 = Date.now(), bad = await run([name]);
  if (SHOW) console.log(`  ${name} ${Date.now() - t0} ms ${bad.join(" | ")}`); else assert.deepEqual(bad, [], "ON ITS OWN: " + bad.join(" | "));
}
for (const [name, worlds, patch] of PLANTS) {
  if (ONLY && !ONLY.test("plants")) continue;
  const bad = await run(worlds, patch), real = bad.filter((b) => !/could not finish/.test(b));
  if (SHOW) console.log(`  planted ${name}: ${bad[0] || "NOT CAUGHT"}`); else assert.ok(real.length > 0, `PLANTED, ${name}: ${bad[0] || "no rule caught it"}`);
  planted++;
}
if (browser) await browser.close();
console.log(`\u2713 flows-moves-own-render: ${checks} assertions, ${planted} planted wrong builds caught; every name's move less its market and group parts, on the same field, list, card and test, after the close, in the session with rows that go on, around a report, with no split, after a failed read, on a phone, at 1024 and at 2560 px.`);
