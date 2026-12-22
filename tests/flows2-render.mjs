import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { bootUI } from "./lib/ui-boot.mjs";
import { nightlyEmit, emitRead } from "./lib/nightly-emit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const HTML = PAGES.FLOWS_PAGES.flows2Page({ username: "test" });
const JS = fs.readFileSync(path.join(ROOT, "assets/js/flows2.js"), "utf8");
const CSS = fs.readFileSync(path.join(ROOT, "assets/css/flows2.css"), "utf8");
const DASH = "—";
const KEYS = ["market", "pulse", "regime", "flowalerts", "movers", "brief", "news", "events", "ideas"];
const F = bootUI().F;
const dir = nightlyEmit();
const EMIT = Object.fromEntries(KEYS.map((k) => [k, emitRead(dir, k)]));
const pricedFor = (E, r) => {
  const cal = E.earningsCalendar || {}, hits = [];
  const look = (part, day) => { for (const x of (part && part.rows) || []) if (x.t === r.t && (x.d || day) === r.d && x.em > 0) hits.push(x.em); };
  look(cal.tonight, E.sessionDate);
  for (const s of cal.sessions || []) { look(s.premarket, s.date); look(s.afterhours, s.date); }
  return hits.length ? hits[hits.length - 1] : null;
};
const soonest = EMIT.events.rows.slice().sort((a, b) => (a.d === b.d ? (a.t < b.t ? -1 : 1) : a.d < b.d ? -1 : 1))[0];
if (soonest && pricedFor(EMIT.events, soonest) === null) {
  EMIT.events = { ...EMIT.events, earningsCalendar: { ...(EMIT.events.earningsCalendar || {}), sessions: [...((EMIT.events.earningsCalendar || {}).sessions || []), { date: soonest.d, premarket: { rows: [{ t: soonest.t, d: soonest.d, when: "premarket", em: 0.0733 }] }, afterhours: { rows: [] } }] } };
}

{
  eq((HTML.match(/<h1[ >]/g) || []).length, 1, "PAGE: one h1");
  ok(/data-flows-page="flows2"/.test(HTML) && /<a href="\/flows\/2\/">Flows 2<\/a><a href="\/flows\/about\/">/.test(PAGES.FLOWS_PAGES.marketPage({ username: "t" })), "the page owns its hook and every page links it from the sidebar's footer row");
  ok(/\/assets\/js\/flows2\.js\?v=\d+/.test(HTML) && /\/assets\/css\/flows2\.css\?v=\d+/.test(HTML), "script and sheet are versioned");
  ok(!/#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/.test(JS) && !/#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/.test(CSS), "no colour literal in the script or the sheet");
  ok(!/\/\/ |\/\*/.test(JS) && !/\/\*/.test(CSS) && !/localStorage|sessionStorage|innerHTML/.test(JS), "no comment, no browser storage, no innerHTML");
  const copy = HTML.slice(HTML.indexOf('<div class="f2" id="f2">')).replace(/<[^>]+>/g, " ") + JS;
  ok(!/\b(tape|vendor|sample|forecast)\b/i.test(copy), "no banned word and no sample label on the live page");
  ok(/An alert is a short window of trading the feed flagged as unusual/.test(HTML), "the Alerts pane says what an alert is");
  ok(/^FLOWS_2 = "on"$/m.test(fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8")), "the switch ships on");
}

const lvRow = (i, side) => {
  const d = [0.0002, -0.004, 0.012, -0.031, 0.058, -0.094, 0.21, null, 0.0007, -0.019][i % 10];
  return { t: "SY" + (side === "long" ? "L" : "S") + String(100 + i), px: 20 + i * 13.37, s: (side === "long" ? 1 : -1) * (12 + ((i * 17) % 80)), gRegime: i % 7 === 6 ? null : (i * 3 + (side === "long" ? 0 : 1)) % 3 === 0 ? "short" : "long", gFlipDist: d, im: i % 9 === 8 ? null : 0.01 + ((i * 7) % 23) / 100 };
};
const BOARDS = { long: { side: "long", rows: [...Array.from({ length: 16 }, (_, i) => lvRow(i, "long")), { ...lvRow(0, "long"), t: "SYL200", gFlipDist: 0.0003 }] }, short: { side: "short", rows: [...Array.from({ length: 14 }, (_, i) => lvRow(i + 3, "short")), lvRow(2, "long")] } };

const browser = await launch();
async function mount(w, h, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", hasTouch: w < 500, timezoneId: "America/New_York" });
  const page = await ctx.newPage();
  const errors = [], asked = [], hits = {};
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/assets/js/flows2.js" && o.js) return r.fulfill({ contentType: "text/javascript", body: o.js });
    if (u.pathname === "/assets/css/flows2.css" && o.css) return r.fulfill({ contentType: "text/css", body: o.css });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      return fs.existsSync(f) ? r.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" }) : r.fulfill({ status: 404, body: "" });
    }
    if (u.pathname === "/api/flows/board") {
      const side = u.searchParams.get("side");
      asked.push("board:" + side);
      hits.board = (hits.board || 0) + 1;
      if (o.failBoard && hits.board <= 2) return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
      return r.fulfill({ contentType: "application/json", body: JSON.stringify((o.boards || BOARDS)[side] || { status: "pending" }) });
    }
    if (u.pathname.startsWith("/api/flows/")) {
      const k = u.pathname.slice(11);
      if (KEYS.includes(k)) {
        asked.push(k);
        hits[k] = (hits[k] || 0) + 1;
        if ([].concat(o.fail || []).includes(k) && hits[k] === 1) return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
        const body = o.bodies && k in o.bodies ? o.bodies[k] : EMIT[k];
        return r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
      }
    }
    if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    return r.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
  });
  await page.goto("https://example.test/flows/2/" + (o.hash || ""));
  await page.waitForSelector("#f2[data-ready]", { timeout: 15000 });
  await page.waitForTimeout(300);
  return { ctx, page, errors, asked };
}

const text = (page, id) => page.evaluate((i) => document.getElementById(i).textContent, id);
const rows = (page, id) => page.evaluate((i) => [...document.querySelectorAll("#" + i + " .f2-row")].map((r) => ({ cells: [...r.children].map((c) => c.textContent), href: r.getAttribute("href"), w: [...r.children].map((c) => c.scrollWidth <= c.clientWidth + 1) })), id);
const fits = (page) => page.evaluate(() => {
  const se = document.scrollingElement, out = [];
  const vis = (el) => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
  for (const pane of document.querySelectorAll(".f2-pane")) {
    if (!vis(pane)) continue;
    const pr = pane.getBoundingClientRect();
    if (pr.bottom > innerHeight + 0.5 || pr.right > innerWidth + 0.5) out.push("pane off screen: " + pane.dataset.a);
    for (const el of pane.querySelectorAll("*")) {
      if (!vis(el) || el.closest("svg")) continue;
      const r = el.getBoundingClientRect();
      if (r.left < pr.left - 1 || r.right > pr.right + 1 || r.top < pr.top - 1 || r.bottom > pr.bottom + 1) out.push(pane.dataset.a + " clips " + el.className + " " + (el.textContent || "").slice(0, 24));
    }
  }
  return { v: se.scrollHeight <= innerHeight, h: se.scrollWidth <= innerWidth, out: out.slice(0, 6) };
});

async function audit(page, E, label) {
  const m = E.market, s = m.session;
  const hero = await text(page, "f2hero");
  assert.ok(hero.startsWith(F.money(s.total, false)), `${label}: the headline is the whole session's premium, ${F.money(s.total, false)}: ${hero.slice(0, 40)}`);
  assert.ok(hero.includes("Calls, gross" + F.money(s.stocks.calls + s.funds.calls, false)) && hero.includes("Puts, gross" + F.money(s.stocks.puts + s.funds.puts, false)), `${label}: calls and puts are the stock and fund parts added, and say they are gross`);
  assert.ok(s.stocks.calls + s.stocks.puts + s.funds.calls + s.funds.puts === s.total, `${label}: and the parts foot to the headline`);
  assert.ok(hero.includes(F.money(m.premium.net, true)) && hero.includes(m.breadth.bull + " / " + m.breadth.bear), `${label}: net premium and the breadth count are the payload's`);
  assert.ok(hero.includes("Net by name" + F.money(m.premium.net, true)) && !hero.includes("Net premium, screened"), `${label}: the net is labelled as the per-name sum`);
  assert.equal(await page.evaluate(() => document.querySelector("#f2hero .f2-note").textContent), `Gross: ${s.stocks.n} names, ${s.funds.n} of ${s.funds.of} funds and index options. Net: ${m.premium.priced} names only.`, `${label}: the note says which names each figure covers`);
  assert.equal(await text(page, "f2newsS"), "Best grade first, then by name", `${label}: the ideas pane says how its rows are chosen`);
  const eq3 = E.ideas.rows.reduce((o, r) => ((o[r.grade] = o[r.grade] || []).push(r.t), o), {});
  for (const g of Object.keys(eq3)) assert.deepEqual(eq3[g], eq3[g].slice().sort(), `${label}: ideas of equal grade arrive in ticker order, as the subtitle says`);
  checks += Object.keys(eq3).length;
  const pts = E.pulse.tide.points.slice().sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  const last = pts[pts.length - 1];
  const tide = await text(page, "f2tide");
  assert.ok(tide.startsWith(F.money(last.callPrem - last.putPrem, true)), `${label}: the tide's figure is the last reading's calls less puts, not a sum of readings: ${tide.slice(0, 30)}`);
  assert.ok(tide.includes(F.time(Date.parse(last.t))) && / TRT/.test(tide), `${label}: stamped in TRT`);
  const geo = await page.evaluate(() => { const l = document.querySelector("#f2tide .f2-line"), z = document.querySelector("#f2tide .f2-zero"); return l ? { p: l.getAttribute("points").split(" ").map((x) => x.split(",").map(Number)), z: Number(z.getAttribute("y1")) } : null; });
  if (geo) {
    assert.equal(geo.p.length, pts.length, `${label}: one point per reading`);
    const v = pts.map((p) => p.callPrem - p.putPrem);
    const iMax = v.indexOf(Math.max(...v)), iMin = v.indexOf(Math.min(...v));
    assert.ok(geo.p[iMax][1] <= Math.min(...geo.p.map((q) => q[1])) + 0.11 && geo.p[iMin][1] >= Math.max(...geo.p.map((q) => q[1])) - 0.11, `${label}: the highest reading is drawn highest and the lowest lowest`);
    for (let i = 0; i < v.length; i++) assert.ok((v[i] >= 0) === (geo.p[i][1] <= geo.z + 0.11), `${label}: reading ${i} is on its side of the zero line`);
  }
  const sec = await rows(page, "f2map");
  const want = E.regime.sectors.rows.filter((r) => r.status === "ok" && typeof r.net === "number").sort((a, b) => b.net - a.net);
  assert.deepEqual(sec.map((r) => [r.cells[0], r.cells[2]]), want.map((r) => [r.sector, F.money(r.net, true)]), `${label}: sectors in order of net premium, each with its signed figure`);
  const al = await rows(page, "f2sig");
  const top = E.flowalerts.rows.filter((r) => r.prem > 0).sort((a, b) => b.prem - a.prem).slice(0, 7);
  assert.deepEqual(al.map((r) => [r.cells[0], r.cells[2], r.cells[3], r.href]), top.map((r) => [r.t, ({ ask: "Ask side", bid: "Bid side", mixed: "Mixed", thin: "Few sided" })[F.askShare([r]).side] || "Unsided", F.money(r.prem, false), "/flows/ticker/?t=" + r.t]), `${label}: the seven largest alerts by premium, sided by the site's one ask-share rule`);
  const mv = await rows(page, "f2mov");
  assert.deepEqual(mv.map((r) => r.cells), [...E.movers.risers.slice(0, 5), ...E.movers.fallers.slice(0, 5)].map((r) => [r.t, F.pct(r.chg, 1, true)]), `${label}: five risers and five fallers with their change`);
  assert.ok(mv.every((r) => r.w.every(Boolean)), `${label}: no mover's ticker is cut short`);
  const br = await rows(page, "f2brief");
  assert.deepEqual(br.map((r) => r.cells[0]), E.brief.today.facts.slice(0, 5).map((f) => f.say), `${label}: the brief's sentences are the stored ones`);
  const id = await rows(page, "f2ideas");
  const wantI = E.ideas.rows.map((r, i) => ({ r, i })).sort((a, b) => b.r.grade - a.r.grade || a.i - b.i).map((x) => x.r);
  const SAY = { bull: "Bullish", bear: "Bearish", neutral: "Neutral" };
  assert.ok(id.length >= 1, `${label}: the ideas pane shows rows first`);
  assert.deepEqual(id.map((r) => [...r.cells, r.href]), wantI.slice(0, id.length).map((r) => [r.t, r.structure, SAY[r.dir], "Grade " + r.grade, "/flows/ticker/?t=" + r.t]), `${label}: ideas by grade, each with its structure, direction and a link to its name`);
  assert.equal(await page.evaluate(() => document.getElementById("f2news").hidden), true, `${label}: headlines wait behind the switch`);
  await page.evaluate(() => document.querySelector('#f2NewsTabs button[data-p="news"]').click());
  assert.deepEqual(await page.evaluate(() => [document.getElementById("f2newsS").textContent, document.getElementById("f2newsS").title]), ["Latest headlines", "Latest headlines"], `${label}: the News tab names its subtitle and mirrors it in a title`);
  assert.deepEqual(await page.evaluate(() => [document.getElementById("f2ideas").hidden, document.getElementById("f2newsT").textContent, document.querySelector('#f2NewsTabs button[data-p="news"]').getAttribute("aria-pressed")]), [true, "News", "true"], `${label}: the switch shows headlines and says so`);
  await page.evaluate(() => document.querySelector('#f2NewsTabs button[data-p="ideas"]').click());
  assert.deepEqual(await page.evaluate(() => [document.getElementById("f2newsS").textContent, document.getElementById("f2newsS").title]), ["Best grade first, then by name", "Best grade first, then by name"], `${label}: and Ideas brings its own back`);
  await page.evaluate(() => document.querySelector('#f2NewsTabs button[data-p="news"]').click());
  const nw = await rows(page, "f2news");
  assert.deepEqual(nw.map((r) => r.cells[0]), E.news.rows.slice(0, 5).map((r) => r.headline), `${label}: the first five headlines`);
  const nx = await rows(page, "f2next");
  const ev = E.events.rows.slice().sort((a, b) => (a.d === b.d ? (a.t < b.t ? -1 : 1) : a.d < b.d ? -1 : 1)).slice(0, 7);
  assert.deepEqual(nx.map((r) => r.cells), ev.map((r) => { const em = pricedFor(E.events, r); return [r.t, F.day(r.d), em === null ? DASH : "±" + F.pct(em, 1)]; }), `${label}: the next reports by date, each with the move priced for that report or a dash`);
  assert.ok(ev.some((r) => r.im !== null && r.im !== pricedFor(E.events, r)), `${label}: (setup) the row's 30-day move differs from the report's own`);
  const vol = await text(page, "f2vol");
  assert.ok(vol.includes(F.pct(m.vol.iv30dMedian, 1)) && vol.includes(F.pct(m.vol.ivRankMedian, 0)), `${label}: the volatility medians`);
  const vr = (await rows(page, "f2vol")).filter((r) => r.cells[0] !== "Index");
  const by = E.regime.volCurve.byIndex;
  const SAID = { contango: "Rising", backwardation: "Inverted", flat: "Flat" };
  const wantV = ["SPY", "QQQ", "IWM"].filter((k) => by[k] && by[k].status === "ok").map((k) => [k, F.pct(by[k].iv[by[k].tenors.indexOf(30)], 1), F.pct(by[k].rv20, 1), SAID[by[k].shape] || DASH]);
  assert.ok(await page.evaluate(() => { const b = document.querySelector("#f2vol .f2-rows"); return !b || b.hidden || [...b.children].some((r) => !r.hidden && !r.classList.contains("f2-rh")); }), `${label}: the index table is never a header with no row under it`);
  if (vr.length) assert.deepEqual(vr.map((r) => r.cells), wantV.slice(0, vr.length), `${label}: each index row is its own 30-day implied, 20-day realised and term shape`);
  assert.ok(wantV.length >= 2, `${label}: the fixture carries index curves to check`);
  const ic = E.regime.impliedCorrelation.byIndex;
  assert.ok(vol.includes("Implied correlation SPY " + F.px(ic.SPY.rho, 2)), `${label}: the implied correlation is the stored figure`);
  checks += 27;
}

{
  const m = await mount(1440, 820);
  eq(m.errors, [], "DESKTOP: no page error");
  eq(m.asked.slice().sort(), KEYS.slice().sort(), "eight requests, one per stored payload, and no other");
  await audit(m.page, EMIT, "1440");
  eq(await fits(m.page), { v: true, h: true, out: [] }, "no page scroll and nothing clipped at 1440x820");
  ok((await text(m.page, "f2Stamp")).includes(F.day(EMIT.market.sessionDate)), "the stamp names the session");
  await m.ctx.close();
}
for (const [w, h] of [[1024, 768], [390, 844], [320, 640]]) {
  const m = await mount(w, h);
  eq(m.errors, [], `${w}x${h}: no page error`);
  await audit(m.page, EMIT, `${w}x${h}`);
  for (const v of w < 900 ? ["a", "b", "c"] : ["a"]) {
    if (w < 900) await m.page.click(`#f2Seg button[data-v="${v}"]`);
    eq(await fits(m.page), { v: true, h: true, out: [] }, `${w}x${h} view ${v}: no page scroll and nothing clipped`);
  }
  await m.ctx.close();
}

{
  const none = { ...EMIT.market, session: { stocks: { calls: null, puts: null, n: null, of: null }, funds: null, total: null }, premium: { net: null }, breadth: {}, pcr: {}, vol: {} };
  const m = await mount(1440, 820, { bodies: { market: none, pulse: { status: "pending" }, flowalerts: { ...EMIT.flowalerts, rows: [] }, events: { ...EMIT.events, earningsCalendar: null, rows: EMIT.events.rows.slice(0, 3).map((r) => ({ ...r, im: 0.05 })) } } });
  const hero = await text(m.page, "f2hero");
  ok(hero.startsWith(DASH) && !/\$0|\b0 \/ 0\b/.test(hero), "ABSENT: a missing session total is a dash, never a zero: " + hero.slice(0, 60));
  ok(/Not published yet/.test(await text(m.page, "f2tide")), "a pending payload says so");
  ok(/No alert has been published/.test(await text(m.page, "f2sig")), "an empty alert list says so");
  ok((await rows(m.page, "f2next")).every((r) => r.cells[2] === DASH), "a report no calendar row prices shows a dash, whatever 30-day move its row carries");
  ok((await text(m.page, "f2vol")).includes(DASH), "missing volatility medians are dashes");
  await m.ctx.close();
  const f = await mount(1440, 820, { fail: "movers" });
  ok(/could not be read/.test(await text(f.page, "f2mov")) && (await f.page.$("#f2mov .f2-retry")) !== null, "FAILED: one failed read marks its own pane and offers Retry");
  ok((await rows(f.page, "f2map")).length > 0, "while every other pane still draws");
  await f.page.click("#f2mov .f2-retry");
  await f.page.waitForSelector("#f2mov .f2-row");
  ok((await rows(f.page, "f2mov")).length === 10, "and Retry fills it");
  await f.ctx.close();
}


async function tideLabels(page, pulse, label) {
  const g = await page.evaluate(() => {
    const svg = document.querySelector("#f2tide svg"), vb = svg.getAttribute("viewBox").split(" ").map(Number);
    const z = svg.querySelector(".f2-zero"), zs = getComputedStyle(z), tick = svg.querySelector(".f2-tick");
    return {
      H: vb[3], zy: Number(z.getAttribute("y1")), zx: Number(z.getAttribute("x1")),
      ticks: [...svg.querySelectorAll(".f2-tick")].map((t) => { const b = t.getBBox(); return { s: t.textContent, x: Number(t.getAttribute("x")), y: Number(t.getAttribute("y")), r: b.x + b.width }; }),
      pts: svg.querySelector(".f2-line").getAttribute("points").split(" ").map((q) => q.split(",").map(Number)),
      stroke: zs.stroke, fill: getComputedStyle(tick).fill, dash: zs.strokeDasharray,
    };
  });
  const v = pulse.tide.points.map((p) => p.callPrem - p.putPrem);
  const hi = Math.max(0, ...v), lo = Math.min(0, ...v);
  const want = [["0", g.zy + 4]];
  if (hi > 0 && g.zy - 6 >= 12) want.push([F.money(hi, false), 10]);
  if (lo < 0 && g.H - 18 - g.zy >= 12) want.push([F.money(lo, false), g.H - 14]);
  const gutter = g.ticks.filter((t) => t.x === 0);
  assert.deepEqual(gutter.map((t) => [t.s, Math.round(t.y * 10) / 10]).sort(), want.map(([s, y]) => [s, Math.round(y * 10) / 10]).sort(), `${label}: the gutter names zero and each extreme that stands clear of it`);
  assert.ok(gutter.every((t) => t.r <= Math.min(...g.pts.map((q) => q[0]))), `${label}: no gutter label reaches the series`);
  assert.ok(g.zx > Math.max(...gutter.map((t) => t.r)) - 1 && g.stroke === g.fill && g.dash !== "none", `${label}: the zero line is dashed in the label colour and starts after the gutter`);
  checks += 3;
  return gutter.length;
}

{
  const m = await mount(1440, 820);
  const n = await tideLabels(m.page, EMIT.pulse, "tide 1440");
  ok(n >= 2, "TIDE: the fixture shows zero and at least one extreme");
  const st = await text(m.page, "f2Stamp");
  ok(st.includes("written " + F.stamp(EMIT.market.generatedAt)) && /written 2026-08-25 00:45 TRT/.test(st), "STAMP: the write carries its date, so it orders against the tide's clock: " + st);
  const sub = await m.page.evaluate(() => { const s = document.getElementById("f2nextS"); return { t: s.textContent, fit: s.scrollWidth <= s.clientWidth + 1, titles: [...document.querySelectorAll("#f2 .f2-ps")].map((x) => [x.title, x.textContent]) }; });
  eq([sub.t, sub.fit], ["Date and priced move", true], "SUBTITLE: the Reporting next subtitle fits whole at 1440x820");
  ok(sub.titles.length >= 9 && sub.titles.every(([a, b]) => a === b && a.length > 0), "every pane subtitle carries its full text as a title");
  ok(sub.titles.some(([a]) => /An alert is a short window of trading the feed flagged as unusual/.test(a)), "including the Alerts definition");
  await m.ctx.close();
  const bad = await mount(1440, 820, { bodies: { market: { ...EMIT.market, generatedAt: "not a date" } } });
  const bst = await text(bad.page, "f2Stamp");
  ok(/written —$/.test(bst) && !/NaN|null/.test(bst), "STAMP: an unreadable instant is a dash: " + bst);
  await bad.ctx.close();
  const nopri = await mount(1440, 820, { bodies: { market: { ...EMIT.market, premium: { ...EMIT.market.premium, priced: null } } } });
  ok((await nopri.page.evaluate(() => document.querySelector("#f2hero .f2-note").textContent)).endsWith("Net: — names only."), "ABSENT: an unknown priced count is a dash in the note");
  await nopri.ctx.close();
  const nocount = await mount(1440, 820, { bodies: { market: { ...EMIT.market, session: { ...EMIT.market.session, stocks: { ...EMIT.market.session.stocks, n: null }, funds: { ...EMIT.market.session.funds, of: null } } } } });
  const gross = await nocount.page.evaluate(() => document.querySelector("#f2hero .f2-note").textContent);
  ok(/^Gross: — names, \d+ of — funds/.test(gross) && !/undefined|null/.test(gross), "ABSENT: an unknown name or fund count is a dash in the note, never the word undefined: " + gross);
  await nocount.ctx.close();
  const neg = await mount(1440, 820, { bodies: { pulse: { ...EMIT.pulse, tide: { ...EMIT.pulse.tide, points: EMIT.pulse.tide.points.map((p) => ({ ...p, callPrem: 0, putPrem: Math.abs(p.putPrem) + 1000000 })) } } } });
  const negGutter = await neg.page.evaluate(() => [...document.querySelectorAll("#f2tide .f2-tick")].filter((t) => t.getAttribute("x") === "0").map((t) => t.textContent));
  await tideLabels(neg.page, { tide: { points: EMIT.pulse.tide.points.map((p) => ({ callPrem: 0, putPrem: Math.abs(p.putPrem) + 1000000 })) } }, "all-negative tide");
  eq(negGutter.length, 2, "TIDE: an all-negative day names zero once and its low once");
  eq(negGutter.filter((x) => x === "0").length, 1, "and zero is not repeated when the high is zero");
  await neg.ctx.close();
}

const manyIdeas = Array.from({ length: 30 }, (_, i) => ({ ...EMIT.ideas.rows[i % 5], t: "SYX" + String(i + 1).padStart(3, "0"), grade: i % 4 }));
const manyEvents = Array.from({ length: 40 }, (_, i) => ({ t: "SYX" + String(i + 1).padStart(3, "0"), d: "2026-09-" + String(1 + (i % 20)).padStart(2, "0"), im: 0.04 }));
const noteOf = (page, id) => page.evaluate((i) => { const n = document.querySelector("#" + i + " .f2-more"); return n ? n.textContent : null; }, id);
for (const [w, h] of [[1440, 820], [1920, 1080]]) {
  const m = await mount(w, h, { bodies: { ideas: { ...EMIT.ideas, rows: manyIdeas }, events: { ...EMIT.events, rows: manyEvents } } });
  ok(/^Showing \d+ of 30$/.test(await noteOf(m.page, "f2ideas")), `COUNT ${w}: Ideas says how many names the payload holds, not the page's cap`);
  ok(/^Showing \d+ of 40$/.test(await noteOf(m.page, "f2next")), `COUNT ${w}: Reporting next says how many reports are dated`);
  const n = await m.page.evaluate(() => [document.querySelectorAll("#f2ideas .f2-row").length, document.querySelectorAll("#f2next .f2-row").length]);
  ok(n[0] <= 8 && n[1] <= 7 && n[0] >= 1 && n[1] >= 1, `COUNT ${w}: the rows drawn keep their caps`);
  eq(await fits(m.page), { v: true, h: true, out: [] }, `COUNT ${w}: nothing is clipped with the notes`);
  await m.ctx.close();
}
{
  const m = await mount(1440, 820, { bodies: { ideas: { ...EMIT.ideas, rows: EMIT.ideas.rows.slice(0, 3) }, events: { ...EMIT.events, rows: manyEvents.slice(0, 3) } } });
  eq([await noteOf(m.page, "f2ideas"), await noteOf(m.page, "f2next")], [null, null], "COUNT: three ideas and three reports that fit carry no note");
  await m.ctx.close();
}

const WANT_V = ["SPY", "QQQ", "IWM"].filter((k) => EMIT.regime.volCurve.byIndex[k] && EMIT.regime.volCurve.byIndex[k].status === "ok").length;
const settle2 = (page) => page.evaluate(() => new Promise((r) => { dispatchEvent(new Event("resize")); requestAnimationFrame(() => requestAnimationFrame(r)); }));
async function volForced(page, label, natural = 1) {
  await page.evaluate(() => { const v = document.getElementById("f2vol"); v.style.flex = "none"; v.style.height = "64px"; });
  await settle2(page);
  const s = await page.evaluate(() => { const b = document.querySelector("#f2vol .f2-rows"), n = document.querySelector("#f2vol .f2-more"); return { hidden: b ? b.hidden : null, note: n ? n.textContent : null }; });
  assert.deepEqual(s, { hidden: true, note: "Showing 0 of " + WANT_V }, `${label}: a table with no room for a row is replaced by its count`);
  await page.evaluate(() => { const v = document.getElementById("f2vol"); v.style.flex = ""; v.style.height = ""; });
  await settle2(page);
  const r = await page.evaluate(() => { const b = document.querySelector("#f2vol .f2-rows"); return { shown: b ? !b.hidden : null, rows: b ? [...b.children].filter((x) => !x.hidden).length : 0, note: document.querySelector("#f2vol .f2-more") ? document.querySelector("#f2vol .f2-more").textContent : null }; });
  assert.ok(natural ? r.shown && r.rows > 1 : r.shown === false && r.note === "Showing 0 of " + WANT_V, `${label}: with room back the pane returns to what it showed: ${JSON.stringify(r)}`);
  checks += 2;
  return r;
}
for (const [w, h] of [[1536, 864], [1280, 720], [1366, 768]]) {
  const m = await mount(w, h);
  const nat = await m.page.evaluate(() => { const b = document.querySelector("#f2vol .f2-rows"), n = document.querySelector("#f2vol .f2-more"); return { hidden: b ? b.hidden : null, rows: b ? [...b.children].filter((x) => !x.hidden && !x.classList.contains("f2-rh")).length : 0, note: n ? n.textContent : null }; });
  ok(nat.rows > 0 || nat.note === "Showing 0 of " + WANT_V, `SHORT VOLATILITY ${w}x${h}: the index table never vanishes without its count: ${JSON.stringify(nat)}`);
  const back = await volForced(m.page, `forced ${w}x${h}`, nat.rows);
  if (nat.rows === WANT_V) ok(back.note === null, "and a table that fits whole carries no note");
  eq(await fits(m.page), { v: true, h: true, out: [] }, `SHORT VOLATILITY ${w}x${h}: nothing clipped`);
  await m.ctx.close();
}

const statusOf = (page) => text(page, "f2Status");
const FAILED_SAID = "The session is shown; some panels could not be read.", SHOWN_SAID = "The session is shown.";
const waitStatus = (page, s) => page.waitForFunction((x) => document.getElementById("f2Status").textContent === x, s, { timeout: 4000 });
async function movers(page) {
  assert.equal(await statusOf(page), FAILED_SAID, "a failed read is in the status line");
  await page.click("#f2mov .f2-retry");
  await page.waitForSelector("#f2mov .f2-row");
  await waitStatus(page, SHOWN_SAID);
}
async function levelsRetry(page) {
  await page.waitForSelector("#f2lnear .f2-retry");
  assert.equal(await statusOf(page), FAILED_SAID, "a failed Levels read reaches the status line");
  await page.click("#f2lnear .f2-retry");
  await page.waitForSelector("#f2lnear .f2-row");
  await waitStatus(page, SHOWN_SAID);
}
{
  const f = await mount(1440, 820, { fail: "movers" });
  await movers(f.page);
  ok(true, "STATUS: the line follows a successful Retry");
  await f.ctx.close();
  const l = await mount(1440, 820, { hash: "#view=levels", failBoard: true });
  await levelsRetry(l.page);
  ok(true, "STATUS: a failed Levels read is reported and cleared by its Retry");
  await l.ctx.close();
  const two = await mount(1440, 820, { fail: ["movers", "pulse"] });
  eq(await statusOf(two.page), FAILED_SAID, "STATUS: two failed panes");
  await two.page.click("#f2mov .f2-retry");
  await two.page.waitForSelector("#f2mov .f2-row");
  eq(await statusOf(two.page), FAILED_SAID, "one retried pane leaves the line on the failure while the other is still down");
  await two.page.click("#f2tide .f2-retry");
  await two.page.waitForSelector("#f2tide .f2-line", { state: "attached" });
  await waitStatus(two.page, SHOWN_SAID);
  ok(true, "and the second Retry clears it");
  await two.ctx.close();
}

const EXTRA = [
  ["stamp-without-date", [["(F.stamp(m.generatedAt) || DASH)", "F.time(m.generatedAt)"]], {}, async (page) => { assert.match(await text(page, "f2Stamp"), /written 2026-08-25 00:45 TRT/); }],
  ["net-label-unchanged", [['stat("Net by name"', 'stat("Net premium, screened"']], {}, async (page) => { assert.ok((await text(page, "f2hero")).includes("Net by name")); }],
  ["note-back-to-one-base", [["`Gross: ${nm(st.n)} names, ${nm(fu.n)} of ${nm(fu.of)} funds and index options. Net: ${nm(m.premium && m.premium.priced)} names only.`", "`${st.n} screened names and ${fu.n} of ${fu.of} funds and index options`"]], {}, async (page) => { assert.equal(await page.evaluate(() => document.querySelector("#f2hero .f2-note").textContent), `Gross: ${EMIT.market.session.stocks.n} names, ${EMIT.market.session.funds.n} of ${EMIT.market.session.funds.of} funds and index options. Net: ${EMIT.market.premium.priced} names only.`); }],
  ["calls-not-said-gross", [['stat("Calls, gross"', 'stat("Calls"']], {}, async (page) => { assert.ok((await text(page, "f2hero")).includes("Calls, gross")); }],
  ["subtitle-not-shortened", [['"Date and priced move"', '"Earnings ahead, with the move the options imply"']], {}, async (page) => { assert.equal(await text(page, "f2nextS"), "Date and priced move"); }],
  ["title-mirror-missing", [['for (const s of document.querySelectorAll("#f2 .f2-ps")) s.title = s.textContent;', ""]], {}, async (page) => { assert.equal(await page.evaluate(() => document.getElementById("f2nextS").title), "Date and priced move"); }],
  ["ideas-rule-unsaid", [['"Best grade first, then by name"', '"The engine\'s lead structure by name"']], {}, async (page) => { assert.equal(await text(page, "f2newsS"), "Best grade first, then by name"); }],
  ["tide-gutter-missing", [["for (const v of new Set([hi, lo, 0])) if (", "for (const v of []) if ("]], {}, async (page) => { await tideLabels(page, EMIT.pulse, "tide"); }],
  ["tide-zero-twice", [["new Set([hi, lo, 0])", "[hi, lo, 0]"]], { bodies: { pulse: { ...EMIT.pulse, tide: { ...EMIT.pulse.tide, points: EMIT.pulse.tide.points.map((p) => ({ ...p, callPrem: 0, putPrem: Math.abs(p.putPrem) + 1000000 })) } } } }, async (page) => { await tideLabels(page, { tide: { points: EMIT.pulse.tide.points.map((p) => ({ callPrem: 0, putPrem: Math.abs(p.putPrem) + 1000000 })) } }, "negative"); }],
  ["zero-line-separator-colour", [], { css: [[".f2-zero { stroke: var(--label-3); stroke-width: 1; stroke-dasharray: 3 3; }", ".f2-zero { stroke: var(--sep-strong); stroke-width: 1; }"]] }, async (page) => { await tideLabels(page, EMIT.pulse, "tide"); }],
  ["count-is-the-cap", [["const all = Number(box.dataset.of) || rows.length - head;", "const all = rows.length - head;"]], { bodies: { ideas: { ...EMIT.ideas, rows: manyIdeas } } }, async (page) => { assert.match(await noteOf(page, "f2ideas"), /^Showing \d+ of 30$/); }],
  ["no-note-when-all-fit", [["shown < rows.length || all > shown - head", "shown < rows.length"]], { size: [1920, 1080], bodies: { ideas: { ...EMIT.ideas, rows: manyIdeas } } }, async (page) => { assert.match(String(await noteOf(page, "f2ideas")), /^Showing \d+ of 30$/); }],
  ["zero-count-silent", [['box.after(el("div", "f2-note f2-more", "Showing 0 of " + all)); continue;', "continue;"]], {}, async (page) => { await volForced(page, "forced"); }],
  ["status-never-clears", [["state.bad.delete(path); ", ""]], { fail: "movers" }, movers],
  ["levels-failure-silent", [['state.bad.add("levels");', ""]], { hash: "#view=levels", failBoard: true }, levelsRetry],
];
for (const [name, transforms, o, check] of EXTRA) {
  if (!check) continue;
  let js = JS;
  for (const [a, b] of transforms) { assert.equal(js.split(a).length, 2, `mutant ${name} applies once`); js = js.replace(a, () => b); }
  let why = null;
  let css = null;
  if (o.css) { css = CSS; for (const [a, b] of o.css) { assert.equal(css.split(a).length, 2, `mutant ${name} applies once to the sheet`); css = css.replace(a, () => b); } }
  const m = await mount(...(o.size || [1440, 820]), { ...o, js, css });
  try { await check(m.page); } catch (e) { why = String(e.message).slice(0, 100); }
  await m.ctx.close();
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS`);
}

const LV = (() => { const seen = new Set(), out = []; for (const b of [BOARDS.long, BOARDS.short]) for (const r of b.rows) { if (seen.has(r.t)) continue; seen.add(r.t); out.push(r); } return out; })();
const lvCross = (r) => F.px(r.px * (1 + r.gFlipDist), 2) + " (" + (Math.abs(r.gFlipDist) < 0.0005 ? "at price" : F.pct(r.gFlipDist, 1, true)) + ")";
async function auditLevels(page, label, w) {
  const withD = LV.filter((r) => r.gFlipDist !== null);
  const st = await text(page, "f2lst");
  const longN = LV.filter((r) => r.gRegime === "long").length, shortN = LV.filter((r) => r.gRegime === "short").length;
  assert.ok(st.startsWith(`${longN} / ${shortN}`), `${label}: the long and short counts are the boards', each name once: ${st.slice(0, 30)}`);
  const abs = withD.map((r) => Math.abs(r.gFlipDist)).sort((a, b) => a - b);
  const med = abs.length % 2 ? abs[(abs.length - 1) / 2] : (abs[abs.length / 2 - 1] + abs[abs.length / 2]) / 2;
  assert.ok(st.includes(F.pct(med, 1) + "median distance"), `${label}: the median is of the absolute distances, ${F.pct(med, 1)}: ${st}`);
  const inside = withD.filter((r) => r.im !== null && Math.abs(r.gFlipDist) < r.im).length;
  assert.ok(st.includes(`${withD.length} of ${LV.length} board names carry a crossing; ${inside} sit inside their 30-day move`), `${label}: coverage and the inside count: ${st}`);
  const near = (await rows(page, "f2lnear")).slice(1);
  const wantNear = withD.slice().sort((a, b) => Math.abs(a.gFlipDist) - Math.abs(b.gFlipDist) || (a.t < b.t ? -1 : 1));
  assert.ok(near.length >= 5, `${label}: the nearest list has rows`);
  near.forEach((r, i) => {
    const x = wantNear[i];
    assert.deepEqual([r.cells[0], r.cells[2], r.cells[3], r.cells[4]], [x.t, lvCross(x), x.gRegime === "long" ? "Long" : x.gRegime === "short" ? "Short" : DASH, x.im === null ? DASH : "±" + F.pct(x.im, 1)], `${label}: nearest row ${i}`);
    assert.equal(r.href, "/flows/ticker/?t=" + x.t, `${label}: a row links to its name`);
  });
  if (w >= 900) {
    const sh = (await rows(page, "f2lshort")).slice(1);
    const wantSh = LV.filter((r) => r.gRegime === "short" && r.im !== null).sort((a, b) => b.im - a.im || (a.t < b.t ? -1 : 1));
    assert.ok(sh.length >= 4, `${label}: the short-gamma list has rows`);
    sh.forEach((r, i) => assert.deepEqual([r.cells[0], r.cells[4]], [wantSh[i].t, "±" + F.pct(wantSh[i].im, 1)], `${label}: short-gamma row ${i} is short and ordered by implied move`));
  }
  const g = await page.evaluate(() => {
    const svg = document.querySelector("#f2lmap svg"), tx = [...svg.querySelectorAll(".f2-ltick")].map((t) => ({ s: t.textContent, x: Number(t.getAttribute("x")), y: Number(t.getAttribute("y")) }));
    const sr = svg.getBoundingClientRect(), pr = svg.closest(".f2-pane").getBoundingClientRect();
    const labs = [...svg.querySelectorAll(".f2-llab")].map((t) => { const r = t.getBoundingClientRect(); return { s: t.textContent, l: r.left, r: r.right, t: r.top, b: r.bottom }; });
    return { tx, dots: [...svg.querySelectorAll(".f2-ldot")].map((c) => ({ t: c.dataset.t, g: c.dataset.g, x: Number(c.getAttribute("cx")), y: Number(c.getAttribute("cy")) })), inPane: sr.left >= pr.left - 1 && sr.right <= pr.right + 1 && sr.bottom <= pr.bottom + 1, labs, label: svg.getAttribute("aria-label"), key: document.querySelector("#f2lmap .f2-lkey").textContent };
  });
  const tick = (s) => g.tx.find((t) => t.s === s);
  const x0 = tick("At price").x, x10 = tick("+10%").x, y0 = tick("0").y - 4, y100 = tick("+100").y - 4;
  const pts = LV.filter((r) => r.gFlipDist !== null && r.s !== null);
  assert.equal(g.dots.length, pts.length, `${label}: one dot for each name with a crossing and a score`);
  for (const r of pts) {
    const d = g.dots.find((q) => q.t === r.t), c = Math.max(-0.15, Math.min(0.15, r.gFlipDist));
    assert.ok(Math.abs(d.x - (x0 + (c / 0.1) * (x10 - x0))) < 0.2 && Math.abs(d.y - (y0 + (r.s / 100) * (y100 - y0))) < 0.2, `${label}: ${r.t} sits at its distance and score on the axes' own scale`);
    assert.equal(d.g, r.gRegime || "none", `${label}: ${r.t} is coloured by its gamma regime`);
  }
  assert.ok(x10 > x0 && y100 < y0, `${label}: a crossing above price is to the right and a higher score is up`);
  assert.ok(g.inPane, `${label}: the map stays inside its pane`);
  assert.ok(g.labs.length >= 3 && g.labs.every((a, i) => g.labs.every((b, j) => i === j || a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t)), `${label}: no two labels overlap`);
  assert.ok(g.label.startsWith(`${pts.length} board names`), `${label}: the map is described`);
  if (w >= 900) assert.ok(g.key.includes(`${pts.filter((r) => Math.abs(r.gFlipDist) > 0.15).length} beyond ±15%`), `${label}: names past the edge are counted`);
}
for (const [w, h] of [[1440, 820], [1024, 768], [390, 844]]) {
  const m = await mount(w, h, { hash: "#view=levels" });
  await m.page.waitForSelector("#f2lnear .f2-row");
  await m.page.waitForTimeout(200);
  await auditLevels(m.page, `levels ${w}`, w);
  checks += 12;
  eq(await fits(m.page), { v: true, h: true, out: [] }, `LEVELS ${w}x${h}: no page scroll and nothing clipped`);
  ok(await m.page.evaluate(() => document.getElementById("f2Grid").hidden && !document.getElementById("f2Lv").hidden && document.getElementById("fxTitle").textContent === "Levels" && document.querySelector('#f2Views [data-view="levels"]').getAttribute("aria-selected") === "true"), "the address opens the view, the title and the switch agree");
  ok(await m.page.evaluate(() => [...document.querySelectorAll("#f2Views button, #f2Lv a.f2-row")].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.height >= 24 && r.width >= 24); })), "every target is at least 24 px");
  eq(m.errors, [], "no page error");
  await m.ctx.close();
}
{
  const m = await mount(1440, 820);
  ok(!m.asked.some((k) => k.startsWith("board")), "LAZY: the Now view asks for no board");
  await m.page.click('#f2Views [data-view="levels"]');
  await m.page.waitForSelector("#f2lnear .f2-row");
  eq(m.asked.filter((k) => k.startsWith("board")).sort(), ["board:long", "board:short"], "opening Levels reads the two boards once");
  ok(new URL(m.page.url()).hash === "#view=levels", "and writes the address");
  await m.page.click('#f2Views [data-view="now"]');
  ok(await m.page.evaluate(() => !document.getElementById("f2Grid").hidden && document.getElementById("f2Lv").hidden && document.getElementById("fxTitle").textContent === "Now" && location.hash === ""), "Now returns the grid and clears the address");
  await m.page.click('#f2Views [data-view="levels"]');
  await m.page.waitForTimeout(150);
  eq(m.asked.filter((k) => k.startsWith("board")).length, 2, "a second visit reads nothing again");
  await m.ctx.close();
  const f = await mount(1440, 820, { hash: "#view=levels", failBoard: true });
  await f.page.waitForSelector("#f2lnear .f2-retry");
  ok(/could not be read/.test(await text(f.page, "f2lmap")), "FAILED: a failed board read says so in each pane");
  await f.page.click("#f2lnear .f2-retry");
  await f.page.waitForSelector("#f2lnear .f2-row");
  ok(true, "and Retry fills the view");
  await f.ctx.close();
  const p = await mount(1440, 820, { hash: "#view=levels", boards: { long: { status: "pending" }, short: { status: "pending" } } });
  await p.page.waitForFunction(() => /Not published yet/.test(document.getElementById("f2lst").textContent));
  ok(!/\b0 \/ 0\b/.test(await text(p.page, "f2lst")), "PENDING: unpublished boards say so and print no zero");
  await p.ctx.close();
  const none = { long: { rows: BOARDS.long.rows.map((r) => ({ ...r, gFlipDist: null })) }, short: { rows: [] } };
  const n = await mount(1440, 820, { hash: "#view=levels", boards: none });
  await n.page.waitForFunction(() => /No board name carries a crossing/.test(document.getElementById("f2lnear").textContent));
  ok(/No board name carries a crossing/.test(await text(n.page, "f2lmap")) && (await text(n.page, "f2lst")).includes(DASH), "ABSENT: with no crossing the map and list say so and the median is a dash");
  await n.ctx.close();
}
const LV_MUTANTS = [
  ["nearest-by-signed-distance", [["sort((x, y) => Math.abs(x.d) - Math.abs(y.d) || (x.t < y.t ? -1 : 1)).slice(0, 12)", "sort((x, y) => x.d - y.d || (x.t < y.t ? -1 : 1)).slice(0, 12)"]]],
  ["crossing-on-the-wrong-side", [["F.px(r.px * (1 + r.d), 2)", "F.px(r.px * (1 - r.d), 2)"]]],
  ["map-mirrored", [["((Math.max(-LV_SPAN, Math.min(LV_SPAN, d)) + LV_SPAN) / (2 * LV_SPAN))", "((LV_SPAN - Math.max(-LV_SPAN, Math.min(LV_SPAN, d))) / (2 * LV_SPAN))"]]],
  ["median-of-signed", [["median(withD.map((r) => Math.abs(r.d)))", "median(withD.map((r) => r.d))"]]],
  ["short-list-takes-every-name", [['rows.filter((r) => r.g === "short" && r.im !== null)', "rows.filter((r) => r.im !== null)"]]],
  ["names-counted-twice", [["if (!r || typeof r.t !== \"string\" || seen.has(r.t)) continue;", "if (!r || typeof r.t !== \"string\") continue;"]]],
  ["labels-pile-up", [["if (placed.some((b) => box.x0 < b.x1 && b.x0 < box.x1 && box.y0 < b.y1 && b.y0 < box.y1)) continue;", ""]]],
];
for (const [name, transforms] of LV_MUTANTS) {
  let js = JS;
  for (const [a, b] of transforms) { assert.equal(js.split(a).length, 2, `mutant ${name} applies once`); js = js.replace(a, () => b); }
  let why = null;
  const m = await mount(1440, 820, { js, hash: "#view=levels" });
  try { await m.page.waitForSelector("#f2lnear .f2-row", { timeout: 5000 }); await m.page.waitForTimeout(200); await auditLevels(m.page, name, 1440); } catch (e) { why = String(e.message).slice(0, 100); }
  await m.ctx.close();
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS`);
}

const MUTANTS = [
  ["next-prints-the-30-day-move", [['em === undefined ? DASH : "±" + pct(em, 1)', 'num(r.im) === null ? DASH : "±" + pct(r.im, 1)']]],
  ["tide-summed-again", [["    return out.sort((a, b) => a.at - b.at);", "    let run = 0;\n    return out.sort((a, b) => a.at - b.at).map((p) => ({ at: p.at, v: (run += p.v) }));"]]],
  ["tide-upside-down", [["((hi - v) / span)", "((v - lo) / span)"]]],
  ["stocks-only-headline-parts", [["const calls = fu ? sumOr(st.calls, fu.calls) : num(st.calls)", "const calls = num(st.calls)"]]],
  ["sectors-unsorted", [[".slice().sort((a, b) => b.net - a.net);", ";"]]],
  ["alerts-by-arrival", [[".slice().sort((a, b) => b.prem - a.prem).slice(0, n);", ".slice(0, n);"]]],
  ["sides-swapped", [['ask: "Ask side", bid: "Bid side"', 'ask: "Bid side", bid: "Ask side"']]],
  ["sign-dropped", [["num(v) === null ? DASH : F.money(v, Boolean(signed))", "num(v) === null ? DASH : F.money(v, false)"]]],
  ["events-by-ticker", [["(a.d === b.d ? (a.t < b.t ? -1 : 1) : a.d < b.d ? -1 : 1)", "(a.t < b.t ? -1 : 1)"]]],
];
const TIED = { ...EMIT, flowalerts: { ...EMIT.flowalerts, rows: EMIT.flowalerts.rows.map((r, i) => (i === EMIT.flowalerts.rows.indexOf(EMIT.flowalerts.rows.slice().sort((a, b) => b.prem - a.prem)[0]) ? { ...r, askPrem: 5, bidPrem: 5 } : r)).reverse() }, regime: { ...EMIT.regime, sectors: { ...EMIT.regime.sectors, rows: EMIT.regime.sectors.rows.slice().sort((x, y) => (x.sector < y.sector ? -1 : 1)) } } };
{
  const m = await mount(1440, 820, { bodies: { flowalerts: TIED.flowalerts, regime: TIED.regime } });
  await audit(m.page, TIED, "equal sides");
  await m.ctx.close();
}
for (const [name, transforms] of MUTANTS) {
  let js = JS;
  for (const [a, b] of transforms) { assert.equal(js.split(a).length, 2, `mutant ${name} applies once`); js = js.replace(a, () => b); }
  let why = null;
  const m = await mount(1440, 820, { js, bodies: { flowalerts: TIED.flowalerts, regime: TIED.regime } });
  try { await audit(m.page, TIED, name); } catch (e) { why = String(e.message).slice(0, 100); }
  await m.ctx.close();
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS`);
}

await browser.close();
console.log(`flows2-render: ${checks} checks passed`);
