import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AsyncLocalStorage } from "node:async_hooks";
import * as PAGES from "../shared/flows-pages.js";
import { memberShell } from "../shared/flows-member-shell.js";
import * as Q from "../shared/flows-quant-odds.js";
import { smileGate } from "../shared/flows-gate.js";
import { applyTransforms } from "./truth/mutants.mjs";
import { launch } from "./lib/browser.mjs";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { installClock } from "./lib/virtual-clock.mjs";
import { bootModules } from "./lib/ui-boot.mjs";
import { measureText } from "./lib/glass-world.mjs";
import { build, openPage } from "./lib/bench-world.mjs";
import { AT, DAY, LIVE, NAME, card, cardX, crowd, feed, live, strips } from "./lib/play-world.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), SHOTS = process.env.PLAY_SHOTS || null;
const ONLY = process.env.PLAY_ONLY ? process.env.PLAY_ONLY.split(",") : null, PLANT = process.env.PLAY_PLANT ? new RegExp(process.env.PLAY_PLANT) : null, FITS = process.env.PLAY_SIZES ? process.env.PLAY_SIZES.split(",") : null;
const PART = Number((/^--part=([1-4])\/4$/.exec(process.argv.find((a) => a.startsWith("--part=")) || "") || [0, 0])[1]), SHARE = { 1: ["control", "opening", "finger", "playing", "still", "leaving", "late", "cost"], 2: ["axis", "words", "fit"], 3: ["list"], 4: ["pausing", "bare"] };
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const NOW = AT + 6e4, SLOW = 120000, SIZES = { small: [320, 568], phone: [390, 844], side: [844, 390], desk: [1440, 900], wide: [2560, 1440] };
const UI = bootModules(["flows-ui.js", "flows-minute-model.js", "flows-play-model.js"]).window.FlowsUI, MODEL = UI.playModel, F = UI.F;
const HTML = memberShell(PAGES.designShell(PAGES.tickerPage({ username: "test", scenes: true, design: true, bars: true, odds: true, now: NOW }), true), { slug: "ticker", on: true });
const DAYS = (/data-past="([^"]+)"/.exec(HTML)[1] + "," + /data-sessions="([^"]+)"/.exec(HTML)[1]).split(",").sort();
const read = (key) => JSON.parse(fs.readFileSync(path.join(nightlyEmit(), "-" + key + ".json"), "utf8")), copy = (v) => JSON.parse(JSON.stringify(v));
const BASE = read("card-AAPL"), BASE_X = read("card-x-AAPL");
let checks = 0;

function setting({ thin = false, change = () => {}, ...o } = {}) {
  const own = card(o), c = { ...copy(BASE), ...own, panels: { ...copy(BASE).panels, ...own.panels } }, x = { ...copy(BASE_X), vx: undefined, ...cardX(o) };
  if (thin) { c.engine = null; x.alerts = null; c.panels.surface.strikes = [95, 105]; c.panels.surface.oi.gamma = [[-1e5], [2e5]]; x.earnings = { status: "quiet" }; }
  change(c, x);
  return { card: c, cardX: x, strips: strips(), alerts: feed(thin ? [] : crowd()) };
}
const wanted = (w, more = {}) => MODEL.name({ card: w.card, cardX: w.cardX, now: live(), days: DAYS, alerts: w.alerts, odds: Q, gate: smileGate, split: false, hover: true, ...more });
const FULL = setting({ change: (c) => { c.engine.event = { date: "2026-12-24", confirmed: true, jq: 0.07 }; } }), WANT = wanted(FULL), IDS = WANT.scenes.map((s) => s.id), THIN = setting({ thin: true }), NEAR = setting({ change: (c) => { c.panels.levels.levels = [{ kind: "call_wall", px: 96 }, { kind: "put_wall", px: 94 }]; } });
const browser = await launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

const OPEN = new AsyncLocalStorage(), tidy = (work) => OPEN.run([], async () => { try { return await work(); } finally { for (const c of OPEN.getStore()) await c.close().catch(() => {}); } });

async function open(size, { use = FULL, patch = {}, hash = "", reduced = false, hold = null, view = SIZES[size], fail = null, html = HTML, silent = false } = {}) {
  const [width, height] = view, touch = size === "phone" || size === "small", ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: reduced ? "reduce" : "no-preference" });
  if (OPEN.getStore()) OPEN.getStore().push(ctx);
  const page = await ctx.newPage(), errors = [], asked = [], gate = {};
  gate.wait = new Promise((r) => { gate.go = () => { gate.open = true; r(); }; });
  page.setDefaultTimeout(SLOW);
  page.on("pageerror", (e) => errors.push(String(e.stack || e.message).split("\n").slice(0, 2).join(" < ")));
  await page.addInitScript((base) => { const R = Date, origin = R.now(), now = () => base + (R.now() - origin); globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } }; }, NOW);
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url()), json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "X-Server-Now": String(NOW) }, body: JSON.stringify(body) }).catch(() => {});
    asked.push(u.pathname + u.search);
    if (hold && hold.test(u.pathname + u.search)) await gate.wait;
    if (fail && fail.test(u.pathname + u.search)) return route.abort().catch(() => {});
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname), own = patch[path.basename(f)];
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" }).catch(() => {});
      return (own ? route.fulfill({ contentType: MIME[path.extname(f)], body: applyTransforms(fs.readFileSync(f, "utf8"), own, path.basename(f)) }) : route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" })).catch(() => {});
    }
    if (u.pathname.startsWith("/api/rt/")) return json({ error: { code: "rt_off" } }, 404);
    if (u.pathname === "/api/me/state") return json({ member: "test", version: 1, maxNames: 200, mode: "server", reason: null, watchlist: [NAME], unreadable: false });
    if (!u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html }).catch(() => {});
    const r = u.pathname.replace("/api/flows/", "");
    if (r === "card") return json(use.card);
    if (r === "card-x") return json(use.cardX);
    if (r === "flowalerts") return json(use.alerts);
    if (r === "relations") return json({ status: "ok", t: NAME, partners: ["SYB202", "SYC303", "SYD404", "SYE505"].map((t, i) => ({ t, r: 0.9 - i / 10 })) });
    if (r === "lk" && u.searchParams.get("k") === "strips") return json(use.strips);
    return json({ status: "pending" });
  });
  await page.goto("https://example.test/flows/ticker/?t=" + NAME + hash, { waitUntil: "load" });
  if (silent) return { page, errors, asked, gate, close: () => ctx.close() };
  await page.waitForFunction(() => { const b = document.querySelector("[data-minute]"); return b && b.getClientRects().length && document.getElementById("ftHeroT").textContent; });
  await page.waitForFunction(() => window.FlowsUI.luxName && document.querySelector(".ft-last"), null, { timeout: SLOW });
  return { page, errors, asked, gate, close: () => ctx.close() };
}
const loaded = (page) => page.evaluate(() => window.FlowsUI.defer("minute", { when: "now" }).then(() => { window.FlowsUI.minute.accept(true); }));
const shown = (page) => page.waitForFunction(() => { const d = document.querySelector(".mn"); return d && d.dataset.state === "on"; }, null, { timeout: 60000 });
const WHOLE = WANT.scenes.map((q) => q.kind).join("|");
const press = async (page, whole = WHOLE) => {
  for (let k = 1; ; k++) {
    await page.evaluate(() => [...document.querySelectorAll("[data-minute]")].find((b) => b.getClientRects().length).focus());
    await page.keyboard.press("Enter");
    await shown(page);
    if (k > 8 || !whole || (await page.evaluate(() => window.FlowsUI.minute.state().kinds.join("|"))) === whole) return k;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
};
const seek = (page, i, ms = 13000) => page.evaluate(([a, b]) => window.FlowsUI.minute.seek(a, b), [i, ms]);
const held = (page) => page.evaluate(() => window.FlowsUI.minute.held());
const said = (page) => page.evaluate(() => { const q = (c) => document.querySelector(".mn " + c), clean = (c) => q(c).textContent.replace(/\u2060/g, ""); return { eye: clean(".mn-eye"), fig: clean(".mn-fig"), say: clean(".mn-line"), note: clean(".mn-note"), href: q(".mn-go").getAttribute("href"), aloud: clean("[role=status]") }; });
const advance = (page, ms) => page.evaluate((t) => window.__vc.advance(t, 48), ms);
const thumb = (page, steps) => page.evaluate((list) => { const d = document.querySelector(".mn"); for (const [type, x, y] of list) d.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })); return document.querySelector(".mn") ? window.FlowsUI.minute.state().scene : "closed"; }, steps);
const at = (id) => IDS.indexOf(id);

const place = () => {
  const bad = [], seen = (e) => e && e.getClientRects().length > 0 && getComputedStyle(e).visibility === "visible", box = (e) => e.getBoundingClientRect();
  const b = [...document.querySelectorAll("[data-minute]")].find(seen);
  if (!b) return ["no control plays the name"];
  const r = box(b), hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
  if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) bad.push("the control is off the first screen");
  if (!hit || hit.closest("[data-minute]") !== b) bad.push("a press on the control does not reach it");
  if (b.textContent.trim() !== "Play" || !/^Play this name/.test(b.getAttribute("aria-label"))) bad.push("the control does not say what it plays");
  if (matchMedia("(any-pointer: coarse)").matches) { let n = 0; const y = (r.top + r.bottom) / 2, x = (r.left + r.right) / 2; for (let d = -30; d <= 30; d++) { const e = document.elementFromPoint(x, y + d); if (e && e.closest("[data-minute]") === b) n++; } let m = 0; for (let d = -30; d <= 30; d++) { const e = document.elementFromPoint(x + d, y); if (e && e.closest("[data-minute]") === b) m++; } if (n < 43 || m < 39) bad.push("a thumb needs more room: " + m + " x " + n); }
  for (const e of [...document.querySelectorAll(".ft-t, .fm-star-slot, .ft-star, .ft-last, .ft-chg, .ft-hero-i, .ft-sub, .ft-asof")].filter((q) => seen(q) && box(q).width > 1 && !q.contains(b))) { const q = box(e); if (Math.min(q.right, r.right) - Math.max(q.left, r.left) > 0.5 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 0.5) bad.push("the control meets " + e.className); }
  const t = document.getElementById("ftHeroT");
  if (t.scrollWidth > t.clientWidth + 1 || box(t).width < 20) bad.push("the name is cut");
  if (document.documentElement.scrollWidth > innerWidth) bad.push("the page moves sideways");
  return bad;
};

const layout = async () => {
  await new Promise((q) => requestAnimationFrame(() => requestAnimationFrame(q)));
  const box = (e) => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom, (e.textContent || "").slice(0, 26)]; }, d = document.querySelector(".mn"), W = innerWidth, H = innerHeight;
  const all = [...d.querySelectorAll(".mn-tag")].filter((e) => !e.dataset.gone), tags = all.filter((e) => e.classList.contains("is-on")).map(box), words = d.querySelector(".mn-say"), last = words.hidden ? null : Math.max(...[...words.children].map((e) => box(e)[3])), go = d.querySelector(".mn-go").hidden ? null : box(d.querySelector(".mn-go"));
  const out = tags.filter((q) => q[0] < 3 || q[2] > W - 3 || q[1] < 40 || q[3] > H - 3).map((q) => q[4]), hits = [];
  tags.forEach((a, k) => tags.slice(k + 1).forEach((b) => { if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 2) hits.push(a[4] + " / " + b[4]); }));
  const wide = last === null ? 0 : Math.max(...[...words.children].map((e) => e.scrollWidth - e.clientWidth)), under = go ? tags.filter((q) => q[3] > go[1] + 6 && q[0] < go[2] && q[2] > go[0]).map((q) => q[4]) : [];
  const cover = last === null || (W > H && H < 520) ? [] : tags.filter((q) => q[1] < last - 1).map((q) => q[4]), day = d.querySelector(".mn-day").getBoundingClientRect();
  return { n: [tags.length, all.length], out, hits, last, wide, under, cover, day: day.height, scroll: document.documentElement.scrollWidth > W };
};
async function fits(page, size, ids, t, who, settle = 1200) {
  for (const [i, id] of [...ids.entries(), [ids.length, "end"]]) {
    const r = await seek(page, i);
    await page.waitForFunction(() => [...document.querySelectorAll(".mn-tag")].filter((e) => !e.dataset.gone).every((e) => Number(getComputedStyle(e).opacity) > 0.98 || e.dataset.rest), null, { timeout: 15000 }).catch(() => null);
    const g = await page.evaluate(layout), name = `${who} ${size} ${id}`;
    if (SHOTS && size !== "small" && size !== "side") { await page.waitForTimeout(settle); await page.screenshot({ path: path.join(SHOTS, `${who}-${size}-${i + 1}-${id}.png`) }); }
    t(g.n[0] === g.n[1] && (id === "end" || g.n[0] > 1), `${name}: its labels stand (${g.n.join(" of ")})`);
    t(!g.out.length, `${name}: a label leaves the window: ${g.out.slice(0, 3).join(", ")}`);
    t(!g.hits.length, `${name}: labels meet: ${g.hits.slice(0, 3).join(", ")}`);
    t(!g.under.length && !g.cover.length, `${name}: a label covers words: ${[...g.under, ...g.cover].slice(0, 3).join(", ")}`);
    t(g.wide <= 1 && !g.scroll && g.day < 40, `${name}: no sentence runs out of its line`);
    if (id !== "end" && size !== "side") t(r.box[1] >= g.last - 2, `${name}: the picture stays under the words (${Math.round(r.box[1])} against ${Math.round(g.last)})`);
    t(r.box[0] >= 0 && r.box[2] <= SIZES[size][0] && r.box[3] <= SIZES[size][1], `${name}: every mark is inside the window: ${r.box.map(Math.round)}`);
    t(r.live && r.filaments <= 1500 && (await held(page)).lost === 0, `${name}: no mark is lost on the way (${r.filaments})`);
  }
}

const WATCH = build({ seed: 4 }), OWN = ["SYB107", "SYA101", "SYC113", "SYD119"];
async function list(size, { patch = null, hash = "" } = {}) {
  const mine = { member: "test", version: 3, maxNames: 200, mode: "server", reason: null, watchlist: OWN, unreadable: false }, sent = [];
  const own = await openPage(browser, WATCH, "/flows/watch/" + hash, { size, reduced: false, over: { "me/state": mine }, patch: patch && Object.fromEntries(Object.entries(patch).map(([f, e]) => ["/assets/js/" + f, e])) });
  own.page.on("request", (r) => sent.push(r.url() + " " + (r.postData() || "")));
  await own.page.waitForFunction(() => document.querySelector("#bdBody").dataset.state === "ready" && document.querySelector(".bd-play"), null, { timeout: 60000 });
  return { ...own, sent };
}

const STEPS = {
  async control({ patch = {}, few = false }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, w = await open("phone", { patch });
    for (const [width, height] of few ? [[390, 844], [320, 568]] : [[390, 844], [360, 740], [320, 568], [768, 1024], [1024, 768], [1440, 900], [2560, 1440]]) {
      await w.page.setViewportSize({ width, height });
      await w.page.waitForTimeout(350);
      for (const f of await w.page.evaluate(place)) t(false, `${width}x${height}: ${f}`);
      checks++;
    }
    t(!w.errors.length, "no error: " + w.errors.slice(0, 2).join(" "));
    await w.close();
    return bad;
  },
  async opening({ patch = {} }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, w = await open("desk", { patch }), mine = (a) => /minute|play|flows-light\./.test(a);
    t(w.asked.filter(mine).map((a) => a.replace(/^.*\//, "").replace(/\?.*$/, "")).join() === "flows-minute-boot.js", "nothing of the story is asked for before it is played: " + w.asked.filter(mine));
    await loaded(w.page);
    const before = w.asked.length;
    const tries = await press(w.page);
    const d = await w.page.evaluate(() => { const e = document.querySelector(".mn"), r = e.getBoundingClientRect(); return { modal: e.matches(":modal"), inside: e.contains(document.activeElement), box: [r.left, r.top, r.width, r.height].join(), bars: e.querySelectorAll(".mn-bar").length, label: e.getAttribute("aria-label"), day: e.querySelector(".mn-day").textContent }; });
    t(d.modal && d.inside && d.box === [0, 0, ...SIZES.desk].join(), "it is modal, holds the focus and covers the window");
    t(d.bars === IDS.length && d.label === NAME + "\u2019s day" && d.day === NAME + WANT.said + ", to " + F.tick(WANT.at) + " TRT", "it says whose day it is and when it was read: " + d.day);
    for (const [i, s] of WANT.scenes.entries()) {
      const r = await seek(w.page, i), g = await said(w.page);
      t(r.scene === s.id && g.fig === MODEL.figure(s.figure) && g.say === s.say && g.note === [s.note, s.hint].filter(Boolean).join(" ") && g.href === s.href && (s.t || g.eye === s.kind), `${s.id}: the page says what the leaf wrote: ${JSON.stringify(g)} against ${JSON.stringify([s.kind, MODEL.figure(s.figure), s.say, s.note])}`);
      t(g.aloud.includes(s.say), s.id + ": and tells a screen reader once");
    }
    await seek(w.page, IDS.length);
    await w.page.waitForSelector(".mn-next");
    const end = await w.page.evaluate(() => ({ ask: document.querySelector(".mn-ask").getAttribute("href"), text: document.querySelector(".mn-ask").textContent, more: [...document.querySelectorAll(".mn-next")].map((a) => a.getAttribute("href")) }));
    t(end.ask === "/flows/ask/?t=" + NAME && end.text === "Ask about " + NAME, "at the end the Neuron is asked about this name");
    t(end.more.join() === ["SYB202", "SYC303", "SYD404"].map((q) => `/flows/ticker/?t=${q}#play`).join(), "and three names that move with it are one press away: " + end.more);
    await w.page.keyboard.press("Escape");
    const after = await w.page.evaluate(() => ({ gone: !document.querySelector(".mn"), back: Boolean(document.activeElement && document.activeElement.hasAttribute("data-minute")) }));
    t(after.gone && after.back, "Escape closes it and gives the focus back");
    const since = w.asked.slice(before).filter((a) => a.startsWith("/api/")).map((a) => a.replace("/api/flows/", ""));
    t(since.every((a) => ["flowalerts", "relations?t=" + NAME].includes(a) || /^(lk|meta|rt|names|bars|odds|now|summary|universe|\/api\/me\/)\b/.test(a)) && since.filter((a) => a === "flowalerts").length === tries, "a story reads one stored row, and the relations at its end: " + since);
    t(!w.errors.length, "no error: " + w.errors.slice(0, 2).join(" "));
    await w.close();
    return bad;
  },
  async axis({ patch = {}, few = false }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, a = WANT.scenes[0].axis, own = { px: 103, wc: 110, wp: 90, wf: 95, t100: 100, t110: 110, t120: 120, t90: 90, t80: 80 };
    for (const size of few ? ["desk"] : FITS || Object.keys(SIZES)) {
      const w = await open(size, { patch });
      await loaded(w.page); await press(w.page);
      const seen = new Map();
      let pic = null;
      for (const id of ["money", "dealers", "odds"]) for (const ms of id === "dealers" ? [1500, 13000] : [13000]) {
        await seek(w.page, at(id), ms);
        const g = await held(w.page), y = (v) => g.pic.y + (a.hi - v) / (a.hi - a.lo) * g.pic.h;
        t(!pic || JSON.stringify(pic) === JSON.stringify(g.pic), `${size} ${id}: the pictures stand in one box`);
        pic = g.pic;
        for (const [key, , y0, , y1] of g.marks) if (own[key] !== undefined) {
          t(Math.abs(y0 - y(own[key])) < 0.5 && Math.abs(y1 - y(own[key])) < 0.5, `${size} ${id}: ${key} stands at ${y0.toFixed(1)} and ${own[key]} is ${y(own[key]).toFixed(1)}`);
          if (seen.has(key)) t(Math.abs(seen.get(key) - y0) < 0.5, `${size} ${id}: ${key} moved between pictures`); else seen.set(key, y0);
        }
        if (id === "money") {
          const strikes = new Set(WANT.scenes[at("money")].list.map((q) => q.k)), beams = g.marks.filter((q) => q[0][0] === "b"), high = beams.filter((q) => q[2] < g.pic.y), low = beams.filter((q) => q[2] > g.pic.y + g.pic.h);
          t(beams.length > 20 && beams.every((q) => q[2] < g.pic.y || q[2] > g.pic.y + g.pic.h || [...strikes].some((k) => Math.abs(y(k) - q[2]) < 0.5)), `${size}: every beam lies at its strike`);
          t((high.length > 0) === [...strikes].some((k) => k > a.hi) && (low.length > 0) === [...strikes].some((k) => k < a.lo), `${size}: and a strike beyond the axis stands outside it`);
          const wide = beams.reduce((s, q) => s + q[3] - q[1], 0), sum = WANT.scenes[at("money")].list.reduce((s, q) => s + q.p, 0), one = beams.map((q) => q[3] - q[1]).sort((p, q) => q - p)[0];
          t(wide > 0 && one / wide < 0.5 && sum > 0, `${size}: a beam is as long as its premium`);
        }
        if (id === "odds") {
          const s = WANT.scenes[at("odds")], ends = Object.fromEntries(g.marks.filter((q) => q[0] === "yhi" || q[0] === "ylo").map((q) => [q[0], q[2]]));
          t(Math.abs(ends.yhi - y(s.rare.hi)) < 0.5 && Math.abs(ends.ylo - y(s.rare.lo)) < 0.5, `${size}: one in twenty is marked where it lies`);
          const now = g.marks.find((q) => q[0] === "now");
          t(Math.abs(now[2] - y(103)) < 0.5, `${size}: and the fan opens from today\u2019s price`);
          const rep = g.marks.find((q) => q[0] === "rep"), x1 = g.marks.find((q) => q[0] === "end")[1];
          t(s.report === 3 && rep && Math.abs(rep[1] - now[1] - (x1 - now[1]) * 3 / s.s) < 0.5, `${size}: the report stands on its own session`);
        }
      }
      t(seen.size >= 6, `${size}: enough prices were compared, ${[...seen.keys()]}`);
      await w.close();
    }
    return bad;
  },
  async finger({ patch = {} }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, w = await open("desk", { patch }), s = WANT.scenes[at("odds")], a = s.axis;
    const m = Q.oddsModel(FULL.card, { smileGate, ...Q.readsOf(FULL.cardX), now: { day: LIVE, px: 103, at: AT } });
    await loaded(w.page); await press(w.page); await seek(w.page, at("odds"));
    await w.page.evaluate(() => new Promise((r) => { dispatchEvent(new Event("resize")); setTimeout(r, 200); }));
    const heard = async (x, y) => { for (let k = 0; k < 20; k++) { await w.page.mouse.move(x, y); if (await w.page.evaluate(() => document.querySelector(".mn").dataset.laid === "1")) return true; await w.page.mouse.move(x, y + 1); await w.page.waitForTimeout(150); } return false; };
    const g = await held(w.page), x1 = g.marks.find((q) => q[0] === "end")[1], xn = g.marks.find((q) => q[0] === "now")[1], rest = await said(w.page), X = (n) => xn + (x1 - xn) * n / s.s, Y = (v) => g.pic.y + (a.hi - v) / (a.hi - a.lo) * g.pic.h, V = (y) => a.hi - (y - g.pic.y) / g.pic.h * (a.hi - a.lo);
    for (const [n, v] of [[s.s, 112], [Math.round(s.s / 2), 97], [2, 104], [s.s, 88]]) {
      const x = Math.round(X(n)), y = Math.round(Y(v)), px = V(y);
      if (!(await heard(x, y))) { t(false, "a paused picture hears the pointer after the window has changed"); await w.close(); return bad; }
      const r = await said(w.page), up = px >= 103, p = Q.above(m, n, px), want = Q.inside(m, n, px) ? (up ? p : 1 - p) : null;
      t(r.eye === "The finish on " + F.day(m.dates[n]) && r.fig === (want === null ? "\u2014" : MODEL.share(want)), `a pointer at ${px.toFixed(2)} on session ${n} reads ${want}: ${r.eye} ${r.fig}`);
      if (want !== null) t(r.say === `Options put that chance ${up ? "above" : "below"} ${F.px(px, 2)}.`, "and names the price: " + r.say);
      const near = await w.page.evaluate(() => { const e = document.querySelector(".mn-near"), b = e.getBoundingClientRect(); return { hidden: e.hidden, text: e.textContent, x: b.left, y: b.bottom, tags: [...document.querySelectorAll(".mn-tag[data-rest]")].every((q) => getComputedStyle(q).opacity === "0") }; });
      t(!near.hidden && near.text === r.fig && Math.abs(near.x - x) < 90 && Math.abs(near.y - y) < 40 && near.tags, "beside the pointer too, with the resting labels away: " + JSON.stringify(near));
    }
    {
      const n = Math.round(s.s * 0.7), v = 113;
      await w.page.mouse.move(Math.round(X(n)), Math.round(Y(v)));
      const png = (await w.page.screenshot()).toString("base64"), lit = await w.page.evaluate(async ([b, x, y, top, low, foot]) => { const img = new Image(); img.src = "data:image/png;base64," + b; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const q = c.getContext("2d"); q.drawImage(img, 0, 0); const most = (a, z) => { const d = q.getImageData(x, a, 1, z - a).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i] + d[i + 1] + d[i + 2]); return m / 3; }; return [most(top, y - 6), most(low, foot)]; }, [png, Math.round(X(n * 0.8)), Math.round(Y(v)), Math.round(g.pic.y), Math.round(Y(108)), Math.round(Y(97))]);
      t(lit[0] > 1.35 * lit[1], "the threads beyond the pointer are the ones that burn: " + lit.map(Math.round));
    }
    for (let i = 0; i < 2; i++) {
      await w.page.mouse.move(30, 300);
      await w.page.waitForFunction(() => document.querySelector(".mn").dataset.laid !== "1");
      if (!i) { await w.page.mouse.move(Math.round(X(s.s)), Math.round(Y(110))); t(await w.page.evaluate(() => document.querySelector(".mn").dataset.laid === "1"), "a paused story reads a second time"); }
    }
    t(JSON.stringify(await said(w.page)) === JSON.stringify({ ...rest, aloud: rest.aloud }), "away from the picture the words are the story\u2019s again");
    await w.page.keyboard.press("ArrowUp");
    const one = await said(w.page);
    t(one.eye === s.kind && /^Options put that chance above 10[34]/.test(one.say) && one.aloud === one.fig + ". " + one.say, "the arrow up reads from today\u2019s price, aloud: " + JSON.stringify(one));
    await w.page.keyboard.press("Shift+ArrowDown"); await w.page.keyboard.press("Shift+ArrowDown");
    t(/^Options put that chance below 9\d/.test((await said(w.page)).say), "and the arrow down goes under it: " + (await said(w.page)).say);
    t((await w.page.evaluate(() => window.FlowsUI.minute.state().scene)) === "odds", "none of which turns the page");
    await w.close();
    const f = await open("phone", { patch });
    await loaded(f.page); await installClock(f.page); await press(f.page);
    for (let i = 0; i < at("odds"); i++) await f.page.keyboard.press("ArrowRight");
    await advance(f.page, 5200);
    const h = await held(f.page), fx = h.marks.find((q) => q[0] === "end")[1] - 20, fy = h.pic.y + h.pic.h * 0.2, was = await said(f.page), hand = await f.page.context().newCDPSession(f.page);
    await f.page.evaluate(() => { window.__ev = []; for (const n of ["touchstart", "pointerdown", "pointerup", "pointercancel", "touchcancel", "contextmenu"]) document.addEventListener(n, (e) => window.__ev.push([n, e.pointerType || "", Math.round(e.clientX || 0), Math.round(e.clientY || 0), e.target.className || e.target.tagName].join(" ")), true); });
    await hand.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fx, y: fy }] });
    if (!(await f.page.waitForFunction(() => document.querySelector(".mn").dataset.held === "1", null, { timeout: 8000, polling: 40 }).catch(() => null))) { t(false, "a finger that stays holds the picture; the page saw " + JSON.stringify(await f.page.evaluate(() => window.__ev))); await f.close(); return bad; }
    const down = await said(f.page);
    await hand.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: fx - 60, y: fy + 40 }] });
    await f.page.waitForTimeout(120);
    const moved = await said(f.page);
    t(/^The finish on /.test(down.eye) && /%$|\u2014/.test(down.fig) && (moved.say !== down.say || moved.eye !== down.eye), "on a phone a held finger reads, and follows: " + JSON.stringify([down, moved]));
    t(await f.page.evaluate(() => document.querySelector(".mn-near").hidden), "with no second figure under the finger");
    await hand.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await f.page.waitForTimeout(150);
    const back = await said(f.page);
    t((await f.page.evaluate(() => window.FlowsUI.minute.state().scene)) === "odds", "letting go does not turn the page");
    t(back.fig === was.fig && back.say === was.say, "and gives the words back: " + back.fig);
    t((await thumb(f.page, [["pointerdown", 320, fy], ["pointerup", 320, fy]])) === "fear", "a tap on the odds still turns the page");
    t((await thumb(f.page, [["pointerdown", 90, fy], ["pointermove", 180, fy + 6], ["pointerup", 250, fy + 8]])) === "odds", "and a swipe turns it back");
    t((await thumb(f.page, [["pointerdown", 200, fy], ["pointermove", 200, fy + 60], ["pointerup", 204, fy + 150]])) === "closed", "a swipe down closes the story");
    await f.close();
    return bad;
  },
  async playing({ patch = {} }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, w = await open("desk", { patch }), scene = () => w.page.evaluate(() => window.FlowsUI.minute.state().scene);
    await loaded(w.page); await installClock(w.page); await press(w.page);
    await advance(w.page, 1400);
    const early = await w.page.textContent(".mn-fig"), year = WANT.scenes[0].year;
    t(early !== MODEL.figure(WANT.scenes[0].figure) && year.some((r) => MODEL.figure({ unit: "px", v: r.c }) === early), "the figure runs with the light through the year\u2019s own closes: " + early);
    await advance(w.page, 2200);
    t((await w.page.textContent(".mn-fig")) === MODEL.figure(WANT.scenes[0].figure), "and stops at the last one");
    await advance(w.page, 5200);
    t((await scene()) === "money", "the next picture follows by itself: " + (await scene()));
    for (let i = 0; i < 2; i++) await w.page.keyboard.press("ArrowRight");
    t((await scene()) === "odds", "the arrows turn it");
    await advance(w.page, 5200);
    const g = await held(w.page), x = g.pic.x + g.pic.w * 0.7, y = g.pic.y + g.pic.h * 0.3;
    await w.page.mouse.move(x, y);
    t((await w.page.evaluate(() => document.querySelector(".mn").dataset.laid)) === "1", "a pointer over the odds reads them while they play");
    await advance(w.page, 9000);
    t((await scene()) === "odds", "and holds the time as long as it reads");
    await w.page.mouse.move(20, 200);
    await advance(w.page, 9000);
    t((await scene()) === "fear", "and the story goes on when it leaves: " + (await scene()));
    await w.page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await advance(w.page, 300);
    t((await w.page.evaluate(() => window.__vc.pending())) === 0, "in a hidden tab nothing runs");
    await w.close();
    return bad;
  },
  async still({ patch = {} }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, whole = (page) => page.evaluate(() => window.FlowsUI.minute.state().kinds.join("|"));
    let w = null;
    for (let k = 1; ; k++) {
      w = await open("phone", { patch, reduced: true, hash: "#play=4" });
      await shown(w.page);
      if (k > 4 || (await whole(w.page)) === WHOLE) break;
      await w.close();
    }
    t((await w.page.evaluate(() => window.FlowsUI.minute.state().scene)) === IDS[3], "an address opens a name at a picture");
    await w.page.waitForTimeout(700);
    const text = await w.page.evaluate(() => { document.querySelector(".mn-b.is-text").click(); return { title: document.querySelector(".mn-text h2").textContent, rows: [...document.querySelectorAll(".mn-text-r")].map((r) => [r.getAttribute("href"), r.querySelector("b").textContent, r.querySelector("p").textContent.replace(/\u2060/g, "")]), more: [...document.querySelectorAll(".mn-text-x span")].map((e) => e.textContent) }; }), own = wanted(FULL, { hover: false });
    t(text.title === NAME + "\u2019s day" && JSON.stringify(text.rows) === JSON.stringify(own.scenes.map((s) => [s.href, MODEL.figure(s.figure), s.say + " " + s.note])), "the whole story reads as a list of links: " + JSON.stringify(text.rows[3]));
    const odds = own.scenes[at("odds")].rows, deal = own.scenes[at("dealers")].rows;
    t(text.more.join() === own.scenes.flatMap((s) => s.rows || []).join() && odds.length >= 3 && odds.every((r) => /^[<>]?\d+% at or above [\d.,]+$/.test(r)), "and what a finger would read stands there in words: " + text.more);
    t(deal.length === 3 && /^[+\u2212]\$[\d.]+[KMB]? per 1% at [\d.,]+$/.test(deal[0]), "with the dealers\u2019 gamma at the price and the two walls: " + deal);
    await w.page.keyboard.press("Escape");
    t((await w.page.evaluate(() => location.hash + location.search)) === "?t=" + NAME, "closing clears the address and keeps the name");
    await w.page.evaluate(() => { location.hash = "#play=2"; });
    await shown(w.page).catch(() => null);
    t((await w.page.evaluate(() => window.FlowsUI.minute.state().scene)) === IDS[1] && (await w.page.evaluate(() => Boolean(document.querySelector(".mn")))), "the address opens it again on the same page");
    await w.close();
    return bad;
  },
  async leaving({ patch = {} }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, w = await open("desk", { patch });
    await loaded(w.page); await press(w.page); await seek(w.page, at("dealers"));
    let gone = 0;
    w.page.on("framenavigated", () => { gone++; });
    await w.page.click(".mn-go");
    await w.page.waitForTimeout(400);
    const g = await w.page.evaluate(() => ({ open: Boolean(document.querySelector(".mn")), hash: location.hash }));
    t(!g.open && g.hash === "#m-gamma", "a link to a module of this page closes the story and opens the module: " + JSON.stringify(g));
    await press(w.page); await seek(w.page, at("price"));
    await w.page.keyboard.press("Enter");
    await w.page.waitForTimeout(200);
    t(await w.page.evaluate(() => !document.querySelector(".mn") && Boolean(document.getElementById("ftHeroT").textContent)), "and a link to the page itself just closes it");
    t(!w.errors.length, "no error: " + w.errors.slice(0, 2).join(" "));
    await w.close();
    return bad;
  },
  async late({ patch = {} }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, w = await open("desk", { patch, hold: /flows-quant-odds|\/flowalerts/ });
    await w.page.waitForFunction(() => [...document.scripts].some((q) => /flows-quant-odds/.test(q.src)));
    await w.page.evaluate(() => [...document.querySelectorAll("[data-minute]")].find((b) => b.getClientRects().length).click());
    await w.page.waitForFunction(() => { const d = document.querySelector(".mn"); return d && d.dataset.state === "on"; }, null, { timeout: 45000 }).catch(() => null);
    const ids = await w.page.evaluate(() => window.FlowsUI.minute.state().ids);
    t(JSON.stringify(ids) === JSON.stringify(IDS.filter((x) => x !== "odds")), `odds that have not come leave no hole and stop nothing: ${ids}`);
    w.gate.go();
    await w.close();
    const none = await open("phone", { patch, use: { ...FULL, card: { ...FULL.card, panels: { context: { status: "unavailable" } }, engine: null }, cardX: { status: "absent" }, strips: { status: "pending" } } });
    await loaded(none.page);
    await none.page.evaluate(() => [...document.querySelectorAll("[data-minute]")].find((b) => b.getClientRects().length).click());
    await none.page.waitForFunction(() => { const d = document.querySelector(".mn"); return d && d.dataset.state === "none"; }, null, { timeout: 45000 }).catch(() => null);
    t(/holds no price|Too little is held/.test(await none.page.textContent(".mn-line")), "a card with nothing to tell says so: " + (await none.page.textContent(".mn-line")));
    await none.page.keyboard.press("Escape");
    t(await none.page.evaluate(() => !document.querySelector(".mn")), "and closes");
    await none.close();
    return bad;
  },
  async pausing({ patch = {} }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, w = await open("desk", { patch }), state = () => w.page.evaluate(() => { const d = document.querySelector(".mn"), q = (c) => d.querySelector(c), m = window.FlowsUI.minute.held(); return { scene: d.dataset.scene, paused: d.dataset.paused, said: q(".mn-say").dataset.said, laid: d.dataset.laid || null, words: q(".mn-say").dataset.laid || null, note: getComputedStyle(q(".mn-note")).visibility, eye: q(".mn-eye").textContent, fig: q(".mn-fig").textContent, near: q(".mn-near").hidden, bar: [...d.querySelectorAll(".mn-bar i")].map((e) => Number(/scaleX\(([\d.e-]+)\)/.exec(e.style.transform)[1])), keys: new Set(m.marks.map((k) => k[0].replace(/[\d.].*$/, ""))).size }; });
    await loaded(w.page); await installClock(w.page); await press(w.page);
    await advance(w.page, 600);
    await w.page.keyboard.press(" ");
    await w.page.keyboard.press("ArrowRight");
    const lit = (page) => page.evaluate(async () => { const c = document.querySelector(".mn-cv"), g = window.FlowsUI.minute.held(), b = document.createElement("canvas"), k = c.width / innerWidth; b.width = 160; b.height = 90; const x = b.getContext("2d"); x.drawImage(c, (g.pic.x + g.pic.w * 0.36) * k, g.pic.y * k, g.pic.w * 0.62 * k, g.pic.h * k, 0, 0, 160, 90); const d = x.getImageData(0, 0, 160, 90).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) > 90) n++; return n; });
    const one = await state(), seen = await lit(w.page);
    t(one.scene === "money" && one.paused === "1" && one.said === "1" && one.fig === MODEL.figure(WANT.scenes[1].figure) && seen > 60, "turned while it is paused, the next picture stands finished with its sentence: " + JSON.stringify([one.scene, one.said, one.fig, seen]));
    t(one.bar[1] > 0.1 && one.bar[1] < 0.8, "and its bar says how far it is: " + one.bar);
    await w.page.keyboard.press("ArrowLeft");
    const back = await state();
    t(back.scene === "price" && back.fig === MODEL.figure(WANT.scenes[0].figure), "and back: " + back.fig);
    await w.page.keyboard.press(" ");
    await advance(w.page, 400);
    t((await state()).fig === MODEL.figure(WANT.scenes[0].figure), "going on does not count the figure a second time: " + (await state()).fig);
    await advance(w.page, 4600);
    t((await state()).scene === "money", "and the story turns by itself again: " + (await state()).scene);
    await seek(w.page, at("odds"));
    const g = await held(w.page), over = [Math.round(g.pic.x + g.pic.w * 0.7), Math.round(g.pic.y + g.pic.h * 0.3)];
    await w.page.mouse.move(...over);
    const read1 = await state();
    await w.page.setViewportSize({ width: 1380, height: 860 });
    await w.page.waitForTimeout(260);
    const after = await state(), s = WANT.scenes[at("odds")];
    t(read1.laid === "1" && after.laid === null && after.words === null && after.near && after.note === "visible" && after.eye === s.kind && after.fig === MODEL.figure(s.figure), "a window that changes its size gives the words and labels back: " + JSON.stringify(after));
    await w.page.click(".mn-b.is-text");
    const keys = async (k) => { await w.page.keyboard.press(k); await w.page.waitForFunction(() => document.querySelector(".mn-text").scrollTop > 0, null, { timeout: 4000 }).catch(() => null); return w.page.evaluate(() => ({ top: document.querySelector(".mn-text").scrollTop, scene: window.FlowsUI.minute.state().scene, laid: document.querySelector(".mn").dataset.laid || null, open: !document.querySelector(".mn-text").hidden, inside: document.querySelector(".mn-text").contains(document.activeElement) })); };
    await w.page.setViewportSize({ width: 1000, height: 560 });
    await w.page.waitForTimeout(260);
    await w.page.waitForFunction(() => { const t = document.querySelector(".mn-text"); return innerHeight === 560 && t.scrollHeight > t.clientHeight; }, null, { polling: 50 });
    await w.page.screenshot({ clip: { x: 0, y: 0, width: 1, height: 1 } });
    const down = await keys("ArrowDown"), right = await keys("ArrowRight");
    t(down.inside && down.open && down.top > 0 && down.laid === null && right.scene === "odds", "in the text the arrows move the text and nothing behind it: " + JSON.stringify([down, right]));
    await w.page.click(".mn-b.is-text");
    t(await w.page.evaluate(() => document.querySelector(".mn-text").hidden && document.activeElement.classList.contains("is-text")), "closed, the focus stands on the control that opened it");
    await w.page.click(".mn-b.is-text");
    await w.page.keyboard.press("Escape");
    await press(w.page, null);
    await w.page.click(".mn-b.is-text");
    t(await w.page.evaluate(() => !document.querySelector(".mn-text").hidden), "opened again after it was closed in the text, the first press opens the text");
    for (const [width, height, size] of [[1440, 900, 15], [2560, 1440, 20]]) {
      await w.page.setViewportSize({ width, height });
      await w.page.waitForTimeout(260);
      const rows = await w.page.evaluate(() => [...document.querySelectorAll(".mn-text-r")].map((e) => { const p = e.querySelector("p"), q = document.createRange(); q.selectNodeContents(p); return [Math.round(e.querySelector("b").getBoundingClientRect().left - q.getBoundingClientRect().right), parseFloat(getComputedStyle(p).fontSize)]; }));
      t(rows.length === WANT.scenes.length && rows.every(([gap, px]) => gap > 0 && gap < 0.3 * width && px >= size), `${width}: in the text a figure stands beside its words: ` + JSON.stringify(rows));
    }
    await w.page.click(".mn-b.is-text");
    await w.page.evaluate(() => { location.hash = "#play=3"; });
    await w.page.waitForFunction((id) => window.FlowsUI.minute.state().scene === id, IDS[2], { timeout: 4000 }).catch(() => null);
    t((await state()).scene === IDS[2], "an address typed while it plays turns to that picture: " + (await state()).scene);
    const two = await w.page.evaluate(() => { const d = document.querySelector(".mn"), send = (type, id, x) => d.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", isPrimary: id === 5, bubbles: true, cancelable: true, clientX: x, clientY: 400, button: 0 })), at = () => window.FlowsUI.minute.state().i, was = at(); send("pointerdown", 5, 900); send("pointerdown", 6, 300); send("pointerup", 6, 300); const mid = at(); send("pointerup", 5, 900); return [was, mid, at()]; });
    t(two[1] === two[0] && two[2] === two[0] + 1, "a second finger does not turn the page: " + two);
    t(!w.errors.length, "no error: " + w.errors.slice(0, 2).join(" "));
    await w.close();
    return bad;
  },
  async bare({ patch = {} }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, slow = { ...patch, "flows-ui.js": [["const DEADLINE_MS = 20000;", "const DEADLINE_MS = 600000;"]] }, w = await open("phone", { patch: slow, html: PAGES.assetShell(HTML, true), hold: /\/api\/flows\/(names|flowalerts)/ });
    await loaded(w.page);
    const { start, wait, left } = await w.page.evaluate(async (keys) => {
      const start = performance.now(), nap = (ms) => new Promise((q) => setTimeout(q, ms));
      [...document.querySelectorAll("[data-minute]")].find((b) => b.getClientRects().length).click();
      while (!document.querySelector(".mn") && performance.now() - start < 20000) await nap(4);
      const d = document.querySelector(".mn"), on = (c) => d.querySelector(c).getClientRects().length > 0, wait = { state: d.dataset.state, day: d.querySelector(".mn-day").textContent, go: on(".mn-go"), pause: on(".is-pause"), text: on(".is-text"), close: on(".is-close") };
      for (const key of keys) d.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      for (const type of ["pointerdown", "pointerup"]) d.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true, clientX: 300, clientY: 500, button: 0 }));
      return { start, wait, left: document.querySelector(".mn") ? document.querySelector(".mn").dataset.state : "closed" };
    }, ["ArrowRight", " ", " ", "ArrowUp", "Enter"]);
    t(wait.state === "wait" && !wait.go && !wait.pause && !wait.text && wait.close, "before there is a story there is nothing to press but the way out: " + JSON.stringify(wait));
    await shown(w.page).catch(() => null);
    const took = await w.page.evaluate((a) => performance.now() - a, start), held = !w.gate.open;
    const then = await w.page.evaluate(() => { const d = document.querySelector(".mn"); return d ? [d.dataset.state, window.FlowsUI.minute.state().scene] : ["closed"]; });
    t(left === "wait" && then[0] === "on" && !w.errors.length, "and what is pressed too early does no harm: " + [left, ...then, ...w.errors.slice(0, 2)].join(" "));
    t(then[0] === "on" && held && w.asked.some((a) => a.startsWith("/api/flows/names")), "the story is told while the page still waits for its names: " + [held, ...then, Math.round(took)].join(" "));
    w.gate.go();
    await w.close();
    const none = await open("phone", { patch, use: { ...FULL, card: { ...FULL.card, sessionDate: "2026-12-10", panels: { ...FULL.card.panels, context: { ...FULL.card.panels.context, candles: FULL.card.panels.context.candles.filter((r) => r[0] <= "2026-12-10") } } }, strips: { status: "pending" } } });
    await loaded(none.page);
    await none.page.evaluate(() => [...document.querySelectorAll("[data-minute]")].find((b) => b.getClientRects().length).click());
    await none.page.waitForFunction(() => { const d = document.querySelector(".mn"); return d && d.dataset.state === "none"; }, null, { timeout: 45000 }).catch(() => null);
    const n = await none.page.evaluate(() => { const d = document.querySelector(".mn"), e = d.querySelector(".mn-line"), r = e.getBoundingClientRect(); return { state: d.dataset.state, day: d.querySelector(".mn-day").textContent, say: e.textContent, box: [r.left, r.right, r.top], size: parseFloat(getComputedStyle(e).fontSize), aloud: d.querySelector("[role=status]").textContent }; });
    t(n.state === "none" && n.say === `The last full read of ${NAME} is from Dec 10.` && n.aloud === n.say && n.day === NAME + "\u2019s day", "a card seven sessions old tells no story and says why: " + JSON.stringify(n));
    t(n.size >= 20 && n.box[0] >= 23 && n.box[1] <= 367 && n.box[2] > 60, "in words that are read, where words stand: " + JSON.stringify(n.box));
    for (const k of ["ArrowRight", " ", "ArrowUp", "Enter"]) await none.page.keyboard.press(k);
    await thumb(none.page, [["pointerdown", 300, 500], ["pointerup", 300, 500]]);
    t(!none.errors.length && (await none.page.evaluate(() => Boolean(document.querySelector(".mn")))), "nothing pressed there breaks it: " + none.errors.slice(0, 2).join(" "));
    await none.page.keyboard.press("Escape");
    t(await none.page.evaluate(() => !document.querySelector(".mn")), "and Escape closes it");
    await none.close();
    const gone = await open("phone", { patch, silent: true, hash: "#play", use: { ...FULL, card: { status: "absent", ticker: NAME, why: "not-covered" }, cardX: { status: "absent" } } });
    await gone.page.waitForFunction(() => document.querySelector(".mn"), null, { timeout: 45000 });
    await gone.page.waitForFunction(() => document.querySelector(".mn").dataset.state === "none", null, { timeout: 45000 }).catch(() => null);
    const why = await gone.page.textContent(".mn-line");
    t(why === "No stored card is held for this name.", "an address of a name without a card says so: " + why);
    await gone.page.keyboard.press("Escape");
    t(await gone.page.evaluate(() => ![...document.querySelectorAll("[data-minute]")].some((b) => b.getClientRects().length)), "and its page offers no story");
    await gone.close();
    return bad;
  },
  async fit({ patch = {}, few = false }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    for (const size of few ? ["phone"] : FITS || Object.keys(SIZES)) for (const [who, use] of [["full", FULL], ["thin", THIN], ["near", NEAR]].filter(([k]) => k === "full" || (k === "near" ? size === "phone" || size === "desk" : !few && size !== "wide" && size !== "side"))) {
      const w = await open(size, { patch, use });
      await loaded(w.page); await press(w.page, use === FULL ? WHOLE : null);
      await fits(w.page, size, await w.page.evaluate(() => window.FlowsUI.minute.state().ids), t, who);
      t(!w.errors.length, `${who} ${size}: no error: ` + w.errors.slice(0, 2).join(" "));
      await w.close();
    }
    return bad;
  },
  async words({ patch = {}, few = false }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    for (const size of few ? ["phone"] : ["phone", "desk"]) {
      const w = await open(size, { patch, reduced: true });
      await loaded(w.page); await press(w.page);
      for (const [i, id] of IDS.entries()) {
        await seek(w.page, i);
        await w.page.waitForTimeout(150);
        const aloud = (await w.page.textContent(".mn [role=status]")).trim(), runs = (await measureText(w.page, { scrollSteps: 0, within: ".mn" })).filter((r) => !aloud.startsWith(String(r.text).trim().slice(0, 24))), low = runs.filter((r) => r.ratio < r.need);
        t(runs.length > 6, `${size} ${id}: its words are measured (${runs.length})`);
        t(!low.length, `${size} ${id}: a word over the light is hard to read: ${low.slice(0, 3).map((r) => r.text + " " + r.ratio.toFixed(2)).join(", ")}`);
      }
      await w.close();
    }
    return bad;
  },
  async cost({ patch = {} }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, w = await open("desk", { patch }), cdp = await w.page.context().newCDPSession(w.page), KEYS = ["ScriptDuration", "RecalcStyleDuration", "LayoutDuration"];
    await cdp.send("Performance.enable", { timeDomain: "threadTicks" });
    const now = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((q) => [q.name, 1000 * q.value]));
    const spent = async (n, work) => { const a = await now(); await work(); const b = await now(), own = Object.fromEntries(KEYS.map((k) => [k, (b[k] - a[k]) / n])); return { ...own, all: (b.TaskDuration - a.TaskDuration) / n }; };
    await loaded(w.page); await installClock(w.page); await press(w.page);
    const ref = await spent(12, () => w.page.evaluate(async () => { for (let k = 0; k < 12; k++) { let s = 0; for (let i = 1; i < 120000; i++) s += Math.exp(-i / 9e4) * Math.log(i); window.__ref = s; await new Promise((q) => setTimeout(q, 0)); } }));
    const turns = [], frames = [];
    for (let i = 0; i < IDS.length - 1; i++) {
      turns.push(await spent(1, () => w.page.keyboard.press("ArrowRight")));
      frames.push(await spent(30, () => w.page.evaluate(async () => { for (let k = 0; k < 30; k++) { window.__vc.advance(40, 40); await new Promise((q) => setTimeout(q, 0)); } })));
    }
    await seek(w.page, at("odds"));
    const read = await spent(24, () => w.page.evaluate(async () => { const d = document.querySelector(".mn"), g = window.FlowsUI.minute.held(); for (let i = 0; i < 24; i++) { d.dispatchEvent(new PointerEvent("pointermove", { clientX: g.pic.x + g.pic.w * (0.4 + 0.012 * i), clientY: g.pic.y + g.pic.h * (0.2 + 0.02 * i), pointerType: "mouse", bubbles: true })); await new Promise((q) => setTimeout(q, 0)); } }));
    const most = (list) => Math.max(...list.map((q) => q.all)), unit = Math.max(0.8, ref.all);
    if (process.env.PLAY_LOG) console.log("cost, ms of the main thread:", JSON.stringify({ ref, read, frame: most(frames), turns: turns.map((q) => ["all", ...KEYS].map((k) => Math.round(q[k] * 10) / 10)) }));
    t(read.all < 4 * unit, `a reading under a moving pointer costs ${read.all.toFixed(1)} ms against ${unit.toFixed(1)}`);
    t(most(frames) < 2 * unit, `a frame of the busiest change costs ${most(frames).toFixed(1)} ms against ${unit.toFixed(1)}`);
    t(most(turns) < 60 * unit, `a turn costs ${most(turns).toFixed(1)} ms against ${unit.toFixed(1)}`);
    await w.close();
    return bad;
  },
  async list({ patch = null, few = false }) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    for (const size of few ? ["phone"] : ["phone", "desk"]) {
      const w = await list(size, { patch });
      const spot = await w.page.evaluate(() => { const b = document.querySelector(".bd-play"), r = b.getBoundingClientRect(), hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2), near = [...document.querySelectorAll("#bdTools > *, #bdLede, #bdTabs, .bd-lists > *")].filter((e) => !e.contains(b) && e.getClientRects().length).filter((e) => { const q = e.getBoundingClientRect(); return Math.min(q.right, r.right) - Math.max(q.left, r.left) > 0.5 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 0.5; }).length; return { on: r.width > 20 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, hit: Boolean(hit && hit.closest(".bd-play")), near, h: r.height, label: b.getAttribute("aria-label") }; });
      t(spot.on && spot.hit && !spot.near && spot.label === "Play my list" && (size !== "phone" || spot.h >= 44), `${size}: the control stands beside the list it plays: ` + JSON.stringify(spot));
      await w.page.evaluate(() => window.FlowsUI.defer("minute", { when: "now" }).then(() => { window.FlowsUI.minute.accept(true); }));
      const before = w.sent.length;
      await w.page.click(".bd-play");
      await shown(w.page);
      const ids = await w.page.evaluate(() => window.FlowsUI.minute.state().ids);
      const names = [], rows = await w.page.evaluate(() => { let own = null; document.dispatchEvent(new CustomEvent("bd:hold", { detail: (q) => { own = window.FlowsUI.boardsModel.pick(q.model, "watch", { names: q.names }).map((r) => [r.t, r.z, r.chg]); } })); return own; });
      for (let i = 0; i < ids.length; i++) { await seek(w.page, i, 6000); const g = await said(w.page); names.push(new URL(g.href, "https://x").searchParams.get("t")); const own = rows.find((r) => r[0] === names[i]); t(own && g.fig === F.pct(own[2], 2, true) && !/undefined|NaN|null/.test(JSON.stringify(g)), `${size}: ${names[i]} says its own move: ${g.fig}`); }
      t(ids.length >= 3 && ids.every((x) => x === "one") && names.every((n) => OWN.includes(n)), `${size}: one picture a name of the list: ${names}`);
      const order = names.map((n) => rows.find((r) => r[0] === n)).map((r) => (r[1] === null ? -1 : Math.abs(r[1])));
      t(order.every((v, i) => !i || order[i - 1] >= v), `${size}: the most moved first: ${order.map((v) => v.toFixed(2))}`);
      await fits(w.page, size, ids, t, "list");
      const since = w.sent.slice(before).filter((u) => /\/api\//.test(u)), many = w.sent.filter((u) => OWN.filter((n) => u.includes(n)).length > 1);
      t(!many.length && since.every((u) => !OWN.some((n) => u.includes(n))), `${size}: no request carries a name of the list: ${many.concat(since.filter((u) => OWN.some((n) => u.includes(n)))).slice(0, 2)}`);
      t((await w.page.evaluate(() => location.pathname + location.search)) === "/flows/watch/", `${size}: and no address does`);
      t(!w.errors.length, `${size}: no error: ` + w.errors.slice(0, 2).join(" "));
      await w.page.keyboard.press("Escape");
      t(await w.page.evaluate(() => !document.querySelector(".mn") && document.activeElement.classList.contains("bd-play")), `${size}: closing gives the focus back`);
      if (!few) { await w.page.click('#bdTabs [data-view="long"]'); await w.page.waitForTimeout(200); t(await w.page.evaluate(() => !document.querySelector(".bd-play")), `${size}: a board that is no list has no such control`); }
      await w.done();
    }
    return bad;
  },
};

try {
  {
    const count = (html) => (html.match(/data-minute/g) || []).length, defer = (html) => (html.match(/data-defer="minute"/g) || []).length;
    assert.equal(count(PAGES.tickerPage({ username: "t", design: true })), 1, "one control on a name's page"); checks++;
    assert.equal(count(PAGES.tickerPage({ username: "t" })) + defer(PAGES.tickerPage({ username: "t" })), 0, "and nothing of it on the old design"); checks++;
    assert.equal(defer(PAGES.watchPage({ username: "t" })), 7, "the Watchlist can load the same player"); checks++;
  }
  assert.deepEqual(Object.values(SHARE).flat().sort(), Object.keys(STEPS).sort(), "every step belongs to one part"); checks++;
  const names = ONLY || (PLANT ? [] : PART ? SHARE[PART] : Object.keys(STEPS)), found = {};
  const lanes = async (n, work) => { await Promise.all(Array.from({ length: n }, async () => { while (work.length) await work.shift()(); })); };
  await lanes(2, names.map((n) => async () => { const t0 = Date.now(); found[n] = await tidy(() => STEPS[n]({})).catch((e) => ["it ran to its end: " + String(e.message).split("\n").slice(0, 2).join(" ") + ", " + (String(e.stack).match(/flows-play-render\.mjs:\d+/g) || ["nowhere here"]).join(" from ")]); if (process.env.PLAY_LOG) console.log(n, Math.round((Date.now() - t0) / 1000) + " s", found[n].length ? found[n].slice(0, 12) : "ok"); }));
  const wrong = Object.fromEntries(names.filter((n) => found[n].length).map((n) => [n, found[n]]));
  assert.deepEqual(wrong, {}, "the story of a name and of a list");
  const M = "flows-minute.js", A = "flows-play-art.js", S = "flows-play.js", B = "flows-minute-boot.js";
  const PLANTS = ONLY ? [] : [
    ["a paused picture that goes deaf when the window changes", "finger", { [M]: [["    S.light.draw(1e6, false);\n    S.moving = false;\n  }\n  let sized", "    S.light.draw(1e6, false);\n  }\n  let sized"]] }],
    ["a paused story whose next picture is not drawn", "pausing", { [M]: [["if (S.paused && !S.seeks) { still(); settle(); return; }", ""]] }],
    ["a figure counted twice", "pausing", { [M]: [["S.said = S.counted = true;", "S.said = true; S.base = S.t;"]] }],
    ["words that stay a finger\u2019s after the window changed", "pausing", { [M]: [["if (S.eyed) { S.eyed = S.held = false; clearTimeout(S.eyeAt); }\n    unread();\n    frame();", "frame();\n    S.laid = false; S.seats = null;"]] }],
    ["arrows that read the odds behind the text", "pausing", { [M]: [["|| !told() || S.text) return;", "|| !told()) return;"]] }],
    ["figures a window away from their words", "pausing", { "flows-play.css": [["@media (min-width: 700px) { .mn-text-r { max-width: 760px; } }", ""], ["  .mn-text-r { max-width: 1040px; padding: 18px 0; }\n", ""]] }],
    ["a text control that needs two presses", "pausing", { [M]: [["S.level = 0; S.text = false;", "S.level = 0;"]] }],
    ["an address that is not heard while it plays", "pausing", { [M]: [["if (told() && Number.isInteger(at)) go(at - 1); return;", "return;"]] }],
    ["a second finger that turns the page", "pausing", { [M]: [["|| (S.press && e.pointerType === \"touch\" && S.press.id !== e.pointerId)) return;", ") return;"], ["if (!p || p.id !== e.pointerId) return;", "if (!p) return;"]] }],
    ["keys that break a story not yet there", "bare", { [M]: [["|| !told() || S.text) return;", ") return;"], ["    if (!told()) return;\n", ""]] }],
    ["names waited for as long as the page itself waits", "bare", { [M]: [["UI.asset ? soon(UI.asset.load(), LATE_MS) : null", "UI.asset ? UI.asset.load().catch(() => null) : null"]] }],
    ["a control on a page without a card", "bare", { "flows-lux-name.css": [[":is(.ft-hero.is-silent, .ft-glance[data-lite]) .ft-play { display: none; }", ".ft-play.is-never { display: none; }"]] }],
    ["an old card told as today\u2019s", "bare", { [S]: [["expected: UI.freshness.market().expected, ", ""]] }],
    ["the day's story told on a name's page", "opening", { [B]: [["kind && now.play ? now.play.story(kind) : undefined", "undefined"]] }],
    ["the story loaded with the page", "opening", { [B]: [["const asks = /^#play", "UI.defer(\"minute\", { when: \"now\" }); const asks = /^#play"]] }],
    ["no control on a phone", "control", { "flows-lux-name.css": [["grid-area: l; place-self: center;", "grid-area: l; display: none;"]] }],
    ["the control on the name", "control", { "flows-lux-name.css": [["grid-area: l; place-self: center;", "grid-area: t; place-self: center;"]] }],
    ["dealers on an axis of their own", "axis", { [A]: [["const Y = (v) => y + (a.hi - v) / (a.hi - a.lo) * h, V =", "const Y = (v) => y + (a.hi - v) / (a.hi - a.lo) * h * (sc.id === \"dealers\" ? 0.98 : 1), V ="]] }],
    ["strikes beyond the axis drawn on its edge", "axis", { [A]: [["const yy = q.lane === \"hi\" ? up : q.lane === \"lo\" ? under : Y(q.k)", "const yy = q.lane === \"hi\" ? y + 4 : q.lane === \"lo\" ? y + h - 4 : Y(q.k)"]] }],
    ["one in twenty marked beside its place", "axis", { [A]: [["line(\"y\" + key, x1 - arm, Y(v), x1 + arm, Y(v)", "line(\"y\" + key, x1 - arm, Y(v) + 3, x1 + arm, Y(v) + 3"]] }],
    ["the pointer reads the other side", "finger", { [A]: [["(got.up ? q >= v : q <= v)", "(got.up ? q <= v : q >= v)"]] }],
    ["a reading that stays", "finger", { [M]: [["if (S.sc && S.sc.figure) fill(S.sc);", ""]] }],
    ["resting labels under the reading", "finger", { "flows-play.css": [[".mn[data-laid=\"1\"] .mn-tag[data-rest] { opacity: 0; transition: none; }", ""]] }],
    ["a paused story that reads only once", "finger", { [M]: [["(!S.moving || S.t - S.beatAt > S.until * 1000)", "(S.t - S.beatAt > S.until * 1000)"]] }],
    ["arrows that read nothing aloud", "finger", { [M]: [["lay(at[0], at[1], true); }", "lay(at[0], at[1]); }"]] }],
    ["a pointer that does not hold the time", "playing", { [M]: [["S.eyed = true; S.held = true;", "S.eyed = true;"]] }],
    ["a hidden tab that goes on", "playing", { [M]: [["const onSee = () => { S.hidden = document.hidden;", "const onSee = () => { S.hidden = false;"]] }],
    ["an address that opens only once", "still", { [B]: [["if (kind) addEventListener(\"hashchange\"", "if (!kind) addEventListener(\"hashchange\""]] }],
    ["odds that are silent in the text", "still", { [M]: [["sc.rows ? h(\"span\"", "false ? h(\"span\""]] }],
    ["a module opened behind the story", "leaving", { [M]: [["&& here(a.href)) {", "&& false) {"]] }],
    ["a player that waits behind a script that never comes", "late", { [B]: [["when: \"now\", free: true", "when: \"now\""]] }],
    ["odds waited for without an end", "late", { [S]: [["const left = Math.max(300, LATE_MS - (performance.now() - t1))", "const left = 1e6"]] }],
    ["words of the walls on each other", "fit", { [A]: [["k.box[0] < box[1] + 8 && box[0] < k.box[1] + 8)) continue;", "false)) continue;"]] }],
    ["a mark lost on the way", "fit", { [M]: [["S.fil.push(f);", "if (n % 40 || !m) S.fil.push(f);"]] }],
    ["the list's names in a request", "list", { [S]: [["async function readList() {", "async function readList() { fetch(\"/api/flows/events?names=\" + heldList().names.join());"]] }],
    ["a list in the page's order", "list", { "flows-play-model.js": [["size(b) - size(a) || Math.abs(b.chg) - Math.abs(a.chg) || (a.t < b.t ? -1 : 1)", "(a.t < b.t ? -1 : 1)"]] }],
  ].filter(([title], i) => (!PLANT || PLANT.test(title)) && (!PART || i % 2 === PART - 3));
  const file = (f) => ["assets/js/", "assets/css/", "assets/css/pages/"].map((d) => path.join(ROOT, d, f)).find((p) => fs.existsSync(p));
  for (const [name, , patch] of PLANTS) for (const [f, edits] of Object.entries(patch)) for (const [from] of edits) assert.equal(fs.readFileSync(file(f), "utf8").split(from).length, 2, `the planted build "${name}" no longer applies to ${f}: ${from}`);
  const alive = [];
  await lanes(2, PLANTS.map(([name, step, patch]) => async () => { const got = await tidy(() => STEPS[step]({ patch, few: true })).catch((e) => [String(e.message)]); if (!got.length) alive.push(name); if (process.env.PLAY_LOG) console.log("planted:", name, got.length ? "caught, " + got[0].slice(0, 140) : "PASSED"); }));
  assert.deepEqual(alive, [], "planted wrong builds that passed");
  console.log(`\u2713 flows-play-render: ${checks} assertions \u2014 a name's day and a list's play in the player of the day, on one price axis, read under a finger, at five sizes, ${PLANTS.length} planted wrong builds caught`);
} finally {
  await browser.close();
}
void DAY;
