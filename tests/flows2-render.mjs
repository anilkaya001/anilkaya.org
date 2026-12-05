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
        if (o.fail === k && hits[k] === 1) return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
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
  assert.ok(hero.includes("Calls" + F.money(s.stocks.calls + s.funds.calls, false)) && hero.includes("Puts" + F.money(s.stocks.puts + s.funds.puts, false)), `${label}: calls and puts are the stock and fund parts added`);
  assert.ok(s.stocks.calls + s.stocks.puts + s.funds.calls + s.funds.puts === s.total, `${label}: and the parts foot to the headline`);
  assert.ok(hero.includes(F.money(m.premium.net, true)) && hero.includes(m.breadth.bull + " / " + m.breadth.bear), `${label}: net premium and the breadth count are the payload's`);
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
  assert.deepEqual(await page.evaluate(() => [document.getElementById("f2ideas").hidden, document.getElementById("f2newsT").textContent, document.querySelector('#f2NewsTabs button[data-p="news"]').getAttribute("aria-pressed")]), [true, "News", "true"], `${label}: the switch shows headlines and says so`);
  const nw = await rows(page, "f2news");
  assert.deepEqual(nw.map((r) => r.cells[0]), E.news.rows.slice(0, 5).map((r) => r.headline), `${label}: the first five headlines`);
  const nx = await rows(page, "f2next");
  const ev = E.events.rows.slice().sort((a, b) => (a.d === b.d ? (a.t < b.t ? -1 : 1) : a.d < b.d ? -1 : 1)).slice(0, 7);
  assert.deepEqual(nx.map((r) => r.cells), ev.map((r) => [r.t, F.day(r.d), r.im === null ? DASH : "±" + F.pct(r.im, 1)]), `${label}: the next reports by date, each with its implied move or a dash`);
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
  checks += 22;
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
  const m = await mount(1440, 820, { bodies: { market: none, pulse: { status: "pending" }, flowalerts: { ...EMIT.flowalerts, rows: [] }, events: { ...EMIT.events, rows: EMIT.events.rows.slice(0, 3).map((r) => ({ ...r, im: null })) } } });
  const hero = await text(m.page, "f2hero");
  ok(hero.startsWith(DASH) && !/\$0|\b0 \/ 0\b/.test(hero), "ABSENT: a missing session total is a dash, never a zero: " + hero.slice(0, 60));
  ok(/Not published yet/.test(await text(m.page, "f2tide")), "a pending payload says so");
  ok(/No alert has been published/.test(await text(m.page, "f2sig")), "an empty alert list says so");
  ok((await rows(m.page, "f2next")).every((r) => r.cells[2] === DASH), "a report with no implied move shows a dash");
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
  assert.ok(st.includes(`${withD.length} of ${LV.length} board names carry a crossing; ${inside} sit inside their implied move`), `${label}: coverage and the inside count: ${st}`);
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
