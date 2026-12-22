import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://door.example.test";
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
const DOOR = fs.readFileSync(path.join(ROOT, "assets/js/flows-door.js"), "utf8");
const SHEET = fs.readFileSync(path.join(ROOT, "assets/css/flows-door.css"), "utf8");
const CURVES = fs.readFileSync(path.join(ROOT, "assets/css/flows-g2.css"), "utf8");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const SIGN_IN = PAGES.designShell(PAGES.loginPage(), true), ABOUT = PAGES.designShell(PAGES.aboutPage(), true), LOST = PAGES.designShell(PAGES.notFoundPage(), true);
{
  const count = (html, re) => (html.match(re) || []).length;
  for (const [name, html] of [["the sign-in page", SIGN_IN], ["About", ABOUT], ["the not-found page", LOST]]) {
    eq(count(html, /<canvas class="fx-door"/g), 1, `${name} carries one surface`);
    eq(count(html, /id="fxStill"/g), 1, "with one control that stops the motion");
    eq([count(html, /flows-door\.css\?v=\d+/g), count(html, /flows-door\.js\?v=\d+/g)], [1, 1], "and its sheet and script once, versioned");
    ok(/not market data/i.test(html), "and says that it is a model and not market data");
  }
  const said = /volatility (\d+)%, skew \u2212([\d.]+), a report on day (\d+)/.exec(SIGN_IN), data = /data-vol="([\d.]+)" data-rho="(-[\d.]+)" data-day="(\d+)"/.exec(SIGN_IN);
  eq([said[1] / 100, -said[2], Number(said[3])], [Number(data[1]), Number(data[2]), Number(data[3])], "THE CAPTION STATES THE NUMBERS THE SURFACE IS DRAWN FROM");
  const home = PAGES.designShell(PAGES.overviewPage({ username: "t", design: true }), true);
  eq([count(home, /fx-door/g), count(home, /flows-door/g)], [0, 0], "a working page carries none of it");
  eq(count(PAGES.loginPage(), /<canvas/g), 0, "and with the design off the sign-in page has no canvas");
  const own = SHEET.replace(/url\("[^"]*"\)/g, "").split("\n").filter((l) => !/^\s*\.flows-body\[data-lux="1"\](?:\[data-lift\])?(?: >)? \.(?:topbar|pill)|--halo:/.test(l)).join("\n");
  ok(!/#[0-9a-f]{3,8}\b|\brgba?\(/i.test(DOOR + own) && own.length > SHEET.length / 3, "no colour literal in the script or the sheet, but in the bar, whose rules are the site's word for word (flows-public holds them)");
}

const cnd = (x) => {
  if (x < -37) return 0;
  if (x > 9) return 1;
  let s = x, t = x;
  if (Math.abs(x) < 6) { for (let i = 1; i < 260; i++) { t *= x * x / (2 * i + 1); s += t; if (Math.abs(t) < 1e-18 * Math.abs(s)) break; } return 0.5 + s * Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI); }
  let f = 0;
  for (let i = 60; i > 0; i--) f = i / (Math.abs(x) + f);
  const q = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) / (Math.abs(x) + f);
  return x > 0 ? 1 - q : q;
};
const FIT = { eta: 1.05, gamma: 0.45 };
ok(FIT.eta * (1 + 0.85) <= 2, "GATHERAL AND JACQUIER'S BOUND HOLDS at the steepest skew the sliders allow, so no setting has a static arbitrage");
const theta = (S, t) => S.vol ** 2 * t + (t * 365 > S.day ? S.move ** 2 : 0);
const variance = (S, t, k) => { const th = theta(S, t), f = FIT.eta / (th ** FIT.gamma * (1 + th) ** (1 - FIT.gamma)); return th / 2 * (1 + S.rho * f * k + Math.sqrt((f * k + S.rho) ** 2 + 1 - S.rho ** 2)); };
const call = (S, t, k) => { const w = variance(S, t, k), r = Math.sqrt(w), d1 = -k / r + r / 2; return cnd(d1) - Math.exp(k) * cnd(d1 - r); };
function reference(S, t, k) {
  const h = 2e-3 * Math.sqrt(theta(S, t)), K = (x) => Math.exp(x), c = [-2, -1, 0, 1, 2].map((i) => call(S, t, k + i * h));
  const d1 = (c[0] - 8 * c[1] + 8 * c[3] - c[4]) / (12 * h), d2 = (-c[0] + 16 * c[1] - 30 * c[2] + 16 * c[3] - c[4]) / (12 * h * h);
  return { up: -d1 / K(k), p: (d2 - d1) / K(k) };
}

const SETS = [{ vol: 0.24, rho: -0.55, day: 45, move: 0.07 }, { vol: 0.9, rho: -0.85, day: 45, move: 0.2 }, { vol: 0.1, rho: 0.3, day: 45, move: 0 }, { vol: 0.4, rho: 0, day: 45, move: 0.12 }];
const DATES = [3 / 365, 14 / 365, 44 / 365, 47 / 365, 0.5, 1];
function judgeMath(rows) {
  const bad = [];
  rows.forEach((r) => {
    const S = SETS[r.s], ref = reference(S, r.t, r.k), at = `vol ${S.vol} skew ${S.rho} day ${Math.round(r.t * 365)} k ${r.k.toFixed(3)}`;
    if (Math.abs(r.up - ref.up) > 2e-6) bad.push(`the chance above is ${r.up} and the price says ${ref.up} (${at})`);
    if (Math.abs(r.p - ref.p) > 2e-4 * Math.max(1, ref.p)) bad.push(`the density is ${r.p} and the price's curvature is ${ref.p} (${at})`);
  });
  return bad;
}

const browser = await launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
async function open(html, { w = 1280, h = 800, dpr = 1, motion = false, script = DOOR, sheet = SHEET, curves = CURVES, plain = false, before = null, media = null } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, reducedMotion: motion ? "no-preference" : "reduce", ...(media || {}) });
  const p = await c.newPage(), errors = [], sent = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => { const G = WebGL2RenderingContext.prototype, d = G.drawElements; globalThis.__drawn = 0; G.drawElements = function (...a) { globalThis.__drawn++; return d.apply(this, a); }; });
  if (before) await p.addInitScript(before);
  await p.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== ORIGIN) return route.abort();
    if (u.pathname === "/flows/page/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: plain ? html.replace('class="fx-door" ', 'class="fx-door" data-plain ') : html });
    if (u.pathname.endsWith("/flows-door.js")) return route.fulfill({ contentType: "text/javascript", body: script });
    if (u.pathname.endsWith("/flows-door.css")) return route.fulfill({ contentType: "text/css", body: sheet });
    if (u.pathname.endsWith("/flows-g2.css")) return route.fulfill({ contentType: "text/css", body: curves });
    if (u.pathname === "/flows/login") { sent.push(new URLSearchParams(route.request().postData() || "").toString()); return route.fulfill({ contentType: "text/html", body: "<title>sent</title>" }); }
    const f = path.join(ROOT, u.pathname);
    if (!u.pathname.startsWith("/assets/") || !fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ contentType: MIME[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) });
  });
  await p.goto(ORIGIN + "/flows/page/", { waitUntil: "load" });
  await p.waitForFunction(() => document.documentElement.dataset.door || document.querySelector("canvas.fx-door")?.hidden);
  return { p, errors, sent, close: () => c.close() };
}

const mathRows = (p) => p.evaluate(([sets, dates]) => {
  const d = document.querySelector("canvas.fx-door").fxDoor, out = [];
  sets.forEach((s, i) => {
    Object.assign(d.S, s);
    for (const t of dates) { const sl = d.slice(t), w = Math.sqrt(sl.th); for (const z of [-2.5, -1.2, -0.4, 0, 0.3, 0.9, 1.8]) { const a = d.at(sl, z * w); out.push({ s: i, t, k: z * w, up: a.up, p: a.p }); } }
  });
  return out;
}, [SETS, DATES]);

const ridge = (p, z0, up) => p.evaluate(([z, u]) => {
  const d = document.querySelector("canvas.fx-door").fxDoor;
  d.rest();
  const i = Math.round(z * d.RIDGES), spot = (n) => { const sl = d.slice(d.timeAt(n / d.RIDGES)), k = d.quantile(d.slice(d.timeAt(i / d.RIDGES)), u); return d.project(k, d.at(sl, k).p, n / d.RIDGES); };
  const tip = d.crest(d.slice(d.FROM));
  return { here: spot(i), next: spot(i + 1), tip: d.project(tip.k, tip.p, 0) };
}, [z0, up]);
const pixels = async (p, clip) => {
  const png = (await p.screenshot({ clip })).toString("base64");
  return p.evaluate(async ([b, w, h]) => {
    const im = await createImageBitmap(await (await fetch("data:image/png;base64," + b)).blob()), c = new OffscreenCanvas(w, h), g = c.getContext("2d");
    g.drawImage(im, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, out = [];
    for (let i = 0; i < d.length; i += 4) out.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
    return out;
  }, [png, clip.width, clip.height]);
};
async function judgeLight(p) {
  const bad = [];
  await p.addStyleTag({ content: "main, header, footer, .fx-snow { visibility: hidden !important; }" });
  for (const [z, up] of [[0.3, 0.62], [0.3, 0.38], [0.42, 0.62], [0.42, 0.38], [0.55, 0.62], [0.55, 0.38]]) {
    const at = await ridge(p, z, up), x = Math.round(at.here[0]), y = Math.round(at.here[1]), gap = Math.max(3, Math.floor((at.next[1] - at.here[1]) / 2));
    const lum = await pixels(p, { x, y: y - gap, width: 1, height: 2 * gap + 1 });
    let best = 0;
    lum.forEach((v, i) => { if (v > lum[best]) best = i; });
    const off = y - gap + best - at.here[1];
    if (Math.abs(off) > 1.6) bad.push(`the line at ${z} of a year is drawn ${off.toFixed(1)} px from that date's density where ${up * 100}% lies above`);
    if (lum[best] < 1.2 * Math.min(...lum)) bad.push(`and stands out by only ${(lum[best] / Math.min(...lum)).toFixed(2)}`);
  }
  const { tip } = await ridge(p, 0.3, 0.5), box = 30, seen = await pixels(p, { x: Math.round(tip[0]) - box, y: Math.round(tip[1]) - box, width: 2 * box + 1, height: 2 * box + 1 });
  let top = 0;
  seen.forEach((v, i) => { if (v > seen[top]) top = i; });
  const dx = top % (2 * box + 1) - box, dy = Math.floor(top / (2 * box + 1)) - box;
  if (Math.hypot(dx, dy) > 5) bad.push(`the brightest point stands ${Math.hypot(dx, dy).toFixed(0)} px from the peak of today's density`);
  return bad;
}

{
  const { p, errors, close } = await open(SIGN_IN);
  eq(await p.evaluate(() => document.documentElement.dataset.door), "light", "THE SURFACE IS DRAWN");
  eq(judgeMath(await mathRows(p)), [], "THE DENSITY AND THE CHANCE ABOVE ARE THOSE OF THE STATED PRICES: against the curvature and slope of an independent Black price at six dates and four settings");
  const whole = await p.evaluate(([sets, dates]) => {
    const d = document.querySelector("canvas.fx-door").fxDoor, out = [];
    for (const s of sets) {
      Object.assign(d.S, s);
      const w = (t, k) => { const { th, fi } = d.slice(t), u = fi * k + d.S.rho; return 0.5 * th * (1 + d.S.rho * fi * k + Math.sqrt(u * u + 1 - d.S.rho ** 2)); };
      for (const t of dates) {
        const sl = d.slice(t), r = Math.sqrt(sl.th), n = 9000, a = -30 * r, b = 9 * r, h = (b - a) / n;
        let mass = 0, mean = 0, least = Infinity, falls = true, last = 2;
        for (let i = 0; i <= n; i++) { const k = a + i * h, v = d.at(sl, k), m = i === 0 || i === n ? 0.5 : 1; mass += m * v.p * h; mean += m * v.p * Math.exp(k) * h; least = Math.min(least, v.p); if (v.up > last + 1e-6) falls = false; last = v.up; }
        const q = [0.05, 0.5, 0.95].map((u) => Math.abs(d.at(sl, d.quantile(sl, u)).up - u));
        out.push({ mass, mean, least, falls, q: Math.max(...q) });
      }
      for (let i = 1; i < 60; i++) for (let j = -10; j <= 10; j++) { const k = j * 0.09; if (w(i / 59, k) < w((i - 0.5) / 59, k) - 1e-12) out.push({ late: [i, k] }); }
    }
    return out;
  }, [SETS, DATES]);
  ok(!whole.some((r) => r.late), "TOTAL VARIANCE NEVER FALLS WITH THE DATE at any strike, for the settings at the ends of the sliders");
  for (const r of whole) { assert.ok(Math.abs(r.mass - 1) < 2e-3 && Math.abs(r.mean - 1) < 4e-3 && r.least >= 0 && r.falls && r.q < 1e-6, JSON.stringify(r)); checks++; }
  await p.evaluate(() => { const c = document.querySelector("canvas.fx-door"), d = c.fxDoor; Object.assign(d.S, { vol: Number(c.dataset.vol), rho: Number(c.dataset.rho), day: Number(c.dataset.day), move: Number(c.dataset.move) }); });
  eq(await judgeLight(p), [], "THE SHADER DRAWS THE SAME SURFACE: lines stand on the crest of their date's density and the light on the peak of today's");
  const a = await p.evaluate(() => globalThis.__drawn);
  await p.waitForTimeout(350);
  eq(await p.evaluate(() => globalThis.__drawn), a, "REDUCED MOTION IS STILL: nothing is painted after the first frame");
  eq(errors, [], "no page error");
  await close();
}
{
  const { p, errors, close } = await open(SIGN_IN, { motion: true, w: 900, h: 600 });
  const drawn = () => p.evaluate(() => globalThis.__drawn), rise = async (ms) => { const a = await drawn(); await p.waitForTimeout(ms); return (await drawn()) - a; };
  const flows = async () => { const a = await drawn(); return p.waitForFunction((n) => globalThis.__drawn > n + 2, a, { timeout: 12000 }).then(() => true, () => false); };
  ok(await flows(), "with motion allowed the light flows");
  await p.fill("#u", "a");
  eq(await p.evaluate(() => document.querySelector("canvas.fx-door").fxDoor.V.waves.filter((v) => v >= 0).length), 1, "a key press sends one wave down the surface");
  ok(await p.evaluate(() => !document.querySelector("canvas.fx-door").outerHTML.includes("value")), "and the surface holds nothing of what was typed");
  const still = p.locator("#fxStill");
  await still.click();
  await p.waitForTimeout(300);
  eq([await still.getAttribute("aria-pressed"), await rise(400)], ["true", 0], "PAUSE STOPS IT: not one more frame");
  ok(/fx_still=1/.test(await p.evaluate(() => document.cookie)), "and is remembered");
  await still.click();
  ok(await flows(), "and play starts it again");
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { get: () => true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await p.waitForTimeout(300);
  eq(await rise(400), 0, "a hidden tab paints nothing");
  const box = await still.boundingBox();
  ok(box.width >= 24 && box.height >= 24, "the control is large enough to press");
  eq(errors, [], "no page error");
  await close();
}
{
  const { p, close } = await open(ABOUT, { w: 1280, h: 860 });
  const said = () => p.textContent("#fxDoorSaid");
  const first = await said();
  const want = (S) => { const up = reference(S, 1, 0).up, q = (u) => { let a = -6, b = 4; for (let i = 0; i < 70; i++) { const m = (a + b) / 2; if (reference(S, 1, m).up > u) a = m; else b = m; } return Math.expm1((a + b) / 2); }; const f = (v) => (v < 0 ? "\u2212" : "+") + Math.round(Math.abs(v) * 100) + "%"; return `In this model, a year from now: ${Math.round(up * 100)}% above today's forward, and 90% between ${f(q(0.95))} and ${f(q(0.05))}.`; };
  eq(first, want({ vol: 0.24, rho: -0.55, day: 45, move: 0.07 }), "THE SENTENCE ON ABOUT IS THE MODEL'S: its chance and its range from the independent price");
  await p.fill("#fxDoorvol", "60");
  await p.fill("#fxDoorrho", "-0.2");
  eq(await said(), want({ vol: 0.6, rho: -0.2, day: 45, move: 0.07 }), "and it follows the sliders");
  eq(await p.textContent("#fxDoorvolV"), "60%", "with the value beside the slider");
  eq(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, "no sideways scroll");
  await close();
}
for (const [w, h] of [[2560, 1440], [1440, 900], [1024, 768], [390, 844], [320, 568]]) {
  const { p, close } = await open(SIGN_IN, { w, h });
  const r = await p.evaluate(() => {
    const d = document.querySelector("canvas.fx-door").fxDoor, tip = d.crest(d.slice(d.FROM)), at = d.project(tip.k, tip.p, 0), c = document.querySelector(".flows-auth__card").getBoundingClientRect();
    return { at, card: [c.left, c.top, c.right, c.bottom], over: document.documentElement.scrollWidth - innerWidth, foot: document.querySelector(".fx-door-f").getBoundingClientRect().top };
  });
  const [x, y] = r.at;
  ok(x > 0 && x < w && y > 40 && y < h, `${w}x${h}: the point of light is in the picture`);
  if (h >= 700) ok(!(x > r.card[0] && x < r.card[2] && y > r.card[1] && y < r.card[3]), `${w}x${h}: and not behind the card`);
  ok(r.over <= 0 && r.card[0] >= 0 && r.card[2] <= w, `${w}x${h}: the card is whole`);
  await close();
}
{
  const { p, errors, close } = await open(SIGN_IN, { plain: true, w: 900, h: 600 });
  const lit = await pixels(p, { x: 0, y: 0, width: 640, height: 600 });
  eq([await p.evaluate(() => document.documentElement.dataset.door), lit.filter((v) => v > 60).length > 1500, errors.length], ["plain", true, 0], "without WebGL2 the same dates are drawn once, still");
  ok(await p.evaluate(() => document.getElementById("fxStill").hidden), "and the control is not offered");
  await close();
  const hc = await open(SIGN_IN, { w: 900, h: 600, media: { forcedColors: "active" } });
  ok(await hc.p.evaluate(() => document.querySelector("canvas.fx-door").hidden), "forced colours take the picture away and keep the form");
  await hc.close();
}

const REFUSED = PAGES.designShell(PAGES.loginPage({ error: "Those credentials were not recognised.", name: "a.reader" }), true);
const formAt = (p) => p.evaluate(() => {
  const box = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }, seen = (q) => { const e = document.querySelector(q); let o = 1; for (let n = e; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o > 0.99; };
  const card = document.querySelector(".flows-auth__card").getBoundingClientRect(), u = document.getElementById("u").getBoundingClientRect();
  return { card: box(".flows-auth__card"), send: box(".flows-submit"), field: box("#p"), name: box("#u"), u: seen("label[for=u]"), p: seen("#p") && seen("label[for=p]"), corner: u.top - card.top < 40 && card.right - u.right < 40, on: document.activeElement.id };
});
async function judgeSteps({ html = SIGN_IN, ...o } = {}) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  const { p, sent, errors, close } = await open(html, { w: 1280, h: 800, ...o });
  const settle = () => p.waitForTimeout(420);
  const rest = await formAt(p);
  need(rest.u && !rest.p, "at rest the card does not ask for the name alone");
  await p.focus("#u");
  await p.keyboard.press("Enter");
  need((await formAt(p)).on === "u" && sent.length === 0, "Enter with no name moved on");
  await p.keyboard.type("a.reader");
  await p.keyboard.press("Enter");
  await settle();
  const two = await formAt(p);
  need(two.on === "p" && two.p && !two.u, "Enter after the name does not ask for the password: " + JSON.stringify(two));
  need(two.corner && (await p.inputValue("#u")) === "a.reader", "the name does not stand in the card's corner");
  need(JSON.stringify(two.card) === JSON.stringify(rest.card) && JSON.stringify(two.send) === JSON.stringify(rest.send) && two.field[1] === rest.name[1], "the card moved between the two steps");
  need(sent.length === 0, "the form was sent with no password");
  await p.keyboard.type("secret");
  await p.click("#u");
  await settle();
  const back = await formAt(p);
  need(back.on === "u" && back.u && !back.p && JSON.stringify(back.card) === JSON.stringify(rest.card), "a click on the name does not bring it back");
  await p.keyboard.press("Tab");
  await settle();
  need((await formAt(p)).p && (await p.inputValue("#p")) === "secret", "the password typed is gone");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(200);
  need(sent.length === 1 && sent[0] === "username=a.reader&password=secret", "Enter on the password does not send both fields: " + sent.join(" "));
  need(errors.length === 0, "a page error: " + errors.join(" "));
  await close();
  return bad;
}
{
  eq(await judgeSteps(), [], "THE CARD ASKS FOR ONE THING AT A TIME: the name, then the password in the same place, with the name kept in the corner and nothing moving");
  const click = await open(SIGN_IN, { w: 390, h: 844 });
  await click.p.fill("#u", "a.reader");
  await click.p.click(".flows-submit");
  eq([(await formAt(click.p)).on, click.sent.length], ["p", 0], "the button after the name asks for the password");
  await click.p.keyboard.type("secret");
  await click.p.click(".flows-submit");
  await click.p.waitForTimeout(200);
  eq(click.sent, ["username=a.reader&password=secret"], "and then sends both");
  await click.close();
  const no = await open(REFUSED, { w: 1280, h: 800 });
  const at = await formAt(no.p);
  ok(at.p && at.corner && !at.u && at.on === "p", "a refused sign-in opens on the password with the name kept");
  eq(no.errors, [], "with no page error");
  await no.close();
  const bare = await browser.newContext({ viewport: { width: 1280, height: 800 }, javaScriptEnabled: false }), q = await bare.newPage();
  await q.route("**/*", (route) => { const u = new URL(route.request().url()), f = path.join(ROOT, u.pathname); return u.pathname === "/flows/page/" ? route.fulfill({ contentType: "text/html; charset=utf-8", body: SIGN_IN }) : fs.existsSync(f) && u.pathname.startsWith("/assets/") ? route.fulfill({ contentType: MIME[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); });
  await q.goto(ORIGIN + "/flows/page/", { waitUntil: "load" });
  await q.focus("#u");
  await q.keyboard.type("a.reader");
  await q.keyboard.press("Tab");
  await q.waitForTimeout(420);
  const shown = await q.locator("#p").evaluate((e) => [document.activeElement === e, getComputedStyle(e.parentElement).opacity]).catch(() => null);
  ok(shown === null || (shown[0] && shown[1] === "1"), "with scripts off the password shows when the reader tabs to it");
  await bare.close();
}

const SITE = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/assets/css/base.css"><link rel="stylesheet" href="/assets/css/site.css"></head><body><canvas class="fx-door" hidden></canvas><main class="page"><h1 class="hero-t">Flows</h1><p><a class="btn" href="/">Sign in</a> <a class="btn btn--big" href="/">Sign in</a></p></main></body></html>`;
const titleOf = (p, sel) => p.evaluate((q) => { const e = document.querySelector(q), c = getComputedStyle(e); return { "left edge": Math.round(e.getBoundingClientRect().left), size: c.fontSize, weight: c.fontWeight, "line height": c.lineHeight, tracking: Number.parseFloat(c.letterSpacing).toFixed(2) }; }, sel);
const buttonOf = (p, sel) => p.evaluate((q) => { const e = document.querySelector(q), c = getComputedStyle(e), h = e.getBoundingClientRect().height, dot = new OffscreenCanvas(1, 1).getContext("2d"), code = (v) => { dot.clearRect(0, 0, 1, 1); dot.fillStyle = v; dot.fillRect(0, 0, 1, 1); return [...dot.getImageData(0, 0, 1, 1).data].join(" "); }; return { height: Math.round(h), "round ends": Number.parseFloat(c.borderTopLeftRadius) >= h / 2 - 1 && /^(?:round|superellipse\(1\))?$/.test(c.getPropertyValue("corner-top-left-shape")), ground: code(c.backgroundColor), ink: code(c.color), size: c.fontSize, weight: c.fontWeight }; }, sel);
const siteSets = new Map();
async function judgeHand({ sheet = SHEET, curves = CURVES, sizes = [[390, 844], [1440, 900], [2560, 1440]] } = {}) {
  const bad = [], same = (what, got, want) => { for (const k of Object.keys(want)) if (got[k] !== want[k]) bad.push(`${what}: its ${k} is ${got[k]}, on the site ${want[k]}`); };
  for (const [w, h] of sizes) {
    if (!siteSets.has(w)) { const { p, close } = await open(SITE, { w, h }); await p.evaluate(() => document.fonts.ready); siteSets.set(w, { title: await titleOf(p, "h1"), btn: await buttonOf(p, ".btn"), big: await buttonOf(p, ".btn--big") }); await close(); }
    const site = siteSets.get(w), about = await open(ABOUT, { w, h, sheet, curves });
    same(`the title of About at ${w}`, await titleOf(about.p, ".fx-door-hero h1"), site.title);
    same(`Sign in on About at ${w}`, await buttonOf(about.p, ".fx-door-hero .fx-doc-actions a, .fx-door-hero .fx-doc-actions button"), site.big);
    const [air, over] = await about.p.evaluate(() => [document.querySelector(".fx-door-hero .fx-doc-actions :is(a, button)").getBoundingClientRect().top - document.querySelector(".fx-door-hero .fx-doc-lede").getBoundingClientRect().bottom, document.documentElement.scrollWidth - innerWidth]);
    if (air < 23) bad.push(`Sign in on About at ${w} has ${air.toFixed(0)} px of air under its sentence`);
    if (over > 0) bad.push(`About at ${w} is ${over} px too wide`);
    await about.close();
    for (const [what, html, sel] of [["the button of the sign-in card", SIGN_IN, ".flows-auth__card .flows-submit"], ["the first button of the not-found card", LOST, ".fx-doc-actions a:first-child"]]) {
      const card = await open(html, { w, h, sheet, curves });
      same(`${what} at ${w}`, await buttonOf(card.p, sel), site.btn);
      await card.close();
    }
  }
  return bad;
}
async function judgeTabs({ sheet = SHEET } = {}) {
  const { p, close } = await open(ABOUT, { w: 390, h: 844, sheet, media: { hasTouch: true, isMobile: true } }), under = [], seen = new Set();
  for (let i = 0; i < 80; i++) {
    await p.keyboard.press("Tab");
    const at = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; e.dataset.tabbed = e.dataset.tabbed || String(document.querySelectorAll("[data-tabbed]").length + 1); const b = e.getBoundingClientRect(); return [e.dataset.tabbed, (e.getAttribute("aria-label") || e.textContent || e.id).trim().slice(0, 40), e.closest(".topbar, .flows-skip") || b.height > innerHeight / 2 ? 0 : Math.round(b.bottom - document.querySelector(".pill").getBoundingClientRect().top)]; });
    if (!at || seen.has(at[0])) break;
    seen.add(at[0]);
    if (at[2] > 1) under.push(`${at[1]} (${at[2]} px)`);
  }
  await close();
  return [...(seen.size < 12 ? [`only ${seen.size} controls were reached`] : []), ...under];
}
eq(await judgeHand(), [], "THE DOOR IS WRITTEN IN THE SITE'S HAND: the title of About, its Sign in, the button of the sign-in card and of the not-found card are the site's own at three widths");
eq(await judgeTabs(), [], "ON A PHONE THE TAB KEY NEVER LANDS ON A CONTROL UNDER THE TAB BAR of About");

const once = (from, to) => { assert.equal(DOOR.split(from).length, 2, `a planted build's anchor occurs once: ${from.slice(0, 60)}`); return DOOR.replace(from, () => to); };
const PLANTED = [
  ["the skew bends the other way on screen", once("pow(1.0 + th, uP.w - 1.0), rho = uP.y,", "pow(1.0 + th, uP.w - 1.0), rho = -uP.y,"), judgeLight],
  ["the report is left out of the picture", once("float th = uP.x * uP.x * t + uE.y * uE.y * smoothstep(uE.x - uE.w, uE.x + uE.w, t);", "float th = uP.x * uP.x * t;"), judgeLight],
  ["the picture's heights use another scale", once("gl.uniform1f(u.uH, HIGH / top.p);", "gl.uniform1f(u.uH, 1.12 * HIGH / top.p);"), judgeLight],
  ["the light stands on today's price and not on the peak", once("const tip = project(top.k, top.p, 0), u = main.u;", "const tip = project(0, 0.8 * top.p, 0), u = main.u;"), judgeLight],
  ["d1 where d2 belongs", once("const r = Math.sqrt(w), d2 = -k / r - 0.5 * r;", "const r = Math.sqrt(w), d2 = -k / r + 0.5 * r;"), async (p) => judgeMath(await mathRows(p))],
  ["the smile's slope left out of the chance above", once("up: cnd(d2) - phi(d2) * w1 / (2 * r)", "up: cnd(d2)"), async (p) => judgeMath(await mathRows(p))],
  ["the density without the curvature of the smile", once("* (1 / w + 0.25) + 0.5 * w2;\n    return", "* (1 / w + 0.25);\n    return"), async (p) => judgeMath(await mathRows(p))],
  ["the report counted twice", once("S.move * S.move * step(", "2 * S.move * S.move * step("), async (p) => judgeMath(await mathRows(p))],
];
for (const [name, script, judge] of PLANTED) {
  const { p, close } = await open(SIGN_IN, { script });
  const bad = await judge(p);
  ok(bad.length > 0, `PLANTED WRONG BUILD caught: ${name}`);
  await close();
}
const css = (from, to) => { assert.ok(SHEET.includes(from), `a planted sheet's anchor is in the sheet: ${from.slice(0, 60)}`); return SHEET.replaceAll(from, () => to); };
const STEPS = [
  ["the password never shows", { sheet: css("> .fx-f.is-p { opacity: 1;", "> .fx-f.is-p { opacity: 0;") }],
  ["both fields are asked for at once", { sheet: css("> .fx-f { grid-area: 1 / 1; display: grid;", "> .fx-f { display: grid;") }],
  ["the name is left out of the corner", { sheet: css("#u { position: absolute;", "#u { opacity: 0; position: absolute; left: 0;") }],
  ["Enter after the name does nothing", { script: once('u.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) next(e); });', 'u.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });') }],
  ["the password is cleared on the way back", { script: once('u.addEventListener("focus", () => { met = false; });', 'u.addEventListener("focus", () => { met = false; p.value = ""; });') }],
];
const HANDS = [
  ["a title in another hand", ".fx-doc .fx-door-hero h1 { margin: 0 0 24px; font: var(--t-hero);", ".fx-doc .fx-door-hero h1 { margin: 0 0 24px; font: 500 clamp(44px, 6vw, 76px) / 1 var(--font-text);", judgeHand],
  ["a page that begins further in", "padding: 96px var(--page-r) 40px var(--page-l);", "padding: 96px var(--page-r) 40px calc(var(--page-l) + 60px);", judgeHand],
  ["a button of its own", ".fx-door-hero .fx-doc-actions .flows-submit { min-height: 52px;", ".fx-door-hero .fx-doc-actions .flows-submit { border-radius: 8px; min-height: 34px;", judgeHand],
  ["no room kept above the tab bar", "scroll-margin-bottom: calc(1.2 * (var(--tab-h) + var(--safe-b)));", "scroll-margin-bottom: 0;", judgeTabs],
];
{
  const squared = CURVES.replaceAll("corner-shape: round; border-radius: 999px;", "corner-shape: superellipse(1.25); border-radius: 999px;");
  ok(squared !== CURVES && (await judgeHand({ curves: squared, sizes: [[1440, 900]] })).length > 0, "PLANTED WRONG BUILD caught: a pill cut by another curve");
}
for (const [name, from, to, judge] of HANDS) ok((await judge({ sheet: css(from, to), sizes: [[1440, 900]] })).length > 0, `PLANTED WRONG BUILD caught: ${name}`);
for (const [name, build] of STEPS) ok((await judgeSteps(build)).length > 0, `PLANTED WRONG BUILD caught: ${name}`);
await browser.close();
console.log(`✓ flows-door: ${checks} assertions — the model surface on the sign-in page, About and the not-found page: its caption, its density against an independent Black price, its pixels against the formula, motion, pause and stills, five sizes, the sentence on About, the two steps of the sign-in card, the site's hand on its title and buttons, and ${PLANTED.length + STEPS.length + HANDS.length + 1} planted wrong builds`);
