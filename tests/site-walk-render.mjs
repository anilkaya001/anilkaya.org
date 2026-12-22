import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { launch, walking } from "./lib/browser.mjs";
import { COURSE_TOPICS } from "../shared/course-seo.js";
import { COURSE_STAGE_BY_ID } from "../shared/stage-manifest.js";
import WORKER from "../worker.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, ".."), ORIGIN = "https://anilkaya.org", TODAY = "2026-12-22";
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain", ".html": "text/html; charset=utf-8", ".webmanifest": "application/manifest+json", ".csv": "text/csv" };
const SIZES = Object.freeze({ m: [390, 844], t: [1024, 768], d: [1440, 900], w: [2560, 1440] });
const only = (process.env.WALK_ONLY || "").split(",").filter(Boolean), wanted = (name) => !only.length || only.includes(name);
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");
let checks = 0, planted = 0;
const missed = [], gz = (file) => gzipSync(readFileSync(path.join(ROOT, file)), { level: 9 }).length;
const eq = (got, want, words) => { checks++; assert.deepStrictEqual(got, want, words); };

const COURSE = Object.fromEntries(COURSE_TOPICS.map((t) => [t.id, t])), HOME = new Map(COURSE_TOPICS.map((t) => [t.path, "lab/course.html"]));
const LESSONS = {};
for (const lesson of Object.values(COURSE_STAGE_BY_ID)) (LESSONS[lesson.courseId] ||= [])[lesson.index] = lesson;
const TOTAL = Object.values(LESSONS).reduce((n, list) => n + list.length, 0);
const SITE = Object.freeze(["/", "/lab/", COURSE.ols.path, "/lab/placement/", "/lab/review/", "/lab/challenge/", "/lab/projects/factor-pricing-lab/", "/lab/projects/fx-volatility-risk/", "/lab/projects/macro-forecasting-desk/", "/articles/", "/articles/_template/", "/nothing-here"]);
const DOOR = Object.freeze(["/flows/", "/flows/about/", "/flows/nothing-here/"]);

const vars = Object.fromEntries([...read("wrangler.toml").split("[vars]")[1].split(/\n\[/)[0].matchAll(/^([A-Z0-9_]+)\s*=\s*"([^"]*)"/gm)].map((m) => [m[1], m[2]]));
const flows = new Map();
async function flowsPage(address) {
  if (!flows.has(address)) {
    const r = await WORKER.fetch(new Request(ORIGIN + address), { ...vars, ASSETS: { fetch: async () => new Response("", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
    flows.set(address, { status: r.status, body: await r.text() });
  }
  return flows.get(address);
}
const fileOf = (address) => {
  let key = HOME.get(address) || decodeURIComponent(address).slice(1);
  if (existsSync(path.join(ROOT, key)) && statSync(path.join(ROOT, key)).isDirectory()) key = path.join(key, "index.html");
  return key && existsSync(path.join(ROOT, key)) ? key : null;
};

function built(file, patch) {
  let text = read(file);
  for (const [from, to] of (patch && patch[file]) || []) {
    if (from === null) { text += "\n" + to; continue; }
    assert.equal(text.split(from).length, 2, `a planted build's anchor must stand once in ${file}: ${from.slice(0, 80)}`);
    text = text.replace(from, () => to);
  }
  return text;
}

const browser = await launch(walking());

async function reader({ size = "d", motion = false, script = true, seed = {}, api = null, patch = null } = {}) {
  const [width, height] = SIZES[size], touch = size === "m";
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch, reducedMotion: motion ? "no-preference" : "reduce", javaScriptEnabled: script, timezoneId: "Europe/Istanbul" });
  const page = await ctx.newPage(), errors = [], asked = [];
  page.on("pageerror", (e) => errors.push(`${new URL(page.url()).pathname}: ${e.message}`));
  if (script) {
    await page.clock.setFixedTime(new Date(TODAY + "T09:00:00Z"));
    await page.addInitScript((keys) => {
      if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v); }
      const was = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /^webgl/.test(kind) ? null : was.call(this, kind, ...a); };
    }, seed);
  }
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== ORIGIN) return r.fulfill({ status: 404, body: "" });
    if (u.pathname.startsWith("/api/")) return api ? api(r, u) : r.fulfill({ status: 200, contentType: "application/json", body: u.pathname === "/api/markets" ? '{"quotes":[]}' : '{"user":null}' });
    asked.push(u.pathname);
    if (u.pathname.startsWith("/flows/")) { const { status, body } = await flowsPage(u.pathname); return r.fulfill({ status, contentType: MIME[".html"], body }); }
    const file = fileOf(u.pathname);
    if (!file) return r.fulfill(path.extname(u.pathname) ? { status: 404, body: "" } : { status: 404, contentType: MIME[".html"], body: built("404.html", patch) });
    return patch && patch[file] ? r.fulfill({ status: 200, contentType: MIME[path.extname(file)], body: built(file, patch) }) : r.fulfill({ status: 200, contentType: MIME[path.extname(file)] || "application/octet-stream", path: path.join(ROOT, file) });
  });
  const go = async (address) => { await page.goto(ORIGIN + address, { waitUntil: "load" }); if (script) await page.evaluate(() => Promise.all([400, 500].map((w) => document.fonts.load(w + ' 13px "Google Sans"'))).then(() => document.fonts.ready).then(() => 0)); };
  return { page, ctx, errors, asked, go };
}

const BAR = () => {
  const html = document.documentElement, scheme = (document.querySelector('meta[name="color-scheme"]') || {}).content;
  if (document.body.dataset.story === "on") { const out = [...document.querySelectorAll("a, button")].map((e) => [e.getAttribute("aria-label") || "", e.getBoundingClientRect()]).filter(([name, b]) => /^(Leave|Close)/.test(name) && b.width >= 24 && b.height >= 24 && b.top >= 0 && b.right <= innerWidth); return { story: out.length, wide: html.scrollWidth - html.offsetWidth, dark: getComputedStyle(html).backgroundColor, scheme }; }
  const own = html.offsetWidth, r = (e, right) => { const b = e.getBoundingClientRect(); return [right ? own - b.right : b.x, b.y, b.width, b.height].map((v) => Math.round(v * 100) / 100); };
  if (["", "__brand", "__social"].some((e) => !document.querySelector(".topbar" + e)) || !document.querySelector(".pill a")) return null;
  const top = document.querySelector(".topbar"), word = getComputedStyle(top, "::after"), brand = document.querySelector(".topbar__brand"), mark = getComputedStyle(brand, "::before"), pill = document.querySelector(".pill");
  return {
    own, boxes: { bar: [top.getBoundingClientRect().x, 0, own - top.getBoundingClientRect().width, top.getBoundingClientRect().height], brand: r(brand), glyph: r(document.querySelector(".topbar__social"), true), rooms: r(pill), ...Object.fromEntries([...pill.querySelectorAll("a")].map((a) => [a.textContent.trim(), r(a)])) },
    looks: { mark: [mark.width, mark.height, mark.backgroundImage, mark.maskImage.length].join(" "), word: [word.content, word.font, word.color, word.marginLeft, word.letterSpacing].join(" "), room: getComputedStyle(pill.querySelector("a:not(.is-active)")).font + " " + getComputedStyle(pill.querySelector("a:not(.is-active)")).color, ground: getComputedStyle(pill).backgroundColor },
    wide: html.scrollWidth - html.offsetWidth,
    dark: getComputedStyle(document.body).backgroundColor === "rgba(0, 0, 0, 0)" ? getComputedStyle(html).backgroundColor : getComputedStyle(document.body).backgroundColor,
    scheme,
  };
};

const PARTS = {
  async bar({ patch = null, sizes = Object.keys(SIZES), pages = [...SITE, ...DOOR] } = {}) {
    const out = [];
    for (const size of sizes) {
      const { page, ctx, errors, go } = await reader({ size, patch });
      let first = null;
      for (const address of pages) {
        checks++;
        await go(address);
        const got = await page.evaluate(BAR);
        if (!got) { out.push(`${address} at ${size} has no bar of the site`); continue; }
        if (got.wide > 1) out.push(`${address} at ${size} is ${got.wide} px wider than its window`);
        const [r, g, b] = (got.dark.match(/[\d.]+/g) || [255, 255, 255]).map(Number);
        if (r + g + b > 60 || got.scheme !== "dark") out.push(`${address} at ${size} stands on ${got.dark} and says its colours are ${got.scheme}`);
        if (got.story !== undefined) { if (got.story !== 1) out.push(`${address} at ${size}: a page without the bar has ${got.story} ways out`); continue; }
        first ||= { address, ...got };
        if (!DOOR.includes(address) && got.own !== first.own) out.push(`${address} at ${size}: the page is ${got.own} px wide, ${first.address} is ${first.own}, so the glyph and all that is centred jump`);
        for (const [name, box] of Object.entries(got.boxes)) { const want = first.boxes[name]; if (!want) { out.push(`${address} at ${size}: a room called ${name}`); continue; } const far = Math.max(...box.map((v, i) => Math.abs(v - want[i]))); if (far > 1) out.push(`${address} at ${size}: ${name} stands ${far.toFixed(2)} px from where ${first.address} has it (${box} and ${want})`); }
        for (const [name, look] of Object.entries(got.looks)) if (look !== first.looks[name]) out.push(`${address} at ${size}: the ${name} is ${look.slice(0, 200)}, on ${first.address} ${first.looks[name].slice(0, 200)}`);
      }
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async films({ patch = null, sizes = ["d", "m"], doors = DOORS, places = PLACES } = {}) {
    const out = [];
    for (const size of sizes) {
      const { page, ctx, errors, go } = await reader({ size, patch });
      for (const [address, door, film, picture = 0, shut = "Escape"] of doors) {
        checks++;
        await go(address);
        const at = `${address} ${door} at ${size}`, button = page.locator(door).first();
        await button.scrollIntoViewIfNeeded();
        await button.evaluate((e) => { e.dataset.walked = "1"; addEventListener("click", () => { window.named = e.dataset.play; }, { capture: true, once: true }); });
        await button.focus();
        await page.keyboard.press("Enter");
        const stands = await playing(page);
        if (!stands) { out.push(`${at}: no film begins`); continue; }
        const want = film || (await page.evaluate(() => window.named)), spot = typeof picture === "string" ? stands.ids.indexOf(picture) : picture;
        if (stands.film !== want || stands.i !== spot) out.push(`${at}: ${stands.film} at picture ${stands.i + 1}, not ${want} at ${spot + 1}`);
        if (!stands.modal || !stands.inside) out.push(`${at}: the film does not hold the focus`);
        const y = await page.evaluate(() => scrollY);
        if (shut === "Escape") await page.keyboard.press("Escape"); else await page.click(shut);
        const after = await page.evaluate(() => ({ gone: !document.querySelector("dialog.fm"), back: !!(document.activeElement && document.activeElement.dataset.walked), hash: location.hash, y: scrollY }));
        if (!after.gone) out.push(`${at}: ${shut} does not close it`);
        if (!after.back) out.push(`${at}: the focus does not come back to where it was opened`);
        if (after.hash || Math.abs(after.y - y) > 1) out.push(`${at}: the page is not as it was left (${after.hash || "at " + y + ", now " + after.y})`);
      }
      for (const [address, film, picture] of places) {
        checks++;
        await go("/articles/_template/");
        await go(address);
        const stands = await playing(page);
        if (!stands) { out.push(`${address} at ${size}: no film begins by its address`); continue; }
        if (stands.film !== film || stands.i !== picture) out.push(`${address} at ${size}: ${stands.film} at picture ${stands.i + 1}, not ${film} at ${picture + 1}`);
        await page.keyboard.press("Escape");
        const after = await page.evaluate(() => ({ gone: !document.querySelector("dialog.fm"), hash: location.hash }));
        if (!after.gone || after.hash) out.push(`${address} at ${size}: closed, the address still says ${after.hash || "film"}`);
      }
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async learner({ patch = null, kinds = ["first", "device", "account"], resets = true, courses = Object.keys(LEARNT) } = {}) {
    const out = [];
    for (const kind of kinds) {
      const box = (value) => JSON.stringify({ version: 2, owner: "anonymous", value }), stats = { points: POINTS, streak: 6, last: TODAY };
      const seed = kind === "first" ? { "iewt:progress": JSON.stringify(LEARNT), "iewt:gamify": JSON.stringify(stats) } : kind === "device" ? { "iewt:progress:v2:anonymous": box(LEARNT), "iewt:gamify:v2:anonymous": box(stats) } : { "iewt:activeOwner": "user:g_reader" };
      const server = kind === "account" ? account(LEARNT, stats) : null;
      const { page, ctx, errors, go } = await reader({ patch, seed, api: server && server.api });
      const lab = async () => { await go("/lab/"); await page.waitForFunction(() => document.querySelector("#academyDashboard").getAttribute("aria-busy") === "false" && !(window.Auth && window.Auth.status && window.Auth.status() === "loading"), null, { timeout: 15000 }).catch(() => out.push(`${kind}: the sky never stands`)); await page.waitForTimeout(150); return page.evaluate(() => Object.fromEntries(["figLessons", "figPoints", "figDays"].map((id) => [id, document.getElementById(id).textContent.trim()]))); };
      const spine = async (id) => { await go(COURSE[id].path); await page.waitForFunction(() => document.querySelectorAll(".spine__seg").length > 0, null, { timeout: 15000 }); await page.waitForTimeout(150); return page.evaluate(() => [document.querySelectorAll(".spine__seg.is-done").length, document.querySelectorAll(".spine__seg").length]); };
      const review = async () => { await go("/lab/review/"); await page.waitForFunction(() => document.querySelector("#reviewApp").getAttribute("aria-busy") === "false", null, { timeout: 15000 }); return page.evaluate(() => (document.querySelector("#reviewPosition") ? "asks" : (document.querySelector("#reviewEmptyTitle") || {}).textContent || "")); };
      checks += 3;
      const sky = await lab();
      if (sky.figLessons !== `${COUNT} of ${TOTAL}` || sky.figPoints !== POINTS.toLocaleString("en-US") || sky.figDays !== "6") out.push(`${kind}: the sky holds ${JSON.stringify(sky)}, not ${COUNT} of ${TOTAL}, ${POINTS} points, 6 days`);
      for (const [id, { done }] of Object.entries(LEARNT).filter(([id]) => courses.includes(id))) { checks++; const [lit, all] = await spine(id); if (lit !== done.length || all !== LESSONS[id].length) out.push(`${kind}: the bench of ${id} lights ${lit} of ${all}, not ${done.length} of ${LESSONS[id].length}`); }
      const asks = await review();
      if (asks !== "asks") out.push(`${kind}: the review of a learner with ${COUNT} lessons says ${asks || "nothing"}`);
      if (resets) {
        checks += 4;
        await lab();
        await page.click("#resetProgressBtn");
        await page.click("#resetConfirm");
        await page.waitForFunction(() => /^0 of/.test(document.querySelector("#figLessons").textContent.trim()), null, { timeout: 8000 }).catch(() => out.push(`${kind}: the sky does not go dark after a reset`));
        const left = await page.evaluate(() => Object.entries(localStorage).filter(([k, v]) => /^iewt:(progress|gamify|mastery|skill-mastery|placement|skill-outbox|mastery-outbox|projects)/.test(k) && /"done":\[[^\]]|"points":[1-9]|"streak":[1-9]|"level":|"attemptId"/.test(v)).map(([k]) => k));
        if (left.length) out.push(`${kind}: after a reset the device still holds ${left}`);
        if (server && server.calls.filter((c) => c === "DELETE /api/progress").length !== 1) out.push(`${kind}: the account was asked to forget ${server.calls.filter((c) => c.startsWith("DELETE")).join() || "nothing"}`);
        const [lit] = await spine("ols"), then = await review(), dark = await lab();
        if (lit) out.push(`${kind}: after a reset the bench still lights ${lit}`);
        if (then === "asks") out.push(`${kind}: after a reset the review still asks`);
        if (!/^0 of/.test(dark.figLessons) || dark.figPoints !== "0" || dark.figDays !== "0") out.push(`${kind}: after a reset the sky says ${JSON.stringify(dark)}`);
      }
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async still({ patch = null, sizes = ["d", "m"] } = {}) {
    const out = [];
    for (const size of sizes) {
      const { page, ctx, go } = await reader({ size, patch, script: false });
      for (const [address, words] of Object.entries(PLAIN)) {
        checks++;
        await go(address);
        const got = (await page.locator("main").innerText()).replace(/\s+/g, " ");
        for (const w of words) if (!got.includes(w)) out.push(`${address} at ${size} without a script does not say "${w}"`);
        const shown = await page.locator(".topbar .pill a").evaluateAll((all) => all.filter((a) => a.getBoundingClientRect().width > 0).length).catch(() => 4);
        if (shown !== 4) out.push(`${address} at ${size} without a script shows ${shown} rooms`);
      }
      await ctx.close();
    }
    return out;
  },

  async back({ patch = null, sizes = ["d", "m"], ways = WAYS } = {}) {
    const out = [];
    for (const size of sizes) for (const [from, down, press, to] of ways) {
      checks += 2;
      const { page, ctx, errors, go } = await reader({ size, patch });
      await go(from);
      await page.waitForTimeout(400);
      if (down) await page.evaluate((sel) => document.querySelector(sel).scrollIntoView({ block: "center", behavior: "instant" }), down);
      const link = page.locator(press).first();
      await link.scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      const y = await page.evaluate(() => Math.round(scrollY));
      if (down && y < 200) out.push(`${from} at ${size}: nothing to come back to, it was left at ${y}`);
      await Promise.all([page.waitForURL((u) => u.pathname === to, { timeout: 15000 }), link.click()]);
      await page.waitForLoadState("load");
      await page.goBack({ waitUntil: "load" });
      await page.waitForFunction((want) => Math.abs(scrollY - want) < 3, y, { timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(200);
      const now = await page.evaluate(() => ({ y: Math.round(scrollY), at: location.pathname }));
      if (now.at !== from || Math.abs(now.y - y) >= 3) out.push(`${from} at ${size}: left at ${y}, back from ${to} it stands at ${now.y} on ${now.at}`);
      await page.goForward({ waitUntil: "load" });
      if (new URL(page.url()).pathname !== to) out.push(`${from} at ${size}: forward again does not lead to ${to}`);
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async glide({ patch = null, sizes = ["d", "m"], round = ROUND } = {}) {
    const out = [];
    for (const size of sizes) {
      const { page, ctx, errors, go } = await reader({ size, patch, motion: true });
      await page.addInitScript(TOLD);
      let first = true;
      for (const [from, press, to, ways = {}] of round) {
        checks++;
        const at = `${from} to ${to} at ${size}`;
        let log = null;
        for (let turn = 0; turn < 2 && !(log && log.swap && log.swap.moves && log.reveal && log.reveal.moves && log.ended); turn++) {
          if (first || turn || new URL(page.url()).pathname !== from) { await go(from); await page.waitForTimeout(500); }
          first = false;
          await page.evaluate(() => sessionStorage.removeItem("told"));
          await page.locator(press).first().click({ noWaitAfter: true });
          await page.waitForURL((u) => u.pathname === to, { timeout: 15000, waitUntil: "commit" }).catch(() => {});
          await page.waitForFunction(() => { const t = JSON.parse(sessionStorage.getItem("told") || "{}"); return t.reveal && (!t.reveal.moves || t.ended); }, null, { timeout: 5000, polling: 60 }).catch(() => {});
          log = await page.evaluate(() => JSON.parse(sessionStorage.getItem("told") || "{}"));
        }
        const { swap, reveal } = log;
        if (!swap || !reveal || !swap.moves || !reveal.moves || log.ended !== "yes") { out.push(`${at}: the page change is not carried (${JSON.stringify(log).slice(0, 160)})`); continue; }
        for (const name of size === "m" ? ["lx-bar", "lx-tabs"] : ["lx-bar"]) { const a = swap.names[name], b = reveal.names[name]; if (!a || !b || a.length !== 1 || b.length !== 1 || a[0].some((v, i) => Math.abs(v - b[0][i]) > (i === 2 && [from, to].some((p) => p.startsWith("/flows")) ? 17 : 1))) out.push(`${at}: ${name} is ${JSON.stringify(a)}, then ${JSON.stringify(b)}`); }
        if (log.fit !== "none 0% 0%, none 0% 0%") out.push(`${at}: the bar's picture is stretched on its way (${log.fit})`);
        const [here, there] = [swap.names["site-here"], reveal.names["site-here"]];
        if (!here || !there || here.length !== 1 || there.length !== 1 || (!ways.same && here[0].join() === there[0].join())) out.push(`${at}: the light under the room is ${JSON.stringify(here)}, then ${JSON.stringify(there)}`);
        const bright = [swap.dark, reveal.dark].map((c) => (c.match(/[\d.]+/g) || [255]).slice(0, 3).reduce((n, v) => n + Number(v), 0));
        if (Math.max(...bright) > 60) out.push(`${at}: a light ground between two pages (${swap.dark}, ${reveal.dark})`);
      }
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async weigh({ patch = null, pages = SITE } = {}) {
    const out = [], sum = (list, ext) => list.filter((p) => p.endsWith(ext)).reduce((n, p) => n + gz(p.slice(1)), 0), kb = (n) => (n / 1024).toFixed(1).padStart(6);
    if (!patch) for (const file of readdirSync(path.join(ROOT, "assets/js/films")).filter((f) => f.endsWith(".js"))) { checks++; const n = gz("assets/js/films/" + file); if (n > 12 * 1024) out.push(`the film ${file} weighs ${kb(n)} KB`); }
    const { page, ctx, asked, go } = await reader({ patch });
    for (const address of pages) {
      checks++;
      await go("/articles/_template/");
      asked.length = 0;
      await go(address);
      const file = fileOf(address) || "404.html", named = [...built(file, patch).matchAll(/<(?:script\b[^>]*\ssrc|link\s+rel="stylesheet"\s+href)="(\/assets\/[^"?]+)/g)].map((m) => m[1]), html = gz(file), js = sum(named, ".js"), css = sum(named, ".css");
      if (named.some((p) => !asked.includes(p))) out.push(`${address} names what it does not fetch: ${named.filter((p) => !asked.includes(p))}`);
      await page.waitForTimeout(2500);
      const idle = sum([...new Set(asked)], ".js");
      for (let k = 1; k <= 8; k++) { await page.evaluate((q) => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * q), k / 8); await page.waitForTimeout(150); }
      await page.waitForTimeout(900);
      const all = [...new Set(asked)];
      if (!patch) TABLE.push(`  ${address.padEnd(36)} ${kb(html)} ${kb(css)} ${kb(js)} ${kb(idle)} ${kb(sum(all, ".js"))} ${kb(sum(all, ".json"))}`);
      if (address === "/" && (js > 45 * 1024 || css > 15 * 1024)) out.push(`the front page stands on ${kb(js)} KB of script and ${kb(css)} KB of style`);
      if (address === "/" && idle > 60 * 1024) out.push(`the front page fetches ${kb(idle)} KB of script before a hand moves`);
    }
    await ctx.close();
    return out;
  },
};

const TABLE = [];
const TOLD = () => {
  const names = () => { const out = {}; for (const e of document.querySelectorAll("*")) { const n = getComputedStyle(e).viewTransitionName; if (n && n !== "none") { const b = e.getBoundingClientRect(); (out[n] ||= []).push([b.left, b.top, b.width, b.height].map((v) => Math.round(v * 10) / 10)); } } return out; };
  const keep = (k, v) => { const all = JSON.parse(sessionStorage.getItem("told") || "{}"); all[k] = v; sessionStorage.setItem("told", JSON.stringify(all)); };
  const dark = () => getComputedStyle(document.documentElement).backgroundColor.replace("rgba(0, 0, 0, 0)", document.body ? getComputedStyle(document.body).backgroundColor : "rgb(0, 0, 0)");
  addEventListener("pageswap", (e) => keep("swap", { moves: Boolean(e.viewTransition), names: names(), dark: dark() }));
  addEventListener("pagereveal", (e) => { keep("reveal", { moves: Boolean(e.viewTransition), names: names(), dark: dark() }); if (e.viewTransition) e.viewTransition.ready.then(() => { keep("fit", ["old", "new"].map((k) => { const s = getComputedStyle(document.documentElement, `::view-transition-${k}(lx-bar)`); return `${s.objectFit} ${s.objectPosition}`; }).join(", ")); return e.viewTransition.finished; }).then(() => keep("ended", "yes"), (x) => keep("ended", String(x))); });
};
const LEARNT = Object.freeze(Object.fromEntries(Object.entries({ foundations: 32, ols: 20, mle: 23, logit: 9, did: 14, iv2sls: 6, forecast: 3 }).map(([id, n]) => [id, { done: Array.from({ length: n }, (_, i) => i) }])));
const COUNT = Object.values(LEARNT).reduce((n, { done }) => n + done.length, 0), POINTS = Object.entries(LEARNT).reduce((n, [id, { done }]) => n + done.reduce((m, i) => m + LESSONS[id][i].points, 0), 0);
const DOORS = [
  ["/", "#playSite", "site"], ["/", "#roomLabPlay", null], ["/", '.btn[data-at="prices"]', "site", "prices", ".fm-b.is-close"], ["/", "#roomPlay", null],
  ["/lab/", "#skyPlay", null], ["/lab/", '.lb-play[data-play="panel"]', "panel", 0, ".fm-b.is-close"],
  [COURSE.ols.path, "#cPlay", "ols"], ["/articles/", '.ideas__t[data-play="did"]', "did"],
];
const PLACES = [[COURSE.ols.path + "#play", "ols", 0], [COURSE.panel.path + "#play=3", "panel", 2], ["/lab/#play=mle.2", "mle", 1], ["/#play", "site", 0], ["/articles/#play=coint", "coint", 0]];
const WAYS = [["/lab/", '.lb-idea[data-course="gmm"]', '.model-card[href*="generalized-method"]', COURSE.gmm.path], ["/", "#roomLab", '#roomLab a[href="/lab/"]', "/lab/"], [COURSE.ols.path, "", '.pill a[href="/articles/"]', "/articles/"], ["/lab/projects/fx-volatility-risk/", "", '.pill a[href="/"]', "/"]];
const ROUND = [
  ["/", '.pill a[href="/lab/"]', "/lab/"], ["/lab/", '.pill a[href="/flows/"]', "/flows/"], ["/flows/", '.pill a[href="/articles/"]', "/articles/"], ["/articles/", '.pill a[href="/"]', "/"],
  ["/lab/", '.model-card[href*="ordinary-least"]', COURSE.ols.path, { same: true }], [COURSE.ols.path, '.pill a[href="/lab/"]', "/lab/", { same: true }], ["/lab/review/", '.pill a[href="/"]', "/"], ["/lab/placement/", '.pill a[href="/articles/"]', "/articles/"],
];
const PLAIN = {
  "/": ["In Econometrics We Trust", "Open the Lab", "Enter Flows"],
  "/lab/": ["Find your level", "Ordinary least squares", `${LESSONS.ols.length} lessons`],
  "/lab/placement/": ["JavaScript is required to answer and grade the diagnostic.", "The courses below are open without it."],
  "/lab/review/": ["JavaScript is required to grade answers and schedule the next review."],
  "/lab/challenge/": ["JavaScript is required to build and grade the challenge."],
  "/articles/": ["No article is published yet."],
};

const APPEND = null;
const WRONG = {
  bar: [
    ["a page that keeps no room for its scroll bar", { "assets/css/site-read.css": [[APPEND, "html { scrollbar-gutter: auto; }"]] }, { sizes: ["d"], pages: ["/lab/", "/articles/"] }],
    ["a room that grows with its heavier name", { "assets/css/site.css": [[" min-width: 70.4px;", ""], [APPEND, "@media (min-width: 768px) { .pill a.is-active { letter-spacing: 0.4px; } }"]] }, { sizes: ["d"], pages: ["/", "/articles/"] }],
    ["a page wider than its window", { "assets/css/site-read.css": [[APPEND, ".ideas { width: 104vw; }"]] }, { sizes: ["m"], pages: ["/", "/articles/"] }],
    ["a light page among dark ones", { "assets/css/site-lab.css": [[APPEND, "html, body { background: #e8e8ec; }"]] }, { sizes: ["m"], pages: ["/", "/lab/"] }],
    ["a mark two pixels larger at the door of Flows", { "assets/css/pages/doc.css": [[APPEND, '.flows-body[data-lux="1"] .topbar__brand::before { inset: -1px; }\n.flows-body[data-lux="1"] .topbar__brand { width: 34px; height: 34px; }']] }, { sizes: ["d"], pages: ["/", "/flows/about/"] }],
  ],
  films: [
    ["a film that forgets where it was opened", { "assets/js/light.js": [["if (S.back && S.back.isConnected && S.back.focus) S.back.focus();", "if (S.back && S.back.blur) S.back.blur();"]] }, { sizes: ["d"], doors: DOORS.slice(-1), places: [] }],
    ["an address that goes on saying film", { "assets/js/light.js": [['if (/^#play/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);', ""]] }, { sizes: ["d"], doors: [], places: PLACES.slice(-1) }],
    ["an address whose picture nobody reads", { "assets/js/light.js": [["play(m[1] || own(), { at: m[2] });", "play(m[1] || own(), {});"]] }, { sizes: ["d"], doors: [], places: PLACES.slice(2, 3) }],
  ],
  learner: [
    ["a device that forgets what the old storage held", { "assets/js/lab-suite.bundle.js": [['const legacy = owner === ANONYMOUS && (kind === "progress" || kind === "gamify") ? parseRaw(KEYS[kind]) : null;', "const legacy = null;"]] }, { kinds: ["first"], resets: false, courses: ["ols"] }],
    ["a reset that leaves one lesson lit", { "assets/js/lab-suite.bundle.js": [['const cleanProgress = writeScoped("progress", {}, owner);', 'const cleanProgress = writeScoped("progress", { ols: { done: [0] } }, owner);']] }, { kinds: ["device"], courses: ["ols"] }],
  ],
  still: [["a page that is silent without a script", { "lab/placement/index.html": [["JavaScript is required to answer and grade the diagnostic.", ""]] }, { sizes: ["d"] }]],
  back: [["a page that goes to its top by itself", { "assets/js/site.js": [[APPEND, 'addEventListener("pageshow", (e) => { if (e.persisted || performance.getEntriesByType("navigation")[0].type === "back_forward") setInterval(() => scrollTo({ top: 0, behavior: "instant" }), 60); });']] }, { sizes: ["d"], ways: WAYS.slice(0, 1) }]],
  glide: [
    ["a door of Flows whose bar has no name", { "assets/css/pages/login.css": [[APPEND, '.flows-body[data-lux="1"] .topbar { view-transition-name: none !important; }']] }, { sizes: ["d"], round: ROUND.slice(1, 2) }],
    ["a bar that is stretched between two widths", { "assets/css/site.css": [["  ::view-transition-old(lx-bar), ::view-transition-new(lx-bar) { height: 100%; object-fit: none; object-position: left top; overflow: clip; }\n", ""]] }, { sizes: ["d"], round: ROUND.slice(2, 3) }],
    ["a page that gives no leave to move", { "articles/index.html": [["<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>", ""]] }, { sizes: ["d"], round: ROUND.slice(3, 4) }],
  ],
  weigh: [["a front page that brings the engine and the Lab at once", { "index.html": [["</head>", '<script src="/assets/js/light.js" defer></script><script src="/assets/js/lab-suite.bundle.js" defer></script></head>']] }, { pages: ["/"] }]],
};

async function playing(page) {
  const on = await page.waitForFunction(() => { const d = document.querySelector("dialog.fm"); return d && d.dataset.state === "on"; }, null, { timeout: 20000 }).catch(() => null);
  return on ? page.evaluate(() => { const d = document.querySelector("dialog.fm"), s = window.Light.state(); return { film: s.film, i: s.i, ids: s.ids, modal: d.matches(":modal"), inside: d.contains(document.activeElement) }; }) : null;
}

function account(world, stats) {
  const user = { id: "g_reader", name: "A Reader", email: "" }, calls = [];
  let generation = 4, held = world, tally = stats;
  const stable = () => Object.fromEntries(Object.entries(held).map(([id, { done }]) => [id, { done: done.map((i) => LESSONS[id][i].id) }]));
  const boot = () => ({ user, progress: held, stats: tally, mastery: {}, stableProgress: stable(), skillMastery: {}, preferences: { activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 }, projects: {}, placement: null, generation });
  const api = (r, u) => {
    const method = r.request().method(), reply = (body, status = 200) => r.fulfill({ status, contentType: "application/json", headers: { "X-IEWT-Generation": String(generation) }, body: JSON.stringify(body) });
    if (u.pathname === "/api/markets") return reply({ quotes: [] });
    calls.push(`${method} ${u.pathname}`);
    if (method === "DELETE" && u.pathname === "/api/progress") { generation++; held = {}; tally = { points: 0, streak: 0, last: null }; return reply({ ok: true, progress: {}, stats: tally, mastery: {}, placement: null, generation }); }
    if (method === "GET") return reply(u.pathname === "/api/me" ? { user } : boot());
    return reply({ ok: true, ...boot() });
  };
  return { api, calls };
}

const WORDS = {
  bar: "FROM ANY PAGE TO ANY PAGE THE BAR STANDS WHERE IT STOOD, NOTHING IS WIDER THAN ITS WINDOW AND NO PAGE IS LIGHT",
  films: "A FILM OPENS FROM EVERY DOOR AND BY ITS ADDRESS, AND GIVES THE FOCUS AND THE PAGE BACK",
  learner: `${COUNT} LESSONS OF THE OLD STORAGE STAND IN THE SKY, ON THE BENCH AND IN THE REVIEW, SIGNED IN OR NOT, AND A RESET CLEARS THEM ALL`,
  still: "WITHOUT A SCRIPT EVERY PAGE SAYS WHAT IT SAID",
  back: "BACK AND FORWARD LAND WHERE THE READER LEFT",
  glide: "WITH MOTION ON EVERY CHANGE OF PAGE IS CARRIED, THE BAR HOLDS AND THE LIGHT UNDER THE ROOM TRAVELS",
  weigh: "THE FRONT PAGE STANDS ON UNDER 45 KB OF SCRIPT AND 15 KB OF STYLE, UNDER 60 KB WITH THE ENGINE IT FETCHES WHEN IDLE, AND A FILM IS UNDER 12 KB",
};
const said = [];
try {
  for (const [name, run] of Object.entries(PARTS)) {
    if (!wanted(name)) continue;
    const t0 = Date.now(), fails = await run();
    eq(fails, [], `${WORDS[name]}: ${fails.slice(0, 12).join("; ")}`);
    if (!only.includes("noplants")) for (const [title, patch, small] of WRONG[name]) {
      let found;
      try { found = await run({ ...small, patch }); } catch (error) { if (/anchor/.test(String(error))) throw error; found = [String(error)]; }
      planted++; checks++;
      if (!found.length) missed.push(`${name}: ${title}`);
    }
    said.push(`${name} ${Math.round((Date.now() - t0) / 1000)} s`);
  }
} finally { await browser.close(); }
assert.deepEqual(missed, [], "EVERY PLANTED WRONG BUILD FAILS");
if (TABLE.length) console.log(["  KB, gzip                               html  style script   idle walked   data", ...TABLE].join("\n"));
console.log(`✓ site-walk: ${checks} checks, ${planted} planted wrong builds caught, ${said.join(", ")}`);
