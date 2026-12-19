import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import * as R from "../shared/flows-rotation.js";
import { rotationBody, rotationMode, rotationOpen, flowsRotationRows, ROTATION_ROW_CEILING } from "../server/routes/flows-rotation.js";
import { rotationSeries, rotationCard, rotationFlow } from "./lib/rotation-fixture.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const HTML = PAGES.FLOWS_PAGES.rotationPage({ username: "test" });
const JS = fs.readFileSync(path.join(ROOT, "assets/js/flows-rotation.js"), "utf8");
const CSS = fs.readFileSync(path.join(ROOT, "assets/css/flows-rotation.css"), "utf8");
const MINUS = "−", DASH = "—";
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch)\(/;
const FORBID = /\b(buy|sell|will rise|will fall|tape|vendor)\b/i;

const cardsOf = (S) => new Map(Object.entries(S).map(([t, s]) => [t, rotationCard(s)]));
const SERIES = rotationSeries({ drift: { GLD: 0.002, COPX: -0.002 } });
const FLOW = rotationFlow({ tilt: { GLD: 0.04, COPX: -0.04 } });
const BODY = rotationBody(cardsOf(SERIES), FLOW);
const SHORT = (() => { const S = rotationSeries(); S.SIL = { d: S.SIL.d.slice(-150), c: S.SIL.c.slice(-150) }; delete S.IAU; return rotationBody(cardsOf(S)); })();

{
  eq(BODY.status, "ok", "ROUTE BODY: twelve stored cards make a plane");
  eq(BODY.funds.length, 12, "of twelve funds");
  const P = R.plane(SERIES);
  for (const f of BODY.funds) {
    const g = P.funds.find((x) => x.t === f.t);
    for (const k of Object.keys(f.tails)) f.tails[k].forEach((pt, i) => {
      assert.ok(Math.abs(pt[0] - g.tails[k][i].x) <= 5.1e-5 && Math.abs(pt[1] - g.tails[k][i].y) <= 5.1e-5, "the route rounds the leaf's point to four places and no further");
    });
    checks++;
  }
  eq(SHORT.absent.map((a) => a.t).sort(), ["IAU", "SIL"], "a fund with no card and one with too few closes are set aside");
  eq(SHORT.absent.find((a) => a.t === "IAU").say, R.ROTATION_WHY.no_card, "each with the leaf's own sentence");
  ok(JSON.stringify(BODY).length < 40 * 1024, "the answer stays under 40 KiB");
  eq(ROTATION_ROW_CEILING, 13, "the route reads at most thirteen rows: the twelve cards and the stored flow");
  eq([BODY.flow.status, BODY.flow.funds.length, SHORT.flow.status], ["ok", 12, "pending"], "the body carries the flow plane, or says it is pending when none is stored");
  eq([rotationMode({}), rotationMode({ FLOWS_ROTATION: "on" }), rotationMode({ FLOWS_ROTATION: "ON " }), rotationMode({ FLOWS_ROTATION: "off" }), rotationMode({ FLOWS_ROTATION: "onn" })], ["owner", "on", "on", "off", "owner"], "SWITCH: unset or misspelt is owner only");
  ok(rotationOpen({ FLOWS_ROTATION: "on" }, false) && !rotationOpen({ FLOWS_ROTATION: "onn" }, false) && rotationOpen({}, true) && !rotationOpen({ FLOWS_ROTATION: "off" }, true), "and a member is admitted only by the exact word on");
  let trips = 0, asked = null;
  const store = { readMany: async (env, keys) => { trips++; asked = keys; return new Map([...Object.entries(SERIES).map(([t, s]) => ["card:" + t, { payload: JSON.stringify(rotationCard(s)) }]), ["rotation-flow", { payload: JSON.stringify(FLOW) }]]); } };
  const [row] = flowsRotationRows({ store, isOwner: () => false });
  eq([row.path, row.methods, row.auth], ["/api/flows/rotation", ["GET"], "flows"], "ROUTE: one GET row behind the Flows session");
  const res = await row.handler({ env: { FLOWS_ROTATION: "on" }, ctx: null, session: { username: "m" } });
  eq(await res.json(), JSON.parse(JSON.stringify(BODY)), "the handler answers the plane of the stored cards");
  eq([trips, asked.length, asked[0], asked[12]], [1, 13, "card:SPY", "rotation-flow"], "in one trip of thirteen primary keys");
  let refused = null;
  try { await row.handler({ env: { FLOWS_ROTATION: "off" }, ctx: null, session: { username: "m" } }); } catch (e) { refused = e; }
  ok(refused && refused.status === 404 && trips === 1, "switched off it is a 404 before any read");
  let gone = null;
  try { await flowsRotationRows({ store: { readMany: async () => null } })[0].handler({ env: { FLOWS_ROTATION: "on" }, ctx: null, session: { username: "m" } }); } catch (e) { gone = e; }
  ok(gone && gone.status === 503, "an unreadable store is a 503, never an empty plane");
}

{
  const text = HTML.slice(HTML.indexOf('<div class="rt" id="rt">'), HTML.indexOf("</dialog>", HTML.indexOf('id="rtInfoDlg"'))).replace(/<[^>]+>/g, " ");
  eq((HTML.match(/<h1[ >]/g) || []).length, 1, "PAGE: one h1");
  ok(/<h1 id="fxTitle">Rotation<\/h1>/.test(HTML) && /data-flows-page="rotation"/.test(HTML), "the heading says Rotation and the page owns the one-screen hook");
  ok(/href="\/flows\/rotation\/"[^>]*aria-current="page"/.test(HTML), "the rail marks Rotation on its own page");
  ok(/href="\/flows\/rotation\/"/.test(PAGES.FLOWS_PAGES.marketPage({ username: "t" })), "and every other page links it");
  ok(/\/assets\/js\/flows-rotation\.js\?v=\d+/.test(HTML) && /\/assets\/css\/flows-rotation\.css\?v=\d+/.test(HTML), "script and sheet are versioned");
  ok(/data-lens="flows"[^>]*disabled[^>]*title="Flows: loading the stored flow"/.test(HTML), "the Flows lens waits for the page's data before it can be pressed");
  ok(!COLOUR.test(JS) && !COLOUR.test(CSS), "no colour literal in the script or the sheet");
  ok(!/\/\/ |\/\*/.test(JS) && !/\/\*/.test(CSS), "no comment in either");
  ok(!/localStorage|sessionStorage|innerHTML/.test(JS), "no browser storage and no innerHTML");
  ok(!FORBID.test(text) && !/\b(buy|sell|tape|vendor)\b/i.test(JS), "no advice, provider or banned word in the copy");
  ok(/^FLOWS_ROTATION = "on"$/m.test(fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8")), "the switch ships on");
  const c = {};
  vm.createContext(c);
  vm.runInContext(JS, c);
  const T = c.__RotationTest;
  eq([...T.QUADS], [...R.ROTATION_QUADRANTS], "the page's quadrant names are the leaf's");
  for (const [x, y] of [[1, 1], [1, -1], [-1, -1], [-1, 1], [0, 0], [0, -1], [-0.0001, 0]]) eq(T.quadOf([x, y]), R.quadOf({ x, y }), `the page's quadrant rule is the leaf's at ${x}, ${y}`);
}

const browser = await launch();
async function mount(w, h, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", hasTouch: Boolean(o.touch) });
  const page = await ctx.newPage();
  const errors = [], asked = [];
  let hits = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/assets/js/flows-rotation.js" && o.js) return r.fulfill({ contentType: "text/javascript", body: o.js });
    if (u.pathname === "/assets/css/flows-rotation.css" && o.css) return r.fulfill({ contentType: "text/css", body: o.css });
    if (u.pathname === "/assets/js/flows-focus-keep.js" && o.nokeep) return r.fulfill({ contentType: "text/javascript", body: "" });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      return fs.existsSync(f) ? r.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" }) : r.fulfill({ status: 404, body: "" });
    }
    if (u.pathname.startsWith("/api/")) asked.push(u.pathname + u.search);
    if (u.pathname === "/api/flows/rotation") {
      hits++;
      if (o.failOnce && hits === 1) return r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
      return r.fulfill({ status: o.status || 200, contentType: "application/json", body: JSON.stringify(o.body || BODY) });
    }
    if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    return r.fulfill({ contentType: "text/html; charset=utf-8", body: o.html || HTML });
  });
  await page.goto("https://example.test/flows/rotation/");
  await page.waitForSelector("#rt[data-ready]", { timeout: 15000 });
  await page.waitForTimeout(300);
  return { ctx, page, errors, asked };
}

async function resizeKeepsDot(page) {
  const size = page.viewportSize();
  await page.focus('.rt-dot[data-t="SPY"]');
  const held = [];
  for (const width of [size.width - 80, size.width]) {
    await page.evaluate(() => { window.__plotSvg = document.querySelector("#rtPlot svg"); });
    await page.setViewportSize({ width, height: size.height });
    await page.waitForFunction(() => document.querySelector("#rtPlot svg") !== window.__plotSvg, null, { timeout: 5000 });
    held.push(await page.evaluate(() => (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.t || null : null)));
  }
  return held;
}

const read = (page) => page.evaluate(() => {
  const svg = document.querySelector("#rtPlot svg");
  const num = (e, a) => Number(e.getAttribute(a));
  const ax = [...svg.querySelectorAll(".rt-ax")];
  const v = ax.find((l) => l.getAttribute("x1") === l.getAttribute("x2")), h = ax.find((l) => l.getAttribute("y1") === l.getAttribute("y2"));
  const ticksX = [...svg.querySelectorAll(".rt-tick[text-anchor=middle]")].map((t) => ({ x: num(t, "x"), s: t.textContent }));
  const ticksY = [...svg.querySelectorAll(".rt-tick[text-anchor=end]")].map((t) => ({ y: num(t, "y") - 4, s: t.textContent }));
  const dots = [...svg.querySelectorAll(".rt-dot")].map((g) => ({ t: g.dataset.t, q: g.dataset.q, robust: g.dataset.robust, x: num(g.firstChild, "cx"), y: num(g.firstChild, "cy"), label: g.getAttribute("aria-label"), fill: getComputedStyle(g.firstChild).fill }));
  const labs = [...svg.querySelectorAll(".rt-lab")].map((t) => { const b = t.getBBox(); return { t: t.dataset.t, x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height }; });
  const rows = [...document.querySelectorAll("#rtList button.rt-row")].map((b) => ({ t: b.dataset.t, cells: [...b.children].map((c) => c.textContent), pressed: b.getAttribute("aria-pressed") }));
  const abs = [...document.querySelectorAll("#rtList .rt-row.abs")].map((b) => b.textContent);
  return { x0: num(v, "x1"), y0: num(h, "y1"), ticksX, ticksY, dots, labs, rows, abs, tails: svg.querySelectorAll(".rt-tail").length,
    state: (document.getElementById("rtState") || {}).textContent || null, kv: [...document.querySelectorAll("#rtCard dd")].map((d) => d.textContent),
    card: (document.querySelector("#rtCard h2") || {}).textContent || null, stamp: document.getElementById("rtStamp").textContent, week: document.getElementById("rtWkT").textContent,
    status: document.getElementById("rtStatus").textContent, quads: [...svg.querySelectorAll(".rt-qn")].map((t) => t.textContent),
    norms: [...document.querySelectorAll("#rtNorm button")].map((b) => b.dataset.v), vels: [...document.querySelectorAll("#rtVel button")].map((b) => b.dataset.v), valuetext: document.getElementById("rtWeek").getAttribute("aria-valuetext"),
    note: (document.querySelector("#rtList .rt-lh .note") || {}).textContent, untitled: [...document.querySelectorAll("#rtList button.rt-row .q")].filter((q) => q.title !== q.textContent).length };
});

const colsOk = async (page, w, label) => {
  const cols = await page.evaluate(() => getComputedStyle(document.querySelector("#rtList .rt-row.h")).gridTemplateColumns.split(" "));
  const want = w >= 900 && w <= 1180 ? ["40px", "48px", "48px"] : ["52px", "64px", "64px"];
  assert.deepEqual([cols[0], cols[2], cols[3]], want, `${label}: the list's fixed columns at ${w} px`);
  checks++;
};
const qcut = (page) => page.evaluate(() => [...document.querySelectorAll("#rtList button.rt-row .q")].filter((q) => q.scrollWidth > q.clientWidth + 0.5).map((q) => q.textContent));
const DD = (iso) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+iso.slice(5, 7) - 1] + " " + +iso.slice(8, 10);
const LONG = (iso) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(iso + "T00:00:00Z").getUTCDay()] + " " + DD(iso).split(" ").reverse().join(" ") + " " + iso.slice(0, 4);

const DROPPED = [0, 1, 5];
const GAPPED = (() => {
  const keep = BODY.flow.weeks.map((_, i) => i).filter((i) => !DROPPED.includes(i));
  const thin = (tails) => Object.fromEntries(Object.entries(tails).map(([k, v]) => [k, keep.map((i) => v[i])]));
  return { ...BODY, flow: { ...BODY.flow, weeks: keep.map((i) => BODY.flow.weeks[i]), funds: BODY.flow.funds.map((f) => ({ ...f, tails: thin(f.tails) })) } };
})();
const FLOW_WEEK_FOR = [0, 0, 0, 1, 2, 2, 3, 4];
async function lensWeeks(page) {
  const seen = [];
  for (let p = 0; p < BODY.weeks.length; p++) {
    await page.click('#rtLens button[data-lens="prices"]');
    await page.fill("#rtWeek", String(p));
    await page.dispatchEvent("#rtWeek", "input");
    await page.click('#rtLens button[data-lens="flows"]');
    const want = LONG(GAPPED.flow.weeks[FLOW_WEEK_FOR[p]]);
    const got = (await read(page)).week;
    assert.equal(got, want, `price week ${p} (${BODY.weeks[p]}) lands on the flow week ${FLOW_WEEK_FOR[p]}: ${got} against ${want}`);
    seen.push(got);
  }
  return seen;
}

const fits = (page) => page.evaluate(() => {
  const se = document.scrollingElement;
  const out = [];
  const vis = (el) => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
  for (const panel of document.querySelectorAll(".rt-panel")) {
    if (!vis(panel)) continue;
    const pr = panel.getBoundingClientRect();
    if (pr.bottom > innerHeight + 0.5 || pr.right > innerWidth + 0.5) out.push("panel off screen: " + panel.id);
    for (const el of panel.querySelectorAll("*")) {
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.left < pr.left - 1 || r.right > pr.right + 1 || r.top < pr.top - 1 || r.bottom > pr.bottom + 1) out.push(panel.id + " clips " + (el.className.baseVal !== undefined ? el.className.baseVal : el.className) + " " + (el.textContent || "").slice(0, 20));
    }
  }
  return { v: se.scrollHeight <= innerHeight, h: se.scrollWidth <= innerWidth, out: out.slice(0, 6) };
});

const fmt = (v) => { const cents = Math.floor(Math.round(Math.abs(v) * 10000) / 100 + 0.5); return (cents === 0 ? "" : v < 0 ? MINUS : "+") + Math.floor(cents / 100) + "." + String(cents % 100).padStart(2, "0"); };
const scaleOf = (ticks, key) => {
  const pts = ticks.map((t) => ({ p: t[key], v: Number(t.s.replace(MINUS, "-").replace("+", "")) }));
  const a = pts[0], b = pts[pts.length - 1];
  return (v) => a.p + ((v - a.v) / (b.v - a.v)) * (b.p - a.p);
};

async function audit(page, body, norm, vel, week, label) {
  const d = await read(page);
  const X = scaleOf(d.ticksX, "x"), Y = scaleOf(d.ticksY, "y");
  ok(Math.abs(X(0) - d.x0) < 0.6 && Math.abs(Y(0) - d.y0) < 0.6, `${label}: the axes cross at zero on the ticks' own scale`);
  ok(Y(1) < Y(-1) && X(1) > X(-1), `${label}: a larger change is higher on the screen and a wider gap is further right`);
  const key = norm + "|" + vel;
  for (const f of body.funds) {
    const p = f.tails[key][week];
    const dot = d.dots.find((o) => o.t === f.t);
    assert.ok(dot, `${label}: ${f.t} is drawn`);
    assert.ok(Math.abs(dot.x - X(p[0])) < 0.75 && Math.abs(dot.y - Y(p[1])) < 0.75, `${label}: ${f.t} sits at its gap and change (${dot.x}, ${dot.y}) against (${X(p[0])}, ${Y(p[1])})`);
    const quads = body.conventions.map((c) => R.quadOf({ x: f.tails[c.norm + "|" + c.vel][week][0], y: f.tails[c.norm + "|" + c.vel][week][1] }));
    const robust = quads.every((q) => q === quads[0]);
    const q = R.quadOf({ x: p[0], y: p[1] });
    assert.equal(dot.q, String(q), `${label}: ${f.t} carries its quadrant`);
    assert.equal(dot.robust, robust ? "1" : "0", `${label}: ${f.t} is filled only when all six windows agree`);
    const row = d.rows.find((r) => r.t === f.t);
    assert.deepEqual(row.cells, [f.t, robust ? R.ROTATION_QUADRANTS[quads[0]] : "Window-dependent", fmt(p[0]), fmt(p[1])], `${label}: ${f.t}'s row prints its state, gap and change`);
    assert.ok(dot.label.includes(fmt(p[0])) && dot.label.includes(robust ? R.ROTATION_QUADRANTS[q] : "window-dependent"), `${label}: ${f.t}'s spoken label says the same`);
    checks += 5;
  }
  eq(d.vels, ["5", "10", "21"], `${label}: the Velocity buttons run in order`);
  eq(d.norms, ["63", "126"], `${label}: and the Norm buttons run the same way`);
  eq(d.valuetext, d.week, `${label}: the week slider announces the date, not its index`);
  ok(/ · figures in (log %|typical days)$/.test(d.note), `${label}: the list head names the unit of its figures`);
  eq(d.untitled, 0, `${label}: every State cell carries its full text as its title`);
  const order = d.rows.map((r) => Number(r.cells[2].replace(MINUS, "-")));
  ok(order.every((v, i) => i === 0 || v <= order[i - 1]), `${label}: the list runs from the widest gap above its norm down`);
  for (let i = 0; i < d.labs.length; i++) for (let j = i + 1; j < d.labs.length; j++) {
    const a = d.labs[i], b = d.labs[j];
    assert.ok(!(a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0), `${label}: labels ${a.t} and ${b.t} overlap`);
  }
  checks++;
  eq(d.quads, [...R.ROTATION_QUADRANTS], `${label}: the four corners carry the leaf's names`);
  return d;
}

{
  const m = await mount(1440, 820);
  eq(m.errors, [], "DESKTOP: no page error");
  eq(m.asked, ["/api/flows/rotation"], "one request, to the rotation route, and no other");
  const last = BODY.weeks.length - 1;
  const d = await audit(m.page, BODY, 126, 10, last, "default");
  ok(d.stamp.includes("Fri 6 Nov 2026") && d.stamp.includes("251 sessions") && d.stamp.includes("12 funds"), "the stamp names the last close, the sessions and the funds");
  const chipOf = (page) => page.evaluate(() => { const c = document.querySelector(".rt-chip"), r = c.getBoundingClientRect(); return { text: c.textContent, w: r.width, h: r.height }; });
  const chip = await chipOf(m.page);
  ok(chip.text === "Funds vs each other \u00b7 not a forecast" && chip.text.split(/\s+/).length <= 14 && !/States/.test(chip.text) && chip.w > 0, `THE TITLE ROW'S CHIP SAYS WHAT THE PAGE COMPARES AND THAT IT IS NOT A FORECAST (${chip.text})`);
  const old = await mount(1440, 820, { html: HTML.replace("Funds vs each other \u00b7 not a forecast", "States, not a forecast") });
  ok((await chipOf(old.page)).text !== chip.text, "THE PLANTED WRONG BUILD THAT KEEPS THE OLD CHIP WORDS FAILS THE CHIP CHECK");
  await old.ctx.close();
  eq(d.dots.length, 12, "twelve dots");
  ok(/ · figures in log %$/.test(d.note), "the list head names the unit of its figures on the Prices lens");
  eq(await m.page.getAttribute('#rtVel button[data-v="10"]', "aria-pressed"), "true", "the default velocity span is 10 sessions");
  eq(d.tails, 12, "each with its weekly path");
  const far = BODY.funds.slice().sort((a, b) => Math.abs(b.tails["126|10"][last][0]) - Math.abs(a.tails["126|10"][last][0]))[0];
  eq(d.card, far.t, "the fund farthest from its norm is selected at rest");
  const gld = BODY.funds.find((f) => f.t === d.card);
  eq(d.kv[0], fmt(gld.tails["126|10"][last][0]) + " log %", "the card prints its gap");
  eq(d.kv[3], gld.close.toFixed(2), "and its last stored close");
  const up = d.dots.find((o) => o.q === "0" && o.robust === "1"), hollow = d.dots.find((o) => o.robust === "0");
  ok(up && hollow && up.fill !== hollow.fill && /rgba?\(0, 0, 0, 0\)|transparent/.test(hollow.fill), "a window-dependent dot is hollow and an agreed one is filled");
  eq(await fits(m.page), { v: true, h: true, out: [] }, "no page scroll and nothing clipped at 1440x820");
  await wdPrices(m.page, hollow.t, "default");

  await m.page.click('#rtNorm button[data-v="63"]');
  await m.page.click('#rtVel button[data-v="21"]');
  await audit(m.page, BODY, 63, 21, last, "norm 63, velocity 21");
  eq(await m.page.getAttribute('#rtNorm button[data-v="63"]', "aria-pressed"), "true", "the pressed window is marked");
  await m.page.click("#rtPrev");
  await m.page.click("#rtPrev");
  const back = await audit(m.page, BODY, 63, 21, last - 2, "two weeks back");
  eq(back.week, "Fri 23 Oct 2026", "the week label is that week's last session");
  eq(back.tails, 12, "paths end at the chosen week");
  ok(await m.page.isDisabled("#rtNext") === false && !(await m.page.isDisabled('#rtLens button[data-lens="flows"]')), "the Flows lens can be pressed once the flow is stored");
  ok(BODY.flow.weeks.includes(BODY.weeks[last - 2]), "the two lenses share the week the test steps back to");
  await m.page.click('#rtLens button[data-lens="flows"]');
  eq([(await read(m.page)).week, await m.page.isDisabled("#rtNext")], [back.week, false], "LENS: the Flows lens keeps the week the reader chose");
  await m.page.click('#rtLens button[data-lens="prices"]');
  eq([(await read(m.page)).week, await m.page.isDisabled("#rtNext")], [back.week, false], "and the Prices lens keeps it too");
  await m.page.fill("#rtWeek", "0");
  await m.page.dispatchEvent("#rtWeek", "input");
  const first = await audit(m.page, BODY, 63, 21, 0, "first week");
  eq(first.tails, 0, "the first week has no path behind it");
  ok(await m.page.isDisabled("#rtPrev"), "and no earlier week to step to");

  await m.page.focus('.rt-dot[data-t="SPY"]');
  await m.page.keyboard.press("Enter");
  const sel = await read(m.page);
  eq([sel.card, sel.rows.find((r) => r.t === "SPY").pressed], ["SPY", "true"], "KEYBOARD: Enter on a dot selects its fund, in the card and the list");
  await m.page.waitForFunction(() => document.activeElement && document.activeElement.dataset && document.activeElement.dataset.t === "SPY", null, { timeout: 5000 });
  eq(await m.page.evaluate(() => document.activeElement.dataset.t), "SPY", "and focus stays on that dot");
  eq(await resizeKeepsDot(m.page), ["SPY", "SPY"], "a repaint after the plot resizes keeps focus on the dot the reader was on");
  await m.page.click('#rtList button[data-t="COPX"]');
  eq((await read(m.page)).card, "COPX", "a list row selects too");
  eq(await m.page.getAttribute("#rtCard a.link", "href"), "/flows/ticker/?t=COPX", "the card links the fund's page");
  await m.page.fill("#rtWeek", String(last));
  await m.page.dispatchEvent("#rtWeek", "input");
  await m.page.click('#rtLens button[data-lens="flows"]');
  const fl = await auditFlow(m.page, BODY.flow, "flows lens", 63, 21);
  eq(await m.page.getAttribute('#rtLens button[data-lens="flows"]', "aria-pressed"), "true", "the Flows lens is marked pressed");
  await m.page.click('#rtLens button[data-lens="prices"]');
  await audit(m.page, BODY, 63, 21, BODY.weeks.length - 1, "back to prices");
  ok(fl.stamp.startsWith("Option flow through"), "the flow lens's stamp names the option flow");
  await m.page.click("#rtInfoBtn");
  ok(await m.page.evaluate(() => document.getElementById("rtInfoDlg").open && /states, not a forecast/.test(document.getElementById("rtInfoB").textContent)), "the info dialog opens and says what the page is not");
  const info = await m.page.evaluate(() => document.getElementById("rtInfoB").textContent);
  ok(info.includes("measured over the Velocity span") && !info.includes("changed over five sessions"), "the dialog says the change is measured over the Velocity span");
  ok(/Lean is that as a share of the fund's total option premium/.test(info) && /premium times its lean above all funds' lean/.test(info) && /In dollars, the excesses add to zero each session\./.test(info) && !/share of the group's/.test(info), "and defines lean and the excess identity in short sentences");
  ok(/A hollow dot is window-dependent\./.test(info) && !/depends on the window/.test(info), "and names the hollow dot with the one phrase the page uses everywhere");
  await m.page.keyboard.press("Escape");
  await m.ctx.close();
}

{
  eq(GAPPED.flow.weeks.length, BODY.weeks.length - 3, "LENS WEEKS: the stored flow has three weeks fewer than the prices");
  eq([GAPPED.flow.weeks.includes(BODY.weeks[5]), GAPPED.flow.weeks.includes(BODY.weeks[0]), GAPPED.flow.weeks.includes(BODY.weeks[7])], [false, false, true], "one price week has no flow week and two precede the first flow week");
  const m = await mount(1440, 820, { body: GAPPED });
  const seen = await lensWeeks(m.page);
  eq(seen.length, 8, "LENS WEEKS: every price week lands on the flow week that held that date, the nearest earlier one, or the first");
  eq(m.errors, [], "and nothing throws");
  await m.ctx.close();
}

for (const [w, h] of [[1280, 720], [1024, 768], [390, 844], [320, 640]]) {
  const m = await mount(w, h, { touch: w < 500 });
  eq(m.errors, [], `${w}x${h}: no page error`);
  await audit(m.page, BODY, 126, 10, BODY.weeks.length - 1, `${w}x${h}`);
  if (w >= 900) { eq(await qcut(m.page), [], `${w}x${h}: no State text is cut in the list`); await colsOk(m.page, w, `${w}x${h}`); }
  eq(await fits(m.page), { v: true, h: true, out: [] }, `${w}x${h}: no page scroll and nothing clipped on the plane`);
  if (w < 900) eq(await m.page.evaluate(() => { const r = document.querySelector(".rt-chip").getBoundingClientRect(); return r.width * r.height; }), 0, `${w}x${h}: the chip is not drawn under 900 px, so the info button holds the only explanation there`);
  await m.page.click('#rtLens button[data-lens="flows"]');
  await audit(m.page, BODY.flow, 126, 10, BODY.flow.weeks.length - 1, `${w}x${h} flows`);
  if (w >= 900) eq(await qcut(m.page), [], `${w}x${h} flows: no State text is cut in the list`);
  eq(await fits(m.page), { v: true, h: true, out: [] }, `${w}x${h}: the flow plane fits too`);
  if (w >= 900) await auditFlow(m.page, BODY.flow, `${w}x${h} flow card`);
  if (w < 900) {
    await m.page.click('#rtSeg3 button[data-v="funds"]');
    await colsOk(m.page, w, `${w}x${h} funds tab`);
    ok(/ · figures in typical days$/.test(await m.page.textContent("#rtList .rt-lh .note")) && await m.page.isVisible("#rtList .rt-lh .note"), `${w}x${h}: the Funds tab states the unit of its figures`);
    eq(await fits(m.page), { v: true, h: true, out: [] }, `${w}x${h}: the Funds panel fits`);
    await m.page.click('#rtList button[data-t="QQQ"]');
    eq(await m.page.getAttribute("#rtStage", "data-view"), "detail", "a tapped row opens Detail on a phone");
    eq(await fits(m.page), { v: true, h: true, out: [] }, `${w}x${h}: the Detail panel fits`);
    const small = await m.page.evaluate(() => [...document.querySelectorAll(".rt-seg3 button, .rt-seg button, .rt-step")].filter((b) => b.offsetParent && (b.getBoundingClientRect().height < 43.5)).length);
    eq(small, 0, "touch targets are 44 px tall");
  }
  await m.ctx.close();
}

{
  const m = await mount(1440, 820, { body: SHORT });
  const d = await read(m.page);
  eq(d.dots.length, 10, "ABSENT: ten funds drawn when two are set aside");
  ok(d.abs.length === 2 && d.abs.some((t) => t.includes("IAU") && t.includes(DASH) && t.includes(R.ROTATION_WHY.no_card)) && d.abs.some((t) => t.includes("SIL") && t.includes(R.ROTATION_WHY.short)), "each listed with a dash and its reason, never a zero");
  eq(d.note, "10 drawn, 2 set aside · figures in log %", "and the list head says how many are drawn and the unit");
  eq(await fits(m.page), { v: true, h: true, out: [] }, "and the list still fits");
  await m.ctx.close();
  const pend = await mount(1440, 820, { body: SHORT });
  ok(await pend.page.isDisabled('#rtLens button[data-lens="flows"]') && (await pend.page.getAttribute('#rtLens button[data-lens="flows"]', "title")) === "Flows: stored from the next nightly", "PENDING: with no stored flow the Flows lens is disabled and says when it comes");
  ok((await pend.page.evaluate(() => document.getElementById("rtFoot").textContent)).includes("Flows lens: " + DASH + " stored from the next nightly."), "and the legend says so with a dash");
  await pend.ctx.close();
  const none = await mount(1440, 820, { body: { v: 1, status: "unavailable", why: "too_few", funds: [], absent: [], dates: [], weeks: [] } });
  ok(/Too few funds have stored closes/.test((await read0(none.page)).plot) && (await none.page.$$(".rt-dot")).length === 0, "UNAVAILABLE: too few funds says so and draws nothing");
  const poke = () => none.page.evaluate(() => { for (const b of document.querySelectorAll("#rtLens button, #rtPrev, #rtNext")) b.click(); const w = document.getElementById("rtWeek"); w.value = "0"; w.dispatchEvent(new Event("input", { bubbles: true })); });
  await poke();
  eq(none.errors, [], "UNAVAILABLE: the lens, week buttons and slider do nothing and throw nothing");
  ok(await none.page.evaluate(() => ["#rtLens", "#rtWeek", "#rtPrev", "#rtNext"].every((q) => getComputedStyle(document.querySelector(q).closest(".rt-ctl")).display === "none")), "and the lens and week controls are not drawn when there is no plane");
  await none.ctx.close();
  const off = await mount(1440, 820, { status: 404 });
  ok(/switched off/.test((await read0(off.page)).plot), "OFF: a 404 says the page is switched off");
  await off.ctx.close();
  const fail = await mount(1440, 820, { failOnce: true });
  ok(/could not be read/.test((await read0(fail.page)).plot) && (await fail.page.$(".rt-retry")) !== null, "FAILED: a 503 says so and offers Retry");
  await fail.page.click(".rt-retry");
  await fail.page.waitForSelector('#rt[data-ready="ok"]');
  eq((await read(fail.page)).dots.length, 12, "and Retry draws the plane");
  await fail.ctx.close();
}

async function auditFlow(page, body, label, norm = 126, vel = 10) {
  const last = body.weeks.length - 1;
  const d = await audit(page, body, norm, vel, last, label);
  const axes = await page.evaluate(() => [...document.querySelectorAll("#rtPlot .rt-at")].map((t) => t.textContent));
  ok(axes.length === 2 && axes.every((t) => t.endsWith(", typical days")) && axes[0].startsWith("Excess against its norm"), `${label}: both axes say the flow is in typical days`);
  const pos = body.funds.find((f) => f.last.x > 0);
  await page.click(`#rtList button[data-t="${pos.t}"]`);
  const c = await read(page);
  eq(c.card, pos.t, `${label}: a row selects its fund`);
  const p = pos.tails[norm + "|" + vel][last];
  eq(c.kv[0], fmt(p[0]) + " typical days", `${label}: the card prints the excess against its norm in typical days`);
  eq(c.kv[1], fmt(p[1]) + " typical days", `${label}: and its change per five sessions`);
  ok(/^\+\$[\d.]+[KMB]? of \$[\d.]+[KMB]? premium$/.test(c.kv[2]) && /^[+−]\$/.test(c.kv[3]), `${label}: the last session's excess of its premium and the 21-session excess are signed dollars (${c.kv[2]}, ${c.kv[3]})`);
  const lean = (n, g) => (g > 0 ? (n / g * 100 >= 0 ? "+" : MINUS) + Math.abs(Math.round(n / g * 1000) / 10).toFixed(1) + "%" : DASH);
  eq(c.kv[4], lean(pos.last.n, pos.last.g) + " · " + lean(body.group.n, body.group.g), `${label}: the fund's lean beside the group's`);
  eq(c.kv.length, 5, `${label}: five figures in the card`);
  const dts = () => page.evaluate(() => [...document.querySelectorAll("#rtCard dt")].map((t) => t.textContent));
  const wantDts = ["Excess, " + DD(body.asOf), "Excess, " + body.group.stockSessions + " sessions to " + DD(body.asOf), "Lean " + DD(body.asOf) + ", fund · all funds"];
  eq((await dts()).slice(2), wantDts, `${label}: the excess and lean rows name the session they describe`);
  await page.click("#rtPrev");
  eq([(await dts()).slice(2), await page.evaluate(() => document.querySelector("#rtCard .sub").textContent.includes("week ending " + document.getElementById("rtWkT").textContent)), (await read(page)).week === LONG(body.weeks[last - 1])], [wantDts, true, true], `${label}: on an earlier week the header moves and the dated rows do not claim it`);
  await page.click("#rtNext");
  const wd = body.funds.find((f) => !f.robust);
  ok(wd, `${label}: the fixture holds a window-dependent fund`);
  await page.click(`#rtList button[data-t="${wd.t}"]`);
  const w = await read(page);
  ok(/^Window-dependent: (Above|Below) norm, (gaining|losing) in [1-5] of 6 windows\.$/.test(w.state), `${label}: a window-dependent fund's state reads in one phrase (${w.state})`);
  eq(await fits(page), { v: true, h: true, out: [] }, `${label}: nothing clipped with the flow card open`);
  const foot = await page.evaluate(() => document.getElementById("rtFoot").textContent);
  ok(foot.includes("In dollars the funds' excess flows add to zero each session."), `${label}: the legend says the excesses add to zero`);
  return { ...c, axes };
}

async function wdPrices(page, t, label) {
  await page.click(`#rtList button[data-t="${t}"]`);
  const d = await read(page);
  ok(/^Window-dependent: (Above|Below) norm, (gaining|losing) in [1-5] of 6 windows\.$/.test(d.state), `${label}: the card names the state in one phrase (${d.state})`);
  eq(d.rows.find((r) => r.t === t).cells[1], "Window-dependent", `${label}: the list says the same`);
  ok(d.dots.find((o) => o.t === t).label.includes(", window-dependent,"), `${label}: and the dot's spoken label`);
  const foot = await page.evaluate(() => document.getElementById("rtFoot").textContent);
  ok(foot.includes("Window-dependent") && !foot.includes("Depends on the window"), `${label}: and the legend`);
}

async function read0(page) { return page.evaluate(() => ({ plot: document.getElementById("rtPlot").textContent })); }

const FLOW_MUTANTS = [
  ["flow-lens-reads-prices", [["const cur = () => (flows() ? S.data.flow : S.data);", "const cur = () => S.data;"]]],
  ["flow-unit-dropped", [['const unit = flows() ? "typical days" : "log %";', 'const unit = "log %";']]],
  ["flow-excess-unsigned", [["F.money(L.x, true)", "F.money(L.x)"]]],
  ["flow-lean-undated", [["Lean ${F.day(d.asOf)}, fund · all funds", "Its lean, the group's"]]],
  ["flow-lean-unnamed", [["Lean ${F.day(d.asOf)}, fund · all funds", "Lean ${F.day(d.asOf)}, it · all funds"]]],
  ["flow-base-unnamed", [[' + " premium" : ""', ' : ""']]],
  ["flow-sessions-undated", [["Excess, ${G.stockSessions || DASH} sessions to ${F.day(d.asOf)}", "Excess, last ${G.stockSessions || DASH} sessions"]]],
  ["flow-state-long", [["`Window-dependent: ${QUADS[q]} in ${agree(st, q)} of ${d.conventions.length} windows.`", "`Depends on the window: ${QUADS[q]} here, under ${agree(st, q)} of ${d.conventions.length} windows.`"]]],
  ["lens-resets-week", [["S.week = Math.max(0, d.weeks.filter((w) => w <= was).length - 1);", "S.week = d.weeks.length - 1;"]]],
];
for (const [name, transforms] of FLOW_MUTANTS) {
  let js = JS;
  for (const [a, b] of transforms) { assert.equal(js.split(a).length, 2, `mutant ${name} applies once`); js = js.replace(a, () => b); }
  let why = null;
  const m = await mount(1440, 820, { js });
  try {
    await m.page.click("#rtPrev");
    const chosen = (await read(m.page)).week;
    await m.page.click('#rtLens button[data-lens="flows"]');
    assert.equal((await read(m.page)).week, chosen, "the lens press keeps the chosen week");
    await m.page.click("#rtNext");
    await auditFlow(m.page, BODY.flow, name);
  } catch (e) { why = String(e.message).slice(0, 110); }
  await m.ctx.close();
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS`);
}

const LENS_MUTANTS = [
  ["lens-keeps-index", [["S.week = Math.max(0, d.weeks.filter((w) => w <= was).length - 1);", "S.week = Math.min(S.week, d.weeks.length - 1);"]]],
  ["lens-exact-date-only", [["S.week = Math.max(0, d.weeks.filter((w) => w <= was).length - 1);", "S.week = Math.max(0, d.weeks.indexOf(was));"]]],
  ["lens-no-first-week-floor", [["S.week = Math.max(0, d.weeks.filter((w) => w <= was).length - 1);", "S.week = d.weeks.filter((w) => w <= was).length - 1;"]]],
  ["lens-strictly-earlier", [["S.week = Math.max(0, d.weeks.filter((w) => w <= was).length - 1);", "S.week = Math.max(0, d.weeks.filter((w) => w < was).length - 1);"]]],
];
for (const [name, transforms] of LENS_MUTANTS) {
  let js = JS;
  for (const [a, b] of transforms) { assert.equal(js.split(a).length, 2, `mutant ${name} applies once`); js = js.replace(a, () => b); }
  let why = null;
  const m = await mount(1440, 820, { js, body: GAPPED });
  try { await lensWeeks(m.page); } catch (e) { why = String(e.message).slice(0, 110); }
  await m.ctx.close();
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS`);
}

const CSS_MUTANTS = [
  ["flow-card-fixed-row", [["minmax(236px, auto)", "236px"]], 1280, 720, "flows"],
  ["state-narrow-columns-dropped", [["  .rt-row { grid-template-columns: 40px minmax(0, 1fr) 48px 48px; gap: 6px; }\n", ""]], 1024, 768, "prices"],
  ["narrow-columns-on-phones", [["}\n@media (min-width: 900px) and (max-width: 1180px) {\n", ""]], 390, 844, "phone-cols"],
];
for (const [name, transforms, w, h, lensName] of CSS_MUTANTS) {
  let css = CSS;
  for (const [a, b] of transforms) { assert.equal(css.split(a).length, 2, `mutant ${name} applies once`); css = css.replace(a, () => b); }
  let why = null;
  const m = await mount(w, h, { css });
  try {
    if (lensName === "flows") {
      await m.page.click('#rtLens button[data-lens="flows"]');
      await auditFlow(m.page, BODY.flow, name);
    } else if (lensName === "phone-cols") {
      await m.page.click('#rtSeg3 button[data-v="funds"]');
      await colsOk(m.page, w, name);
    } else {
      assert.deepEqual(await qcut(m.page), [], "no State text is cut in the list");
    }
  } catch (e) { why = String(e.message).slice(0, 110); }
  await m.ctx.close();
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS`);
}

const MUTANTS = [
  ["state-title-dropped", [["qc.title = say;", ""]]],
  ["velocity-unsorted", [[".map((c) => c.vel))].sort((a, b) => a - b);", ".map((c) => c.vel))];"]]],
  ["week-valuetext-dropped", [['r.setAttribute("aria-valuetext", $("rtWkT").textContent);', ""]]],
  ["unit-note-dropped", [[' + " · figures in " + (flows() ? "typical days" : "log %")', ""]]],
  ["dot-label-long", [['QUADS[q] : "window-dependent"', 'QUADS[q] : "depends on the window"']]],
  ["card-state-long", [["`Window-dependent: ${QUADS[q]} in ${agree(st, q)} of ${d.conventions.length} windows.`", "`Depends on the window: ${QUADS[q]} here, under ${agree(st, q)} of ${d.conventions.length} windows.`"]]],
  ["legend-state-long", [['k("h", "Window-dependent")', 'k("h", "Depends on the window")']]],
  ["norm-unsorted", [[".map((c) => c.norm))].sort((a, b) => a - b)", ".map((c) => c.norm))]"]]],
  ["info-hollow-old", [["A hollow dot is window-dependent.", "A hollow dot depends on the window."]]],
  ["info-excess-ambiguous", [["A fund's excess is its premium times its lean above all funds' lean.", "Each session a fund's excess is its premium times its lean less all funds' lean."]]],
  ["wrong-convention-read", [['const key = () => S.norm + "|" + S.vel;', 'const key = () => S.norm + "|10";']]],
  ["y-axis-upside-down", [["((ry.max - v) / (2 * ry.max))", "((v + ry.max) / (2 * ry.max))"]]],
  ["robust-from-default", [["robust: quads[0] !== null && quads.every((q) => q === quads[0])", "robust: quads[0] !== null"]]],
  ["quadrant-swapped", [["(p[1] >= 0 ? 3 : 2)", "(p[1] >= 0 ? 2 : 3)"]]],
  ["week-ignored", [["const pointOf = (f) => f.tails[key()][S.week];", "const pointOf = (f) => f.tails[key()][f.tails[key()].length - 1];"]]],
  ["sign-dropped", [["Number.isFinite(v) ? F.signed(v, dp) : DASH", "Number.isFinite(v) ? F.px(v, dp) : DASH"]]],
  ["absent-as-zero", [['r.append(el("b", "", a.t), el("span", "q", DASH + " " + a.say));', 'r.append(el("b", "", a.t), el("span", "q", "0.00"));']]],
  ["list-unsorted", [["return (pb ? pb[0] : -Infinity) - (pa ? pa[0] : -Infinity);", "return 0;"]]],
  ["lens-unguarded", [["if (!S.data || (v === \"flows\" && !flowOk())) return;", "if (v === \"flows\" && !flowOk()) return;"]]],
  ["labels-pile-up", [["if (placed.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) continue;", ""]]],
  ["resize-repaint-drops-focus", [["const again = heldT ? plot.querySelector", "const again = false ? plot.querySelector"]]],
];
for (const [name, transforms] of MUTANTS) {
  let js = JS;
  for (const [a, b] of transforms) { assert.equal(js.split(a).length, 2, `mutant ${name} applies once`); js = js.replace(a, () => b); }
  let why = null;
  const m = await mount(1440, 820, { js, body: name === "absent-as-zero" ? SHORT : BODY, nokeep: name === "resize-repaint-drops-focus" });
  try {
    if (name === "lens-unguarded") {
      const n = await mount(1440, 820, { js, body: { v: 1, status: "unavailable", why: "too_few", funds: [], absent: [], dates: [], weeks: [] } });
      await n.page.evaluate(() => document.querySelector('#rtLens button[data-lens="prices"]').click());
      assert.deepEqual(n.errors, [], "a lens click with no plane throws nothing");
      await n.ctx.close();
    } else if (name.startsWith("info-")) {
      await m.page.click("#rtInfoBtn");
      const info = await m.page.evaluate(() => document.getElementById("rtInfoB").textContent);
      assert.ok(/premium times its lean above all funds' lean/.test(info) && /A hollow dot is window-dependent\./.test(info), "the info dialog's wording");
    } else if (name === "card-state-long" || name === "legend-state-long") {
      const hollow = (await read(m.page)).dots.find((o) => o.robust === "0");
      await wdPrices(m.page, hollow.t, name);
    } else if (name === "resize-repaint-drops-focus") {
      assert.deepEqual(await resizeKeepsDot(m.page), ["SPY", "SPY"], "a repaint after the plot resizes keeps focus on the dot the reader was on");
    } else if (name === "absent-as-zero") {
      const d = await read(m.page);
      assert.ok(d.abs.every((t) => t.includes(DASH)), "an absent fund shows a dash");
    } else {
      await m.page.click('#rtNorm button[data-v="63"]');
      await m.page.click('#rtVel button[data-v="21"]');
      await m.page.click("#rtPrev");
      await audit(m.page, BODY, 63, 21, BODY.weeks.length - 2, name);
    }
  } catch (e) { why = String(e.message).slice(0, 110); }
  await m.ctx.close();
  console.log(`  planted ${name}: ${why || "NOT CAUGHT"}`);
  ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS`);
}

await browser.close();
console.log(`flows-rotation-render: ${checks} checks passed`);
