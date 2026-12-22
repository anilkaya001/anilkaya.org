import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { rotationCard, rotationFlow, rotationSeries } from "./lib/rotation-fixture.mjs";
import { DASH, MINUS, crowdFaults, day, layoutFaults, openBench, pct, px, signed, still, tableOf, wordFaults } from "./lib/bench-rig.mjs";
import { rotationPage } from "../shared/flows-pages.js";
import { rotationBody } from "../server/routes/flows-rotation.js";

let checks = 0;
const misses = [];
const ok = (c, m) => { checks++; if (!c) misses.push(m); };
const eq = (a, b, m) => { checks++; try { assert.deepEqual(a, b, m); } catch (e) { misses.push(e.message); } };
process.on("exit", () => { if (misses.length) { console.error(misses.join("\n\n") + `\n\n${misses.length} of ${checks} assertions failed`); process.exitCode = 1; } });
const PAGE = "/assets/js/flows-rotation.js", HELP = "/assets/js/flows-lux-macro.js", CSS = "/assets/css/flows-lux-macro.css", UI = "/assets/js/flows-ui.js";
const NEVER = /\b(will|should|buy now|sell now|rotate into|expect)\b/i;

const series = rotationSeries({ drift: { COPX: 0.0022, SIL: 0.0011, GLD: -0.0009, SPY: 0.0004, CPER: -0.0016 } });
series.IAU = { d: series.IAU.d.slice(-120), c: series.IAU.c.slice(-120) };
const cards = new Map(Object.entries(series).map(([t, q]) => [t, rotationCard(q)]));
const flow = rotationFlow({ tilt: { COPX: 0.05, CPER: -0.06 } });
flow.read.SILJ = "failed";
delete flow.g.SILJ;
delete flow.n.SILJ;
const BODY = rotationBody(cards, flow), NOFLOW = rotationBody(cards, null);
eq([BODY.v, BODY.status, BODY.flow.status], [2, "ok", "ok"], "the fixture's year of closes and of flow answers in both lenses");

function priceTruth() {
  const own = Object.keys(series).filter((t) => t !== "IAU"), days = series.SPY.d, n = days.length, logs = own.map((t) => series[t].c.map(Math.log)), mean = days.map((_, k) => logs.reduce((a, q) => a + q[k], 0) / own.length), out = {};
  own.forEach((t, i) => {
    const s = logs[i].map((v, k) => v - mean[k]);
    out[t] = Object.fromEntries([126, 63].map((half) => [half, s.map((v, k) => {
      if (!k) return null;
      let top = 0, all = 0;
      for (let j = 0; j < k; j++) { const w = 2 ** (-(k - 1 - j) / half); top += w * s[j]; all += w; }
      return 100 * (v - top / all);
    })]));
  });
  return { days, gap: out, n };
}
const TRUTH = priceTruth();
const NAMES = Object.fromEntries(BODY.funds.concat(BODY.absent).map((f) => [f.t, f.group]));
const QUADS = ["Above its norm, gaining", "Above its norm, losing", "Below its norm, losing", "Below its norm, gaining"];
const sent = (v) => { const c = Math.trunc(v * 1000); return (c % 5 === 0 ? c + Math.sign(v) : c) / 1000; };
const cornerOf = (x, y) => (x >= 0 ? (y >= 0 ? 0 : 1) : y >= 0 ? 3 : 2);

function wanted({ lens = "prices", norm = 126, vel = 10, on = null } = {}) {
  const D = lens === "flows" ? BODY.flow : BODY, days = D.days, k = on === null ? days.length - 1 : days.indexOf(on);
  const gapOf = lens === "flows" ? (t, half, i) => D.funds.find((f) => f.t === t).gap[half][i] : (t, half, i) => sent(TRUTH.gap[t][half][TRUTH.days.indexOf(days[i])]);
  const rows = D.funds.map((f) => {
    const x = gapOf(f.t, norm, k), y = (x - gapOf(f.t, norm, k - vel)) * 5 / vel;
    const held = [126, 63].flatMap((h) => [10, 5, 21].map((v) => cornerOf(gapOf(f.t, h, k), gapOf(f.t, h, k) - gapOf(f.t, h, k - v)))).filter((q) => q === cornerOf(x, y)).length;
    return { t: f.t, x, y, held };
  }).sort((a, b) => b.x - a.x);
  return { D, k, rows, day: days[k], last: k === days.length - 1 };
}

class Bad {
  constructor() { this.list = []; }
  is(got, want, what) { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) this.list.push(`${what}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 420)); }
  that(cond, what) { checks++; if (!cond) this.list.push(what); }
}
const named = (s) => s.replace(/ [+\u2212][\d.]+%?$/, "");
const amount = (v, flows) => (v > 0 ? "+" : v < 0 ? MINUS : "") + (flows ? px(Math.abs(v), 2) : pct(Math.abs(v) / 100, 1));

const plotOf = (page) => page.evaluate(() => {
  const svg = document.querySelector("#rtPlB svg.lx-svg"), num = (e, k) => Number(e.getAttribute(k));
  if (!svg) return null;
  return {
    w: num(svg, "width"), h: num(svg, "height"), text: [...svg.querySelectorAll("text")].map((t) => ({ s: t.textContent, x: num(t, "x"), y: num(t, "y"), c: t.getAttribute("class"), a: t.getAttribute("text-anchor") })),
    zero: svg.querySelector(".rt-zero").getAttribute("d"), dots: [...svg.querySelectorAll("circle")].filter((c) => !/lx-halo|po-ring|rt-week/.test(c.getAttribute("class") || "")).map((c) => ({ x: num(c, "cx"), y: num(c, "cy"), r: num(c, "r"), hollow: c.hasAttribute("stroke"), up: [window.FlowsUI.lux.hue("up"), window.FlowsUI.lux.hot("up")].includes(c.getAttribute("stroke") || c.getAttribute("fill")) })),
    ring: svg.querySelectorAll(".po-ring").length, weeks: svg.querySelectorAll(".rt-week").length,
    line: [...svg.querySelectorAll(".rt-usual")].map((e) => ["cx", "cy", "rx", "ry"].map((k) => num(e, k)))[0] || null, dust: [...svg.querySelectorAll(".rt-dust")].flatMap((e) => [...(e.getAttribute("d") || "").matchAll(/M([\d.]+) ([\d.]+)h/g)].map((m) => [Number(m[1]), Number(m[2])])),
  };
});

async function plane(o, view = {}) {
  const bad = new Bad(), W = wanted(view), flows = view.lens === "flows", S = await plotOf(o.page), z = /^M([\d.]+) .*M[\d.]+ ([\d.]+)H/.exec(S.zero), zx = Number(z[1]), zy = Number(z[2]);
  const read = (t) => Number(t.s.replace(MINUS, "-").replace(/%| a week/g, "")), across = S.text.filter((t) => t.y === S.h - 4 && t.s !== "its norm").map((t) => [read(t), t.x]), up = S.text.filter((t) => t.x === 4 && /^[+\u2212][\d.]+( a week)?$/.test(t.s)).map((t) => [read(t), t.y + 4]);
  bad.that(across.length >= 2 && up.length >= 2, "both scales are labelled: " + across.length + " and " + up.length);
  if (across.length < 2 || up.length < 2) return bad.list;
  const kx = across.map(([v, x]) => (x - zx) / v), ky = up.map(([v, y]) => (zy - y) / v), X = (v) => zx + v * kx[0], Y = (v) => zy - v * ky[0];
  bad.that(kx.every((k) => Math.abs(k / kx[0] - 1) < 0.03) && ky.every((k) => Math.abs(k / ky[0] - 1) < 0.03), "each scale is one straight scale through the norm");
  bad.that(kx[0] > 0 && ky[0] > 0, "above the norm lies to the right and gaining lies up");
  const dots = S.dots.filter((d) => d.r >= 3.6);
  bad.is(dots.length, W.rows.length, "a light for each fund that is not set aside");
  for (const r of W.rows) {
    const d = dots.slice().sort((a, b) => Math.hypot(a.x - X(r.x), a.y - Y(r.y)) - Math.hypot(b.x - X(r.x), b.y - Y(r.y)))[0];
    bad.that(Boolean(d) && Math.abs(d.x - X(r.x)) < 2.2 && Math.abs(d.y - Y(r.y)) < 2.2, `${r.t} stands at its gap and its speed: ${d && [d.x, d.y]} for ${[X(r.x).toFixed(1), Y(r.y).toFixed(1)]}`);
    if (d) bad.is([d.hollow, d.up], [r.held < 6, r.y >= 0], r.t + " is hollow where the windows disagree, green where it gains");
    const name = S.text.filter((t) => named(t.s).split(", ").includes(r.t));
    bad.that(name.length <= 1 && (!name.length || Math.hypot(name[0].x - X(r.x), name[0].y - Y(r.y)) < 90), r.t + " is named once, beside its light");
  }
  bad.that(S.text.filter((t) => W.rows.some((r) => named(t.s).split(", ").includes(r.t))).flatMap((t) => named(t.s).split(", ")).length >= W.rows.length - 2, "nearly every light is named");
  const { norm = 126, vel = 10 } = view, past = W.D.funds.flatMap((f) => f.gap[norm].map((x, i, g) => [x, (x - g[i - vel]) * 5 / vel]).slice(W.D.warm)), px2 = past.map(([x, y]) => [X(x), Y(y)]), inside = ([x, y]) => x > 2 && x < S.w - 2 && y > 4 && y < S.h - 18, [cx, cy, rx, ry] = S.line || [0, 0, 1, 1], out = ([x, y]) => Math.hypot((x - cx) / rx, (y - cy) / ry), root2 = (k) => Math.sqrt(past.reduce((a, p) => a + p[k] ** 2, 0) / past.length);
  bad.that(S.line && Math.abs(cx - zx) < 1.1 && Math.abs(cy - zy) < 1.1, "the dashed line stands about the norm");
  bad.that(Math.abs(px2.filter((p) => out(p) <= 1).length / px2.length - 0.9) < 0.012, `the dashed line holds nine sessions in ten: ${(px2.filter((p) => out(p) <= 1).length / px2.length).toFixed(3)}`);
  bad.that(Math.abs(rx / kx[0] / (ry / ky[0]) / (root2(0) / root2(1)) - 1) < 0.05, "each way by the spread of that way");
  bad.that(Math.abs(S.dust.length - px2.filter(inside).length) <= 6, `a grain for each stored session in view: ${S.dust.length} for ${px2.filter(inside).length}`);
  bad.that(px2.filter(inside).every(([x, y], i) => i % 7 || S.dust.some(([a, b]) => Math.abs(a - x) < 2.4 && Math.abs(b - y) < 2.4)), "and each grain where that session stood");
  for (const r of W.rows) {
    const t = S.text.find((q) => named(q.s) === r.t), far = out([X(r.x), Y(r.y)]);
    if (t && Math.abs(far - 1) > 0.04) bad.is(t.s, r.t + (far > 1 ? " " + (flows ? amount(r.x, true) : (r.x > 0 ? "+" : MINUS) + pct(Math.abs(r.x) / 100, 0)) : ""), r.t + " prints its gap only outside the line");
  }
  const slim = S.w < 480;
  bad.is(S.text.filter((t) => t.c === "lx-tx-2").map((t) => [t.s, t.x > zx, t.y < zy]).sort(), QUADS.map((q, i) => [slim ? q.replace(" its norm", "") : q, i < 2, i === 0 || i === 3]).sort(), "each corner says what it means, in its own corner");
  bad.is(await o.page.textContent("#rtPlB .rt-when"), day(W.day), "the slider names the session shown");
  if (flows) bad.that(across.every(([, x]) => x > 0) && !S.text.some((t) => /%/.test(t.s)), "flows are counted in typical days and never as a percentage");
  return bad.list;
}

async function list(o, view = {}) {
  const bad = new Bad(), W = wanted(view), flows = view.lens === "flows", rows = await tableOf(o.page, "#rtBaB");
  bad.is(rows.map((r) => r.t.parts.filter(Boolean)[0]), [...W.rows.map((r) => r.t), ...W.D.absent.map((a) => a.t)], "the funds stand by their gap, those set aside last");
  bad.is(rows.every((r) => r.h), await o.page.evaluate(() => innerWidth >= 1200), "the count of windows leaves first where the row is narrow");
  rows.slice(0, W.rows.length).forEach((r, i) => {
    const q = W.rows[i], tone = (v) => (v > 0 ? "up" : v < 0 ? "down" : null);
    bad.is([r.g.text, r.y.text, r.h ? r.h.text : q.held + " of 6"], [amount(q.x, flows), signed(q.y, flows ? 2 : 1), q.held + " of 6"], q.t + " prints its gap, its speed and how many windows agree");
    bad.is([r.g.tone, r.y.tone], [tone(q.x), tone(q.y)], q.t + "'s tones follow the signs");
    bad.is(r.t.parts.filter(Boolean)[1], NAMES[q.t], q.t + " says what it holds");
    bad.is(r.b.marks, 1, q.t + " draws its gap by session");
  });
  rows.slice(W.rows.length).forEach((r, i) => bad.is([r.g.text, r.y.text, r.h ? r.h.text : DASH], [DASH, DASH, DASH], W.D.absent[i].t + " is set aside with dashes, never zeros"));
  const said = await o.page.$$eval("#rtBaB .lx-mk text", (a) => a.map((t) => t.textContent));
  bad.is(said.filter((t) => W.D.absent.some((a) => a.say === t)), W.D.absent.map((a) => a.say), "with the reason in its row");
  return bad.list;
}

async function bands(o, view = {}) {
  const bad = new Bad(), W = wanted(view), norm = view.norm || 126, top = Math.max(...W.D.funds.flatMap((f) => f.gap[norm].slice(W.D.warm).map(Math.abs)));
  const got = await o.page.$$eval("#rtBaB .lx-tr:not(.lx-th)", (rows) => rows.map((r) => { const svg = r.querySelector('[data-k="b"] svg'), p = svg && [...svg.querySelectorAll("path")].find((x) => x.getAttribute("stroke") === "var(--label-2)"); return { t: r.querySelector(".lx-tk").textContent, h: svg ? Number(svg.getAttribute("height")) : 0, w: svg ? Number(svg.getAttribute("width")) : 0, d: p ? p.getAttribute("d") : null }; }));
  for (const g of got.slice(0, W.rows.length)) {
    const pts = [...g.d.matchAll(/([\d.]+)[ ,]([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]), v = W.D.funds.find((f) => f.t === g.t).gap[norm].slice(W.D.warm), mid = g.h / 2;
    bad.is(pts.length, v.length, g.t + " has a point for each session since the norm is warm");
    if (pts.length === v.length) bad.that(pts.every((p, i) => Math.abs(p[1] - (mid - v[i] / top * (mid - 3))) < 0.12), g.t + " is drawn on the one scale of all funds");
  }
  return bad.list;
}

async function said(o, view = {}) {
  const bad = new Bad(), W = wanted(view), a = W.rows[0], b = W.rows[W.rows.length - 1], go = (r) => (r.y >= 0 ? "gaining" : "losing"), lead = W.last ? "" : day(W.day) + ": ";
  bad.is((await o.page.textContent("#rtSay .bx-say-t")).replaceAll("\u00a0", " "), lead + (view.lens === "flows" ? `${a.t} buying ${W.last ? "runs" : "ran"} ${px(a.x, 1)} typical days above its norm; ${b.t} ${px(Math.abs(b.x), 1)} below.` : `${a.t} ${W.last ? "stands" : "stood"} ${pct(a.x / 100, 0)} above its norm, ${go(a)}; ${b.t} ${pct(Math.abs(b.x) / 100, 0)} below, ${go(b)}.`), "the sentence names both ends");
  bad.that((await o.page.textContent("#rtSay .bx-say-r")).includes(String(W.D.funds.length - 1)), "and says how many others each is measured against");
  return bad.list;
}

const browser = await launch(), html = rotationPage({ username: "t" }), SIZES = { d: false, w: false, t: true, m: true };
ok(!/<table|Loading\.\.\.|undefined/.test(html) && /id="rtPlB"/.test(html) && /id="rtBaB"/.test(html), "the served page holds both panes and nothing broken");
async function open({ size = "d", hash = "", body = BODY, patch = {}, api = null, touch = null } = {}) {
  const o = await openBench(browser, { html, url: "/flows/rotation/" + hash, size, patch, touch, api: api || ((u) => (u.pathname === "/api/flows/rotation" ? body : undefined)) });
  await o.page.waitForFunction(() => { const s = document.getElementById("rtStatus"); return s && s.textContent && !/Loading/.test(s.textContent); }, null, { timeout: 30000 });
  await still(o.page);
  return o;
}
const all = async (o, view = {}) => {
  await o.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  return [...await plane(o, view), ...await list(o, view), ...await bands(o, view), ...await said(o, view)];
};

for (const [size, scrolls] of Object.entries(process.env.PLANTS_ONLY ? {} : SIZES)) for (const lens of ["prices", "flows"]) {
  const o = await open({ size, hash: lens === "flows" ? "#lens=flows" : "" });
  eq(o.errors, [], size + " " + lens + ": no script failed");
  eq(await layoutFaults(o.page, { scrolls }), [], `${size} ${lens}: nothing is cut, nothing overlaps, no pane is empty and every target is reachable`);
  eq(await wordFaults(o.page, { never: NEVER }), [], `${size} ${lens}: sentences are short, in TRT, and claim nothing`);
  if (size !== "m") eq(await all(o, { lens }), [], `${size} ${lens}: every figure and every light is the stored series'`);
  else {
    eq([...await plane(o, { lens }), ...await said(o, { lens })], [], `m ${lens}: the plane and the sentence are the stored series'`);
    const rows = await tableOf(o.page, "#rtBaB"), W = wanted({ lens });
    eq(rows.slice(0, W.rows.length).map((r) => r.t.parts.filter(Boolean)), W.rows.map((r) => [r.t, NAMES[r.t]]), `m ${lens}: a phone row says what the fund holds under its ticker`);
    eq(rows.slice(0, W.rows.length).map((r) => r.g.parts), W.rows.map((r) => [amount(r.x, lens === "flows"), signed(r.y, lens === "flows" ? 2 : 1) + " a week"]), `m ${lens}: a row says its gap over its speed`);
  }
  eq(o.requests.filter((r) => r.startsWith("/api/flows/")).filter((r) => !/names|rotation|now|sky|meta/.test(r)), [], size + " " + lens + ": it reads one route of its own");
  await o.close();
}

for (const view of [{ norm: 63 }, { vel: 21 }, { norm: 63, vel: 5, lens: "flows" }, { on: BODY.days[60] }]) {
  const q = new URLSearchParams();
  if (view.lens) q.set("lens", view.lens);
  if (view.norm) q.set("norm", view.norm);
  if (view.vel) q.set("speed", view.vel);
  if (view.on) q.set("d", view.on);
  const o = await open({ hash: "#" + q });
  eq(await all(o, view), [], "an address opens its norm, its speed and its session: " + q);
  await o.close();
}

async function steering(o) {
  const bad = new Bad(), { page } = o, W = wanted(), state = () => page.evaluate(() => [location.hash, (document.querySelector("#rtBaB [data-on] .lx-tk") || {}).textContent || null]);
  await page.focus("#rtPlB .ev-hero");
  await page.keyboard.press("Home");
  bad.is(await state(), ["#t=" + W.rows[0].t, W.rows[0].t], "Home chooses the fund furthest above its norm");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  bad.is(await state(), ["#t=" + W.rows[1].t, W.rows[1].t], "the arrow keys go through the funds");
  const S = await plotOf(page);
  bad.is([S.ring, S.weeks], [1, 8], "the chosen fund is ringed and its last eight weeks are marked");
  await page.click(`#rtBaB .lx-tr:has(.lx-tk:text-is("${W.rows[4].t}")) .lx-go`);
  bad.is(await state(), ["#t=" + W.rows[4].t, W.rows[4].t], "a row chooses its fund");
  await page.click(`#rtBaB .lx-tr:has(.lx-tk:text-is("${W.rows[4].t}")) .lx-go`);
  bad.is(await state(), ["", null], "and a second press lets it go");
  await page.click('#rtPl .ui-seg button:text-is("Flows")');
  bad.list.push(...await all(o, { lens: "flows" }));
  await page.click('#rtPl .ui-seg button:text-is("Fast norm")');
  await page.selectOption("#rtVel", "21");
  bad.list.push(...await all(o, { lens: "flows", norm: 63, vel: 21 }));
  bad.is((await state())[0], "#lens=flows&norm=63&speed=21", "the address keeps the three choices");
  await page.focus("#rtDay");
  await page.keyboard.press("ArrowLeft");
  bad.list.push(...await all(o, { lens: "flows", norm: 63, vel: 21, on: BODY.flow.days[BODY.flow.days.length - 2] }));
  return bad.list;
}
{ const o = await open(); eq(await steering(o), [], "the plane is steered by key, by row and by its controls"); await o.close(); }

if (!process.env.PLANTS_ONLY) { const o = await open({ size: [720, 3000] }); eq(await crowdFaults(o.page), [], "a narrow window with a mouse: two lines never share one line's height"); await o.close(); }

const CROWD = "2026-09-25", FUNDS = BODY.funds.map((f) => f.t).sort();
for (const size of ["d", "m"]) {
  const o = await open({ size, hash: "#d=" + CROWD });
  eq(await layoutFaults(o.page, { scrolls: SIZES[size] }), [], size + ": the names stay apart on the session that crowds them most");
  eq(await o.page.evaluate((all) => { const said = [...document.querySelectorAll("#rtPl svg text")].flatMap((t) => t.textContent.replace(/ [+\u2212][\d.]+%?$/, "").split(", ")); return all.filter((t) => !said.includes(t)); }, FUNDS), [], size + ": and every fund is still named");
  await o.close();
}

const lines = (page) => page.evaluate(() => ({ say: document.querySelector("#rtSay .bx-say-t").textContent, panes: [...document.querySelectorAll("#rtV .bx-b")].map((b) => (b.querySelector(".bx-none") || b).textContent.trim()), retry: Boolean(document.getElementById("rtRetry")) }));
const FAILED = "The stored closes could not be read just now.";
for (const [name, body, want] of [
  ["a failed read", { httpStatus: 503, body: "{}" }, { say: FAILED, panes: [DASH + " not read", DASH + " not read"], retry: true }], ["a dropped read", "abort", { say: FAILED, panes: [DASH + " not read", DASH + " not read"], retry: true }],
  ["too few funds", { v: 2, status: "unavailable", why: "too_few", funds: [], absent: [], flow: { status: "pending" } }, { say: "Too few funds hold a year of closes.", panes: Array(2).fill(DASH + " Fewer than three funds hold 200 closes."), retry: false }],
]) { const o = await open({ body }); eq(await lines(o.page), want, name + " is said in words"); eq(o.errors, [], name + " breaks nothing"); await o.close(); }
async function noflow(o) { return (await lines(o.page)); }
{ const o = await open({ hash: "#lens=flows", body: NOFLOW }); eq(await noflow(o), { say: "No year of option flow is stored for these funds yet.", panes: Array(2).fill(DASH + " The flow of these funds is not stored yet."), retry: false }, "flows that are not stored say so and the switch stays"); eq(await o.page.locator("#rtPl .ui-seg").count(), 2, "with the way back to prices"); await o.close(); }
async function retried(patch = {}) {
  const bad = new Bad();
  let n = 0;
  const o = await open({ patch, api: (u) => (u.pathname === "/api/flows/rotation" ? (n++ ? BODY : { httpStatus: 500, body: "{}" }) : undefined) });
  if (!(await lines(o.page)).retry) { await o.close(); throw new Error("the failed page offers no Retry"); }
  await o.page.click("#rtRetry");
  await o.page.waitForTimeout(900);
  bad.is([n, (await lines(o.page)).retry], [2, false], "Retry reads again and goes away");
  if (n === 2) bad.list.push(...await all(o));
  await o.close();
  return bad.list;
}
eq(await retried(), [], "a failed read is one press from the page");

async function settles(size, patch = {}) {
  let go = null;
  const held = new Promise((done) => { go = done; }), o = await openBench(browser, { html, url: "/flows/rotation/", size, patch, api: (u) => (u.pathname === "/api/flows/rotation" ? held.then(() => BODY) : undefined) });
  const boxes = () => o.page.evaluate((phone) => ["#fxTitle", "#rtSay", "#rtPl", "#rtBa"].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [q, Math.round(b.left), Math.round(b.top), Math.round(b.width), phone && q === "#rtBa" ? 0 : Math.round(b.height)]; }), size === "m");
  await o.page.evaluate(() => document.fonts.ready);
  await o.page.waitForTimeout(400);
  await still(o.page);
  const was = await boxes();
  go();
  await o.page.waitForFunction(() => { const s = document.getElementById("rtStatus"); return s && s.textContent && !/Loading/.test(s.textContent); }, null, { timeout: 30000 });
  await still(o.page);
  const now = await boxes();
  await o.close();
  return now.filter((b, i) => JSON.stringify(b) !== JSON.stringify(was[i])).map((b) => b.join(" "));
}
for (const size of ["d", "w", "m"]) eq(await settles(size), [], size + ": nothing on the page moves when the closes land");

const cornersOf = (f, k) => [126, 63].flatMap((h) => [10, 5, 21].map((v) => cornerOf(f.gap[h][k], f.gap[h][k] - f.gap[h][k - v])));
const SPLIT = BODY.days.find((d, k) => k >= BODY.warm + 21 && BODY.funds.some((f) => { const q = cornersOf(f, k), n = (c) => q.filter((x) => x === c).length; return n(q[0]) !== n(q[3]); }));
ok(SPLIT, "the fixture holds a session on which the two norms count different windows for a fund");
const HOLD = { split: [{ hash: "#d=" + SPLIT }, list, { on: SPLIT }], plane: [{}, plane, {}], list: [{}, list, {}], bands: [{}, bands, {}], said: [{}, said, {}], flows: [{ hash: "#lens=flows" }, all, { lens: "flows" }], early: [{ hash: "#d=" + BODY.days[60] }, all, { on: BODY.days[60] }], fast: [{ hash: "#norm=63&speed=21" }, all, { norm: 63, vel: 21 }] };
const PLANTS = [
  ["the speed not brought to a week", HOLD.fast, { [PAGE]: [["(gap[k] - gap[k - vel]) * WEEK / vel", "(gap[k] - gap[k - vel])"]] }],
  ["the slow norm whatever is chosen", HOLD.fast, { [PAGE]: [["const p = pointOf(fund.gap[norm], k, vel, warm);", "const p = pointOf(fund.gap[126], k, vel, warm);"]] }],
  ["gaining told by the gap and not by its speed", HOLD.plane, { [PAGE]: [["const tone = (r) => L.toneOf(r.now.y);", "const tone = (r) => L.toneOf(r.now.x);"]] }],
  ["a light filled where the windows disagree", HOLD.plane, { [PAGE]: [["if (d.r.now.firm) point(", "if (d) point("]] }],
  ["the plane upside down", HOLD.plane, { [PAGE]: [["Y = (v) => y0 + (my - v) / (2 * my) * (y1 - y0)", "Y = (v) => y0 + (my + v) / (2 * my) * (y1 - y0)"]] }],
  ["the windows counted against the other norm", HOLD.split, { [PAGE]: [["held = all.filter((o) => o && quadOf(o) === q).length", "held = all.filter((o) => o && quadOf(o) === quadOf(all[3])).length"]] }],
  ["a fund set aside printed as zero", HOLD.list, { [PAGE]: [["put(n, r.now ? gapSaid(r.now.x) : null, r.now", "put(n, r.now ? gapSaid(r.now.x) : gapSaid(0), r.now"]] }],
  ["a scale of its own for each fund", HOLD.bands, { [PAGE]: [["Y = (q) => y0 - q / S.band * (y0 - 3)", "Y = (q) => y0 - q / Math.max(...v.map(Math.abs)) * (y0 - 3)"]] }],
  ["flows printed as a percentage", HOLD.flows, { [PAGE]: [["(flows() ? F.px(Math.abs(v), 2) : F.pct(Math.abs(v) / 100, 1));", "F.pct(Math.abs(v) / 100, 1);"]] }],
  ["an early session told as the last", HOLD.early, { [PAGE]: [["(last ? \" stands \" : \" stood \")", "\" stands \""]] }],
  ["the last session shown under another date", HOLD.early, { [PAGE]: [["const D = lens(), k = at();\n    return D.funds", "const D = lens(), k = D.days.length - 1;\n    return D.funds"]] }],
  ["a line that holds eight sessions in ten", HOLD.plane, { [PAGE]: [["const USUAL = 0.9;", "const USUAL = 0.8;"]] }],
  ["the dust of the slow norm whatever is chosen", HOLD.fast, { [PAGE]: [["const p = pointOf(f.gap[S.norm], i, S.vel, D.warm);", "const p = pointOf(f.gap[126], i, S.vel, D.warm);"]] }],
  ["a figure on a fund that stands where funds usually do", HOLD.plane, { [PAGE]: [["Math.hypot(d.r.now.x / past.rx, d.r.now.y / past.ry) > 1, more", "Math.hypot(d.r.now.x / past.rx, d.r.now.y / past.ry) > 0, more"]] }],
  ["the ends of the sentence swapped", HOLD.said, { [PAGE]: [["a = rows[0], b = rows[rows.length - 1], last", "b = rows[0], a = rows[rows.length - 1], last"]] }],
];
for (const [name, [opts, judge, view], patch] of PLANTS) { const o = await open({ ...opts, patch }); const bad = await judge(o, view).catch((e) => [String(e)]); await o.close(); ok(bad.length > 0, "PLANTED WRONG BUILD caught: " + name); }
{ const o = await open({ patch: { [PAGE]: [["if (S.pick && !rows.some((r) => r.t === S.pick)) S.pick = null;", "S.pick = null;"]] } }); ok((await steering(o).catch((e) => [String(e)])).length > 0, "PLANTED WRONG BUILD caught: a choice that is forgotten"); await o.close(); }
ok((await retried({ [PAGE]: [["function retry() { if (S.pending) return; S.refocus = true; load(); }", "function retry() { if (S.pending) return; S.refocus = true; }"]] })).length > 0, "PLANTED WRONG BUILD caught: a Retry that reads nothing");
ok((await settles("m", { [CSS]: [[".bx-b[data-wait] { min-height: var(--bx-wait, 544px); }", ".bx-b[data-wait] { min-height: 40px; }"]] })).length > 0, "PLANTED WRONG BUILD caught: a phone page that moves when its closes land");
for (const [name, patch, size, hash] of [
  ["a page taller than the screen", { [CSS]: [[".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 100dvh; padding-bottom: 12px; overflow: hidden; }", ".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 130dvh; }"]] }, "d"],
  ["names written over each other", { [PAGE]: [["const hit = spots.find(([x, y]) => free([x, y, x + w, y + 12]));", "const hit = spots[0];"], ["for (const d of groups(dots.slice().sort((a, b) => b.on - a.on), 9)) {", "for (const d of dots.flatMap((q) => groups([q], 0))) {"]] }, "m", "#d=" + CROWD],
  ["a sentence of fifteen words", { [PAGE]: [["    const D = lens();\n    if (!D) return flows()", "    if (S.P) return \"One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.\";\n    const D = lens();\n    if (!D) return flows()"]] }, "d"],
]) { const o = await open({ size, patch, hash }); ok([...await layoutFaults(o.page, { scrolls: SIZES[size] }), ...await wordFaults(o.page, { never: NEVER })].length > 0, "PLANTED WRONG BUILD caught: " + name); await o.close(); }

await browser.close();
if (!misses.length) console.log(`\u2713 flows-rotation-render: ${checks} assertions: Rotation in both lenses at four sizes, every light, row and band against its own sum of the closes, its controls, its keys and its states, ${PLANTS.length + 6} planted wrong builds caught`);
