import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { launch } from "./lib/browser.mjs";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { T, cardJudge, dayBody, judgedDay, nameHeads, newsBody, newsRow, pastRow } from "./lib/judge-day.mjs";
import * as FX from "./lib/moves-fixture.mjs";
import { build, openPage } from "./lib/bench-world.mjs";
import { LIVE_NOW, luxHomeWorld, openLuxHome } from "./lib/lux-home-world.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PART = (() => { const m = /^--part=(\d+)\/(\d+)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : [0, 1]; })();
const ONLY = process.env.JUDGE_ONLY ? new RegExp(process.env.JUDGE_ONLY) : null, PLANT = new RegExp(process.env.JUDGE_PLANT || "."), SHOTS = process.env.JUDGE_SHOTS || null;
let checks = 0, killed = 0;
const plain = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const ok = (value, why) => { checks++; assert.ok(value, why); };
const eq = (a, b, why) => { checks++; assert.deepEqual(plain(a), plain(b), why); };
const near = (a, b, e, why) => { checks++; assert.ok(Number.isFinite(a) && Math.abs(a - b) <= e, `${why}: ${a} against ${b}`); };
assert.ok(PART[1] >= 1 && PART[0] >= 0 && PART[0] < PART[1], "the part is i/n with i from 1 to n");

const MIN = 60000, MINUS = "\u2212";
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const two = (n) => String(n).padStart(2, "0"), trt = (iso) => { const d = new Date(T(iso) + 180 * MIN); return two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()); };
const half = (v, dp) => { const s = 10 ** dp, x = Math.abs(v) * s, r = Math.floor(x + 0.5 + 1e-9) / s; return r.toFixed(dp); };
const pct = (v, dp = 1) => (v < 0 ? MINUS : "+") + half(v * 100, dp) + "%";
const own = (x) => Math.expm1(x);
const EVIL = 'Corvane <img src=x onerror="document.title=1"> \u202eadds a line', SAFE = 'Corvane <img src=x onerror="document.title=1"> adds a line';

const browser = await launch();
const SIZE = { desk: [1440, 900], wide: [2560, 1440], tablet: [1024, 768], phone: [390, 844] };
async function open(size, { html, url, now, api, patch = [], hold = null }) {
  const [width, height] = SIZE[size], touch = size === "phone", ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: "reduce" }), page = await ctx.newPage(), errors = [], asked = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url()), json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "X-Server-Now": String(now) }, body: JSON.stringify(body) });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname), cut = patch.filter(([file]) => u.pathname.endsWith("/" + file));
      asked.push(path.basename(u.pathname));
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (!cut.length) return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
      let src = fs.readFileSync(f, "utf8");
      for (const [, from, to] of cut) { assert.equal(src.split(from).length, 2, "a planted build changes one place: " + from.slice(0, 70)); src = src.replace(from, () => to); }
      return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
    }
    if (u.pathname.startsWith("/api/rt/")) return json({ error: { code: "rt_off" } }, 404);
    if (u.pathname.startsWith("/flows/logo")) return route.fulfill({ status: 404, body: "" });
    if (!u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    const r = u.pathname.replace("/api/flows/", "");
    asked.push(r + u.search);
    if (hold && hold.test(r)) await new Promise(() => {});
    const got = api(r, u.searchParams);
    return got && got.status ? json(got.body, got.status) : json(got === undefined || got === null ? { status: "pending" } : got.body);
  });
  await page.clock.install({ time: new Date(now) });
  await page.goto("https://example.test" + url, { waitUntil: "load" });
  return { page, errors, asked, close: () => ctx.close() };
}
const settle = async (page, sel, n = 10) => { if (sel) await page.waitForFunction((q) => document.querySelector(q), sel, { timeout: 60000 }); for (let i = 0; i < n; i++) { await page.clock.runFor(200); await page.waitForTimeout(30); } };
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + ".png") }); } };

const TICKER = "SYN001", NOW = T("2026-08-25T18:00:00Z"), BELL = T("2026-08-25T13:30:00Z"), DRIFT = (m) => 0.00001 * m;
const RISE = (m) => (m < 50 ? 0.0185 : 0.0185 + 0.0253 * Math.min(1, (m - 50) / 30) - 0.0018 * Math.min(1, Math.max(0, (m - 180) / 40)));
const HEADS = [
  { at: T("2026-08-25T14:19:00Z"), text: "Corvane wins a $900 million order &amp; adds a site https://t.co/xyz", kind: "deal", level: "major", names: [TICKER], told: 2 },
  { at: T("2026-08-25T16:30:00Z"), text: "Corvane opens a second plant", kind: "product", level: "real", names: [TICKER] },
  { at: T("2026-08-24T20:30:00Z"), text: "Corvane names a chair", kind: "people", level: "minor", names: [TICKER] },
];
const nameDay = (o = {}) => judgedDay({ now: NOW, names: { [TICKER]: { prev: 5000, beta: 1.2, r2: 0.3, usual: 0.02, own: RISE } }, market: DRIFT, headlines: HEADS, ...o });
const PAST = [
  pastRow({ at: T("2026-08-20T15:05:00Z"), day: "2026-08-20", text: "Corvane raises its outlook", kind: "results", level: 3, line: { state: "after", share: 0.71, before: 0.004, after: 0.0101, near: 0.006, day: 0.0142, from: T("2026-08-20T15:05:00Z"), asOf: T("2026-08-20T20:00:00Z"), by: T("2026-08-20T15:10:00Z"), step: 5, basis: "market" } }),
  pastRow({ at: T("2026-08-12T11:00:00Z"), day: "2026-08-12", text: "Corvane to speak at a forum", kind: "other", level: 1 }),
];
const TICKER_HTML = (on = true) => PAGES.storyShell(PAGES.designShell(PAGES.tickerPage({ username: "test", scenes: true, privateLens: true, research: true, design: true, bars: true }), true), on);
const EMIT = nightlyEmit();
const rd = (key) => { const f = path.join(EMIT, "-" + key + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const nameApi = ({ judge, heads = undefined }) => (r, q) => {
  if (r === "card") { const card = rd("card-" + q.get("t")); return { body: judge === undefined ? card : { ...card, judge } }; }
  if (r === "card-x" || r === "hist") return { body: rd(r + "-" + q.get("t")) };
  if (r === "headlines") return heads === undefined ? { status: 404, body: { error: { code: "headlines_off" } } } : heads;
  if (["universe", "roster", "focus", "meta", "regime", "events"].includes(r)) return { body: rd(r) };
  if (r === "bars") return { status: 502, body: { error: { code: "chain_upstream" } } };
  return null;
};
const nameWorld = (o = {}) => { const day = o.day || nameDay(o.of); return { day, judge: o.judge === undefined ? cardJudge(day, TICKER, NOW) : o.judge, heads: o.heads === undefined ? { body: nameHeads(day, TICKER, NOW, o.past || PAST) } : o.heads }; };
async function openName(size, w, patch = [], html = TICKER_HTML(), hash = "") {
  const p = await open(size, { html, url: "/flows/ticker/?t=" + TICKER + hash, now: w.now || NOW, api: nameApi(w), patch });
  await settle(p.page, "#ftDock .ft-dock-b", 6);
  return p;
}
const dock = (page) => page.evaluate(() => [...document.querySelectorAll("#ftDock .ft-dock-b")].map((b) => [b.dataset.mod, b.textContent.trim()]));
const seats = (page) => page.evaluate(() => [...document.querySelectorAll("#ftDock .ft-dock-b")].filter((b) => b.getClientRects().length && b.firstChild && b.firstChild.nodeType === 3).map((b) => { const r = document.createRange(); r.selectNode(b.firstChild); return Math.round(r.getBoundingClientRect().top * 100) / 100; }));
async function openSheet(p) { await p.page.evaluate(() => document.querySelector('.ft-dock-b[data-mod="m-news"]').click()); await settle(p.page, "#m-news .hl-say", 12); }

const readSheet = (page) => page.evaluate(() => {
  const m = document.querySelector("#m-news"), svg = m.querySelector(".hl-plot svg"), box = (e) => e.getBoundingClientRect(), shown = (e) => Boolean(e) && e.getClientRects().length > 0, num = (d) => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((x) => Number(x[0])), pairs = (d) => { const n = num(d), out = []; for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]); return out; };
  const texts = svg ? [...svg.querySelectorAll("text")].map((t) => ({ said: t.textContent, x: Number(t.getAttribute("x")), y: Number(t.getAttribute("y")), cls: t.getAttribute("class"), box: (({ left, right, top, bottom }) => [left, right, top, bottom])(box(t)) })) : [];
  const beam = svg ? [...svg.querySelectorAll("path")].filter((p) => p.getAttribute("fill") === "none" && Number(p.getAttribute("stroke-width")) === 1.8) : [];
  return {
    hues: Object.fromEntries(["up", "down", "white"].map((k) => [k, FlowsUI.lux.hot(k)])), say: m.querySelector(".hl-say").textContent, bare: m.querySelector(".hl-b").hasAttribute("data-bare"), plot: shown(m.querySelector(".hl-plot")), texts,
    before: svg && svg.querySelector(".lx-split-b") ? pairs(svg.querySelector(".lx-split-b").getAttribute("d")) : null, after: beam.length ? pairs(beam[0].getAttribute("d")) : null, tone: beam.length ? beam[0].getAttribute("stroke") : null,
    mark: svg && svg.querySelector(".hl-at") ? num(svg.querySelector(".hl-at").getAttribute("d"))[0] : null, dot: svg ? [...svg.querySelectorAll('circle[r="3"]')].map((c) => [Number(c.getAttribute("cx")), Number(c.getAttribute("cy"))])[0] || null : null, cone: svg && svg.querySelector(".hl-usual") ? [...svg.querySelectorAll(".hl-edge")].map((p) => pairs(p.getAttribute("d"))) : null, facts: [...m.querySelectorAll(".hl-f .lx-fact-k")].map((k) => [k.textContent, k.nextElementSibling.textContent, k.nextElementSibling.dataset.tone || null]), key: shown(m.querySelector(".hl-key")) ? m.querySelector(".hl-key").textContent : null, link: Boolean(svg && svg.querySelector(".hl-gap")),
    groups: [...m.querySelectorAll(".hl-g")].map((g) => g.textContent),
    rows: [...m.querySelectorAll(".hl-i")].map((r) => ({ tag: r.tagName, on: r.getAttribute("aria-pressed"), time: r.querySelector(".hl-t").textContent, h: r.querySelector(".hl-h").textContent, kind: r.querySelector(".hl-kd") ? r.querySelector(".hl-kd").textContent : null, said: shown(r.querySelector(".hl-s")) ? r.querySelector(".hl-s").textContent : null, class: r.closest("li").dataset.class, tall: box(r).height })),
    none: m.querySelector(".ls-none") ? m.querySelector(".ls-none").textContent : null, images: m.querySelectorAll("img").length, wide: document.documentElement.scrollWidth - innerWidth,
    cut: [...m.querySelectorAll(".hl-h, .hl-s, .hl-kd, .hl-say, .hl-key")].filter((e) => shown(e) && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline")).map((e) => e.textContent.slice(0, 40)),
  };
});

function ruler(S) {
  const hours = S.texts.filter((t) => /^\d\d:00$/.test(t.said)).map((t) => [T("2026-08-25T" + two((Number(t.said.slice(0, 2)) + 21) % 24) + ":00:00Z"), t.x]), levels = S.texts.filter((t) => /^(?:0|[+\u2212]\d+(?:\.\d+)?%)$/.test(t.said) && t.x > Math.max(...hours.map((q) => q[1])) && !/lx-tx-1/.test(t.cls)).map((t) => [t.said === "0" ? 0 : Number(t.said.replace(MINUS, "-").replace("%", "")) / 100, t.y - 4]);
  const line = (list) => { const [a, b] = [list[0], list[list.length - 1]], k = (b[1] - a[1]) / (b[0] - a[0]); return (v) => a[1] + k * (v - a[0]); };
  return { hours: hours.length, levels: levels.length, x: line(hours), y: line(levels) };
}

function sheetRules(S, day, { size, on = 0 } = {}) {
  const by = [HEADS[1], HEADS[0], HEADS[2]], x = by[on], m0 = (x.at - BELL) / MIN, reads = day.at, last = (reads[reads.length - 1] - BELL) / MIN;
  const path1 = reads.map((t) => [(t - BELL) / MIN, RISE((t - BELL) / MIN)]);
  const R = ruler(S);
  ok(R.hours >= 2 && R.levels >= 2, "the picture carries its own hours and levels: " + R.hours + " and " + R.levels);
  eq(S.rows.slice(0, 3).map((r) => [r.time, r.class, r.tag]), by.map((h) => [trt(new Date(h.at).toISOString()) + (h === HEADS[2] ? "Aug 24" : ""), h.level, "BUTTON"]), "the day's headlines stand newest first, each at its own Turkish time, and one told on another day says the day");
  eq(S.rows.slice(0, 3).map((r) => r.h), ["Corvane opens a second plant", "Corvane wins a $900 million order & adds a site", "Corvane names a chair"], "each in its own words, without its link");
  eq(S.rows.slice(0, 3).map((r) => r.kind), ["Product", "Deal, told twice", "People"], "with what it is and how often it was told");
  eq(S.rows.slice(0, 3).map((r) => r.on), by.map((h, i) => String(i === on)), "one of them is chosen");
  const first = path1[0], close = path1[path1.length - 1][1], prior = m0 < first[0] ? null : path1.filter((q) => q[0] <= m0).pop()[1], b = m0 < 0 ? 0 : own(prior), a = own(close) - (m0 < 0 ? 0 : 0), after = m0 < 0 ? own(close) : own(close - prior);
  const share = Math.round(100 * (close - prior) / close), said = on === 1 ? share + "% of the move came after it." : on === 0 ? pct(after) + " since, within its usual move." : pct(own(first[1])) + " on its own by " + trt(new Date(BELL + first[0] * MIN).toISOString()) + " TRT.";
  eq(S.say, said, "the sentence is the site's own measure");
  void a;
  near(S.mark, R.x(x.at < BELL ? BELL : x.at), 1.2, "the chosen headline stands at its minute on the picture's own hours");
  eq(S.tone, S.hues[on === 0 ? "white" : "up"], "what came after is lit in the colour of its way, and white where it stayed within the usual move");
  const node = S.after[0], level = R.y(b);
  near(node[1], m0 < 0 ? R.y(own(first[1])) : level, 1.6, "what came after starts where the last price before it stood, or at the first read of the day");
  ok(S.dot && Math.abs(S.dot[0] - S.mark) < 1.6 && Math.abs(S.dot[1] - level) < 1.6, "and its light stands there, a headline from before the bell at the last close: " + S.dot);
  const drawn = (S.before ? S.before.slice(0, -1) : []).concat(S.after.slice(1)), want = path1.filter((q) => q[0] !== Math.max(m0, first[0]));
  eq(drawn.length, want.length, "every stored read is drawn once");
  ok(drawn.every(([px, py], i) => Math.abs(px - R.x(BELL + want[i][0] * MIN)) < 1.2 && Math.abs(py - R.y(own(want[i][1]))) < 1.8), "each at its own minute and its own level, the market's part taken out");
  const caption = S.texts.filter((t) => t.y === 33 && /%$/.test(t.said)).map((t) => t.said), post = S.texts.filter((t) => (/lx-tx-1/.test(t.cls) && t.y === 11) || (/lx-tx-2/.test(t.cls) && t.y === 26)), west = Math.min(...post.map((t) => t.x)), broad = Math.max(58, ...post.map((t) => t.box[1] - t.box[0])), room = [west - 8 - R.x(BELL), R.x(BELL + last * MIN) - west - broad - 8], part = (w, word, v) => (w < 66 ? null : (w < 140 ? "" : word) + pct(v));
  eq(caption, [m0 < 0 ? null : part(room[0], "Before it", b), part(room[1], "After it", after)].filter(Boolean), "the two parts carry their figures, in words where there is room: " + room.map(Math.round).join(" and "));
  if (size !== "phone") eq(S.texts.filter((t) => /lx-tx-1/.test(t.cls) && /%$/.test(t.said)).map((t) => t.said), [pct(own(close), 2)], "the end of the line says where the name stands on its own");
  const lit = S.texts.filter((t) => /lx-tx-1/.test(t.cls) && !/%$/.test(t.said)).map((t) => t.said), when = S.texts.filter((t) => /lx-tx-2/.test(t.cls)).map((t) => t.said);
  eq([lit, when], [[["Product", "Deal", "People"][on]], [m0 < 0 ? "before the bell" : trt(new Date(x.at).toISOString()) + " TRT"]], "the chosen mark says what it is and when");
  for (let i = 0; i < S.texts.length; i++) for (let j = i + 1; j < S.texts.length; j++) { const [p, q] = [S.texts[i].box, S.texts[j].box]; ok(p[1] <= q[0] + 0.5 || q[1] <= p[0] + 0.5 || p[3] <= q[2] + 0.5 || q[3] <= p[2] + 0.5, `two labels of the picture touch: ${S.texts[i].said} and ${S.texts[j].said}`); }
  const usual = 0.02 * Math.sqrt(1 - 0.3), since = m0 < 0 ? 0 : path1.filter((q) => q[0] <= m0).pop()[0], minutesAt = (px) => (m0 < 0 ? 390 : Math.max(0, px - R.x(BELL + since * MIN)) * last / (R.x(BELL + last * MIN) - R.x(BELL))), edgeAt = (px, way) => (1 + b) * Math.exp(way * usual * Math.sqrt(minutesAt(px) / 390)) - 1;
  ok(S.cone && S.cone.length === 2 && S.cone.every((e) => Math.abs(e[0][0] - R.x(BELL + since * MIN)) < 1.6 && Math.abs(e[e.length - 1][0] - R.x(BELL + last * MIN)) < 1.6), "the usual move runs from the price the headline is measured from to the newest one, on both sides");
  ok(S.cone.every((e, k) => e.every(([px, py]) => Math.abs(py - R.y(edgeAt(px, k ? -1 : 1))) < 2)), "and is one usual move over the same length of time, or a whole usual day before the bell, either side of that price");
  const end = S.after[S.after.length - 1][1];
  eq(Math.abs(end - level) > Math.abs(S.cone[0][S.cone[0].length - 1][1] - level) + 0.5, on !== 0, "so a move larger than the name's usual one ends outside it, and a smaller one inside");
  eq(/within its usual move\.$/.test(S.say), on === 0, "and the sentence calls within its usual move what the picture draws inside");
  const whole = own(1.2 * DRIFT(last) + close);
  eq(S.facts, [["Day to " + trt(new Date(reads[reads.length - 1]).toISOString()), pct(whole, 2), "up"], ["Market\u2019s part", pct((1 + Math.round(whole * 1e4) / 1e4) / (1 + Math.round(own(close) * 1e4) / 1e4) - 1, 2), null], ["On its own", pct(own(close), 2), "up"], ["Its usual day", "\u00b1" + half(own(usual) * 100, 1) + "%", null]], "the day, the market's part and the name's own part stand beside the picture and multiply out, with its usual day");
  eq(S.key, "Its move since Aug 24\u2019s close, the market\u2019s part taken out." + (m0 < 0 ? " The band is its usual day." : " The cone is its usual move over the same time."), "and the caption says from which close and what the shape is");
  if (R.x(BELL + first[0] * MIN) - R.x(BELL) > 7) ok(S.link, "the way from the last close to the first read is drawn as a gap");
  ok(S.wide <= 0 && !S.cut.length, "nothing is cut and the page does not move sideways: " + S.cut.join(" | "));
}

const NAME = {
  async full(patch, sizes = ["desk", "phone", "wide", "tablet"]) {
    for (const size of sizes) {
      const w = nameWorld(), p = await openName(size, w, patch);
      eq((await dock(p.page)).slice(0, 2), [["m-ideas", "Ideas"], ["m-news", "Headlines" + (size === "phone" ? "3" : "3")]], size + ": Headlines stands second in the dock with the day's count");
      if (size === "desk" || size === "wide") { const at = await seats(p.page); ok(at.length > 5 && Math.max(...at) - Math.min(...at) < 0.1, size + ": the word with a count stands on the line of the others: " + at.join(" ")); }
      ok(!p.asked.some((a) => /^headlines/.test(a)), "and reads none of the name's thirty days until it is opened");
      await openSheet(p);
      let S = await readSheet(p.page);
      await shot(p.page, "name-" + size);
      sheetRules(S, w.day, { size, on: 1 });
      eq(S.groups, ["Aug 25", "Before that"], "the days before stand under the day");
      eq(S.rows.slice(3).map((r) => [r.tag, r.time, r.h, r.said]), [["DIV", "Aug 20", "Corvane raises its outlook", "71% of the move came after it."], ["DIV", "Aug 12", "Corvane to speak at a forum", null]], "each with its day and the line that was kept for it");
      if (size === "phone") ok(S.rows.slice(0, 3).every((r) => r.tall >= 44), "a finger can choose a headline");
      if (size !== "desk") { eq(p.errors, [], size + ": no error"); await p.close(); continue; }
      for (const on of [0, 2]) {
        await p.page.locator("#m-news button.hl-i").nth(on).click();
        await settle(p.page, null, 3);
        S = await readSheet(p.page);
        sheetRules(S, w.day, { size, on });
        eq(await p.page.evaluate((i) => { const b = document.querySelector(`#m-news button.hl-i[data-i="${i}"]`); b.focus(); b.click(); return document.activeElement.dataset.i; }, on), String(on), "the keyboard stays on the headline that was chosen, without a moment off it");
        ok(/\d\d:\d\d TRT\. /.test(await p.page.evaluate(() => [...document.querySelectorAll('[aria-live="polite"], [role="status"]')].map((e) => e.textContent).join(" "))), "and a screen reader hears what it is, when and what came after");
      }
      const box = await p.page.evaluate(() => (({ left, top, width, height }) => ({ left, top, width, height }))(document.querySelector("#m-news .hl-plot svg").getBoundingClientRect())), R = ruler(S), t = T("2026-08-25T16:00:00Z");
      await p.page.mouse.move(box.left + R.x(t), box.top + box.height / 2);
      await settle(p.page, null, 1);
      const heard = (await readSheet(p.page)).say, m = /^(\d\d:\d\d) TRT: (\S+) on its own\.$/.exec(heard);
      ok(m && m[1] === "19:00", "the pointer reads the price at its own minute: " + heard);
      near(Number(m[2].replace(MINUS, "-").replace("%", "")), 100 * own(RISE(150)), 0.011, "and the level the name had there on its own");
      await p.page.mouse.move(5, 5);
      await settle(p.page, null, 1);
      eq((await readSheet(p.page)).say, S.say, "and gives the sentence back when it leaves");
      const keys = async (list) => { for (const k of list) await p.page.keyboard.press(k); await settle(p.page, null, 1); return p.page.evaluate(() => [document.querySelector("#m-news .hl-say").textContent, document.querySelectorAll(".ft-sheet").length, [...document.querySelectorAll('[aria-live="polite"], [role="status"]')].map((e) => e.textContent).join(" ")]); }, level = (m) => pct(own(RISE(m)), 2) + " on its own.";
      await p.page.locator("#m-news .hl-plot svg").focus();
      const far = await keys(["ArrowLeft"]), back = await keys(["ArrowLeft", "Shift+ArrowLeft"]), start = await keys(["Home", "ArrowLeft"]), end = await keys(["End"]), out = await keys(["Escape"]);
      eq([far[0], back[0], start[0], end[0]], ["21:00 TRT: " + level(270), "20:05 TRT: " + level(215), "16:35 TRT: " + level(5), far[0]], "the arrow keys start at the last read, walk the same reads, one or ten at a time, and stop at the ends");
      ok(start[2].includes(start[0]), "each is read out");
      eq(out.slice(0, 2), [S.say, 1], "Escape gives the sentence back first, and the sheet stays");
      await p.page.mouse.click(box.left + R.x(HEADS[0].at) + 6, box.top + box.height / 2);
      await settle(p.page, null, 2);
      eq((await readSheet(p.page)).rows.slice(0, 3).map((r) => r.on), ["false", "true", "false"], "a mark in the picture chooses its headline");
      eq(p.errors, [], "no error");
      await p.close();
    }
  },
  async link(patch) {
    const p = await openName("desk", nameWorld(), patch, TICKER_HTML(), "#m-news"), seat = () => p.page.evaluate(() => [Boolean(document.querySelector(".ft-sheet #m-news")), document.querySelectorAll(".ft-sheet").length, document.activeElement.dataset.mod || null]);
    await settle(p.page, "#m-news .hl-say", 12);
    eq((await seat()).slice(0, 2), [true, 1], "a link to a name's headlines opens them in place");
    eq((await readSheet(p.page)).say, Math.round(100 * (RISE(270) - RISE(45)) / RISE(270)) + "% of the move came after it.", "with the measure in sight");
    const w = nameWorld(), third = w.day.view.stories.find((x) => x.h.includes("second plant")).id, q = await openName("desk", w, patch, TICKER_HTML(), "#m-news=" + encodeURIComponent(third));
    await settle(q.page, "#m-news .hl-say", 12);
    const Q = await readSheet(q.page);
    eq([Q.rows.map((r) => r.on).slice(0, 3), Q.say, q.errors], [["true", "false", "false"], pct(own(RISE(270) - RISE(180))) + " since, within its usual move.", []], "a story's own link opens that headline, also after the thirty days have come");
    await q.close();
    await p.page.keyboard.press("Escape");
    await settle(p.page, null, 2);
    eq((await seat()).slice(1), [0, "m-news"], "Escape gives the page back, with the keyboard on the button that opens them");
    eq(p.errors, [], "no error");
    await p.close();
    const bare = await openName("desk", { judge: undefined }, patch, TICKER_HTML(false), "#m-news");
    eq([await bare.page.evaluate(() => [document.querySelectorAll(".ft-sheet").length, Boolean(document.querySelector("#ftDock .ft-dock-b"))]), bare.errors], [[0, true], []], "and for a reader without the judge the same address is the name's page");
    await bare.close();
  },
  async closed(patch) {
    const bare = await openName("desk", { judge: undefined }, patch, TICKER_HTML(false)), was = await dock(bare.page), html = await bare.page.evaluate(() => document.querySelector("#ftDock").outerHTML);
    ok(!was.some(([id]) => id === "m-news") && !bare.asked.some((a) => /headlines|flows-story/.test(a)), "a reader without the judge has no Headlines, no request and no file for it");
    await bare.close();
    const declared = await openName("desk", { judge: undefined }, patch);
    eq(await declared.page.evaluate(() => document.querySelector("#ftDock").outerHTML), html, "a card with no judged block gives the dock it always had");
    ok(!declared.asked.some((a) => /headlines|flows-story/.test(a)), "and asks for nothing");
    eq([bare.errors, declared.errors], [[], []], "no error");
    await declared.close();
  },
  async empty(patch) {
    const quiet = judgedDay({ now: NOW, names: { [TICKER]: { prev: 100, beta: 1, usual: 0.02, own: () => 0.03 } }, headlines: [{ at: NOW - 60 * MIN, text: "Lunaro sells a unit", kind: "deal", level: "real", names: ["SYN002"] }], knows: ["SYN002"] });
    const p = await openName("desk", nameWorld({ day: quiet, heads: { body: { ...nameHeads(quiet, TICKER, NOW, []), heads: [] } } }), patch);
    await openSheet(p);
    const S = await readSheet(p.page);
    eq([S.say, S.rows.length, S.none], ["No headline from Aug 24\u2019s close to 21:00 TRT names it.", 0, "No earlier headline is stored for it."], "a name nothing names says so, and of the days before only what the store can say");
    ok(!S.plot || S.texts.length > 0, "its path may stand, but nothing is marked on it");
    ok(!/because|why|explain/i.test(await p.page.evaluate(() => document.querySelector("#m-news").innerText)), "and nobody guesses a cause");
    eq(p.errors, [], "no error");
    await p.close();
    const doubt = judgedDay({ now: NOW, names: { [TICKER]: { prev: 100, beta: 1, usual: 0.02, own: () => 0.03 } }, headlines: [{ at: NOW - 60 * MIN, text: "Corvane or Corvane Foods sells a unit", kind: "deal", level: "real", names: [], unsure: [TICKER] }] });
    const d = await openName("desk", nameWorld({ day: doubt, heads: { body: { ...nameHeads(doubt, TICKER, NOW, []), heads: [] } } }), patch);
    await openSheet(d);
    eq([cardJudge(doubt, TICKER, NOW).none, (await readSheet(d.page)).say], [null, "No headline of the session is matched to it."], "a name a headline may be about is not said to be named by none");
    eq(d.errors, [], "no error");
    await d.close();
  },
  async late(patch) {
    for (const [name, block, past] of [["stale", { status: "stale", session: "2026-08-25", asOf: new Date(NOW - 90 * MIN).toISOString(), moved: null, none: null, heads: [], path: null }, PAST], ["pending", { status: "pending", session: null, asOf: null, moved: null, none: null, heads: [], path: null }, []], ["aged", { ...cardJudge(nameDay(), TICKER, NOW), asOf: new Date(NOW - 61 * MIN).toISOString() }, PAST]]) {
      const p = await openName("desk", { judge: block, heads: { body: { ...nameHeads(nameDay(), TICKER, NOW, past), judge: block, heads: nameHeads(nameDay({ headlines: [] }), TICKER, NOW, past).heads } } }, patch);
      eq((await dock(p.page))[1][1], "Headlines", name + ": the dock counts nothing it cannot stand by");
      await openSheet(p);
      const S = await readSheet(p.page);
      eq([S.say, S.plot, S.rows.length, S.groups, S.none], [name === "pending" ? "The day\u2019s headlines are not judged yet." : "No fresh reading of the day\u2019s headlines.", false, past.length, past.length ? ["Thirty days"] : [], past.length ? null : "No headline is stored for it."], name + ": the day's marks leave the page and what was kept stays");
      eq(p.errors, [], "no error");
      await p.close();
    }
  },
  async unmeasured(patch) {
    const dawn = T("2026-08-25T09:30:00Z"), told = [{ at: T("2026-08-25T08:40:00Z"), text: "Corvane names a chair", kind: "people", level: "real", names: [TICKER] }], both = (m) => 0.018 * ((m >= 40) + (m >= 50) + (m >= 60));
    const early = nameDay({ now: dawn, headlines: told }), split = nameDay({ headlines: [HEADS[0]], names: { [TICKER]: { prev: 5000, beta: 1.2, r2: 0.3, usual: 0.02, own: both } } }), key = (page) => page.evaluate(() => { const k = document.querySelector("#m-news .hl-key"); return k.getClientRects().length ? k.textContent : null; });
    for (const [name, w, want] of [
      ["before the day's first price", { now: dawn, judge: cardJudge(early, TICKER, dawn), heads: { body: nameHeads(early, TICKER, dawn, PAST) } }, ["People, 11:40 TRT. Not measured yet.", false, null]],
      ["with the move on both sides of the headline", nameWorld({ day: split }), ["Deal, 17:19 TRT. The move came on both sides of it.", true, "Its move since Aug 24\u2019s close, the market\u2019s part taken out."]],
    ]) for (const size of ["desk", "phone"]) {
      const p = await openName(size, w, patch);
      await openSheet(p);
      const S = await readSheet(p.page);
      await shot(p.page, (w.now ? "dawn-" : "both-") + size);
      eq([S.say, S.plot, await key(p.page)], want, name + ", " + size + ": the sheet says why it gives no figure, and draws only what is stored");
      ok(S.rows[0].said === null && !S.cone && S.wide <= 0 && !S.cut.length, "with no figure beside the headline and no usual move drawn around it");
      if (S.plot) near(S.dot[1], ruler(S).y(own(0.018)), 1.6, "its light stands at the last price before the headline");
      eq(p.errors, [], "no error");
      await p.close();
    }
  },
  async text(patch) {
    const day = nameDay({ headlines: [{ ...HEADS[0], text: EVIL }] }), p = await openName("desk", nameWorld({ day, past: [pastRow({ at: T("2026-08-12T11:00:00Z"), day: "2026-08-12", text: EVIL })] }), patch);
    await openSheet(p);
    const S = await readSheet(p.page);
    ok(S.rows.length === 2 && S.rows.every((r) => r.h === SAFE) && S.images === 0 && (await p.page.title()) !== "1", "a headline is text wherever it is shown");
    eq(p.errors, [], "no error");
    await p.close();
    const down = await openName("desk", { ...nameWorld(), heads: { status: 503, body: { error: { code: "store_unreadable" } } } }, patch);
    await openSheet(down);
    const D = await readSheet(down.page);
    eq([D.rows.length, D.groups, D.none], [3, ["Aug 25"], null], "with the thirty days unreadable the card's own block still stands, and nothing is said of the rest");
    await down.close();
  },
  async lite(patch) {
    const w = nameWorld(), u = rd("universe"), i = u.t.indexOf(TICKER), at = (k) => (Array.isArray(u[k]) && typeof u[k][i] === "number" ? u[k][i] : null), card = { v: 1, ticker: TICKER, status: "ok", lite: true, depth: "universe", sessionDate: u.sessionDate, generatedAt: u.generatedAt, sector: "Technology", n: u.t.length, rank: 3, u: { px: 5000, chg: 0.01, iv30: 0.31, iv30p: 0.32, rv20: 0.28, mcap: at("mcap") }, pct: {}, why: "not-covered", gate: null };
    for (const size of ["desk", "phone"]) for (const hash of ["", "#m-news"]) {
      const p = await open(size, { html: TICKER_HTML(), url: "/flows/ticker/?t=" + TICKER + hash, now: NOW, patch, api: (r, q) => (r === "card" ? { body: { ...card, judge: w.judge } } : r === "card-x" || r === "hist" ? { body: { status: "absent" } } : nameApi(w)(r, q)) });
      await p.page.waitForFunction(() => document.querySelector('#ftDock .ft-dock-b[data-mod="m-news"]'), null, { timeout: 8000 }).catch(() => {});
      await settle(p.page, null, 6);
      eq([await dock(p.page), await p.page.evaluate(() => document.querySelectorAll("#ftDock a").length)], [[["m-news", "Headlines3"]], 0], size + ": a name with no stored card has its headlines in the dock, and no page of modules is offered");
      if (!hash) await openSheet(p);
      await settle(p.page, "#m-news .hl-say", 12);
      const S = await readSheet(p.page);
      await shot(p.page, "lite-" + size);
      eq([S.say, S.rows.length, S.plot], [Math.round(100 * (RISE(270) - RISE(45)) / RISE(270)) + "% of the move came after it.", 5, true], size + (hash ? ": and the link of a story opens it there" : ": with the measure, the picture and the days before"));
      eq(await p.page.evaluate(() => [...document.querySelectorAll(".ft-sheet *")].filter((e) => !e.childElementCount && e.textContent.trim() === "Headlines" && e.getBoundingClientRect().height > 4).length), 1, size + ": the sheet is named once, by its tab");
      ok(S.wide <= 0 && !S.cut.length && !p.errors.length, "and the page holds: " + p.errors.join(" | "));
      await p.close();
    }
    const none = await open("desk", { html: TICKER_HTML(), url: "/flows/ticker/?t=" + TICKER, now: NOW, patch, api: (r, q) => (r === "card" ? { body: card } : r === "card-x" || r === "hist" ? { body: { status: "absent" } } : nameApi(w)(r, q)) });
    await settle(none.page, "#ftHero", 12);
    eq([await dock(none.page), none.asked.filter((a) => /headlines|flows-story/.test(a)), none.errors], [[], [], []], "and without a judged block its page is the one it was");
    await none.close();
  },
  async many(patch) {
    const eight = Array.from({ length: 8 }, (_, k) => ({ at: T("2026-08-25T14:16:00Z") + (k ? 40 + k * 20 : 0) * MIN, text: ["Corvane wins a $900 million order", "Corvane names a chair", "Corvane opens a second plant", "Corvane to speak at a forum", "Corvane sells its canteen", "Corvane hires a cook", "Corvane repaints a wall", "Corvane moves a desk"][k], kind: k ? "other" : "deal", level: k ? "real" : "major", names: [TICKER] }));
    const day = nameDay({ headlines: eight }), first = Math.round(100 * (RISE(270) - RISE(45)) / RISE(270)) + "% of the move came after it.";
    for (const [name, heads, rows] of [["before the whole list has come", { status: 503, body: { error: { code: "store_unreadable" } } }, 6], ["with the whole list", undefined, 8]]) {
      const p = await openName("desk", nameWorld({ day, past: [], ...(heads ? { heads } : {}) }), patch);
      eq((await dock(p.page))[1], ["m-news", "Headlines8"], name + ": the dock counts every headline of the day");
      await openSheet(p);
      const S = await readSheet(p.page), on = S.rows.findIndex((r) => r.on === "true");
      eq([S.rows.length, on, S.rows[on].h, S.say], [rows, rows - 1, eight[0].text, first], name + ": the headline before the move is among them and is the one chosen");
      eq(p.errors, [], "no error");
      await p.close();
    }
  },
  async half(patch) {
    const now = T("2026-11-27T17:30:00Z"), day = judgedDay({ now, names: { [TICKER]: { prev: 5000, beta: 1.2, r2: 0.3, usual: 0.02, own: RISE } }, market: DRIFT, headlines: [{ ...HEADS[0], at: T("2026-11-27T15:16:00Z") }] });
    const p = await openName("desk", { ...nameWorld({ day }), now, judge: cardJudge(day, TICKER, now), heads: { body: nameHeads(day, TICKER, now, []) } }, patch);
    await openSheet(p);
    const S = await readSheet(p.page), box = await p.page.evaluate(() => Number(document.querySelector("#m-news .hl-plot svg").viewBox.baseVal.width)), run = S.after[S.after.length - 1][0];
    near(run / (box - 46), 180 / 210, 0.01, "a session of three and a half hours is drawn as long as it is");
    eq(p.errors, [], "no error");
    await p.close();
  },
};

const NIGHT_NOW = T("2026-10-16T21:40:00Z"), WORDS = { BIGUP: 0.094, BIGDN: -0.081 };
const nightDay = (o = {}) => judgedDay({ now: NIGHT_NOW, names: { BIGUP: { prev: 5000, beta: 1, usual: 0.02, own: (m) => (m < 101 ? 0.021 : Math.log(1 + WORDS.BIGUP)) }, BIGDN: { prev: 80, beta: 1, usual: 0.03, own: () => Math.log(1 + WORDS.BIGDN) } }, headlines: [{ at: T("2026-10-16T15:08:00Z"), text: "Corvane wins a $900 million order", kind: "deal", level: "major", names: ["BIGUP"] }], knows: ["FLAT", "REACT0", "SPY"], ...o });
const MOVES_HTML = (on = true) => PAGES.storyShell(PAGES.designShell(PAGES.movesPage({ username: "test" }), true), on);
async function openMoves(size, t, { judge, bare = false, html = MOVES_HTML(), session = null }, patch = []) {
  const body = FX.universe(FX.names(200));
  if (session) body.sessionDate = session;
  const p = await open(size, { html, url: "/flows/moves/#t=" + t, now: NIGHT_NOW, patch, api: (r, q) => r === "universe" ? { body } : r === "card" ? { body: { ...(bare ? (bare === true ? { status: "absent" } : bare) : FX.CARD(q.get("t"))), ...(judge === undefined ? {} : { judge: q.get("t") === t ? judge : cardJudge(nightDay(), q.get("t"), NIGHT_NOW) }) } } : null });
  await settle(p.page, "#mv[data-ready]", 8);
  if (size === "phone") { await p.page.evaluate((k) => [...document.querySelectorAll(".mv-names .lx-tr")].find((r) => r.querySelector("b") && r.querySelector("b").textContent === k).querySelector(".lx-go").click(), t); await settle(p.page, null, 6); }
  return p;
}
const readDrill = (page) => page.evaluate(() => {
  const d = document.getElementById("mvDetail"), t = d.querySelector(".hl"), box = (e) => e.getBoundingClientRect(), shown = (e) => Boolean(e) && e.getClientRects().length > 0, kvs = d.querySelector(".mv-kvs");
  return { html: d.innerHTML, name: document.getElementById("mvCardT").textContent, none: d.querySelector(".hl-none") ? d.querySelector(".hl-none").textContent : null, told: t ? { href: t.getAttribute("href"), tall: box(t).height, k: t.querySelector(".hl-k").innerText.replace(/\s+/g, " ").trim(), h: t.querySelector(".hl-h").textContent, s: t.querySelector(".hl-s") ? t.querySelector(".hl-s").textContent : null, pic: shown(t.querySelector(".hl-p svg")), strokes: t.querySelectorAll(".hl-p svg path").length } : null, inside: [t, kvs].filter(shown).every((e) => box(e).bottom <= box(d).bottom + 1) || matchMedia("(max-width: 899px)").matches, facts: shown(kvs), wide: document.documentElement.scrollWidth - innerWidth };
});
const MOVES = {
  async told(patch, sizes = ["desk", "tablet", "phone", "wide"]) {
    const day = nightDay(), judge = cardJudge(day, "BIGUP", NIGHT_NOW), share = Math.round(100 * (Math.log(1.094) - 0.021) / Math.log(1.094));
    for (const size of sizes) {
      const p = await openMoves(size, "BIGUP", { judge }, patch), S = await readDrill(p.page);
      await shot(p.page, "moves-" + size);
      eq([S.name, S.told && S.told.k, S.told && S.told.h, S.told && S.told.s], ["BIGUP", "Deal 18:08 TRT", "Corvane wins a $900 million order", share + "% of the move came after it."], size + ": the drill reads the move beside its headline");
      ok(size === "tablet" ? !S.told.pic : S.told.pic && S.told.strokes >= 2, size + (size === "tablet" ? ": in words alone where there is no room" : ": with its own small picture"));
      ok(S.facts && S.inside && S.wide <= 0, size + ": and the card's own figures keep their place");
      eq([S.told.href, S.told.tall >= (size === "phone" ? 44 : 24)], ["/flows/ticker/?t=BIGUP#m-news=" + encodeURIComponent(day.view.stories[0].id), true], size + ": the whole of it leads to the name's headlines");
      eq(p.errors, [], size + ": no error");
      await p.close();
    }
  },
  async quiet(patch) {
    const day = nightDay();
    for (const [name, t, o, want] of [
      ["a name past its implied day that nothing names", "BIGDN", { judge: cardJudge(day, "BIGDN", NIGHT_NOW) }, { none: "No headline from Oct 15\u2019s close to 00:40 TRT on Oct 17 names it.", told: null }],
      ["a name inside its implied day", "FLAT", { judge: cardJudge(day, "FLAT", NIGHT_NOW) }, { none: null, told: null }],
      ["a name in its earnings reaction", "REACT0", { judge: cardJudge(day, "REACT0", NIGHT_NOW) }, { none: null, told: null }],
      ["a judge that did not read the whole day", "BIGDN", { judge: cardJudge(nightDay({ left: 3 }), "BIGDN", NIGHT_NOW) }, { none: null, told: null }],
      ["a stale judge", "BIGUP", { judge: { ...cardJudge(day, "BIGUP", NIGHT_NOW), status: "stale" } }, { none: null, told: null }],
      ["a judge of another session", "BIGUP", { judge: { ...cardJudge(day, "BIGUP", NIGHT_NOW), session: "2026-10-15" } }, { none: null, told: null }],
    ]) {
      const p = await openMoves("desk", t, o, patch), S = await readDrill(p.page);
      eq({ none: S.none, told: S.told }, want, name + ": " + (want.none ? "says so" : "says nothing"));
      eq(p.errors, [], "no error");
      await p.close();
    }
    const thin = await openMoves("desk", "BIGUP", { judge: cardJudge(day, "BIGUP", NIGHT_NOW), bare: true }, patch), T1 = await readDrill(thin.page);
    ok(T1.told && /came after it/.test(T1.told.s) && T1.told.href === null, "a name with no card of its own still has its headline, and no link to a sheet its page does not have");
    await thin.close();
    const lite = await openMoves("desk", "BIGUP", { judge: cardJudge(day, "BIGUP", NIGHT_NOW), bare: { status: "ok", lite: true } }, patch), T2 = await readDrill(lite.page);
    eq(T2.told && T2.told.href, "/flows/ticker/?t=BIGUP#m-news=" + encodeURIComponent(day.view.stories[0].id), "and one the site keeps a short card for leads to the sheet its page has");
    await lite.close();
    const plain = judgedDay({ now: NIGHT_NOW, names: { BIGDN: { prev: 80, beta: 1, usual: 0.03, own: () => Math.log(1 + WORDS.BIGDN) } }, headlines: [{ at: T("2026-10-16T15:08:00Z"), text: "Corvane wins a $900 million order", kind: "deal", level: "major", names: ["BIGUP"] }], knows: ["BIGUP"] });
    const mute = await openMoves("desk", "BIGUP", { judge: cardJudge(plain, "BIGUP", NIGHT_NOW) }, patch), T3 = await readDrill(mute.page);
    eq([T3.none, T3.told && [T3.told.h, T3.told.s, T3.told.pic]], [null, ["Corvane wins a $900 million order", null, false]], "a headline whose name has no stored price stands beside the move without a figure");
    await mute.close();
  },
  async closed(patch) {
    const off = await openMoves("desk", "BIGUP", { judge: undefined, html: MOVES_HTML(false) }, patch), A = await readDrill(off.page);
    ok(!off.asked.some((a) => /flows-story|headlines/.test(a)) && !A.told && !A.none, "a reader without the judge asks for nothing");
    await off.close();
    const on = await openMoves("desk", "BIGUP", { judge: undefined }, patch), B = await readDrill(on.page), shape = (html) => html.replace(/(?:id|href|fill|stroke|filter|clip-path)="[^"]*"/g, "");
    eq(shape(B.html), shape(A.html), "and a card with no judged block draws the drill it always drew");
    ok(!on.asked.some((a) => /flows-story|headlines/.test(a)), "without asking either");
    await on.close();
  },
};

const BENCH = build({ seed: 3 }), BENCH_NOW = BENCH.truth.now, BENCH_AT = (m) => new Date(BENCH.truth.open + m * MIN).toISOString();
const LARGE = [...BENCH.truth.live].filter(([t]) => BENCH.truth.name.has(t)).map(([t, q]) => [t, Math.abs(q.chg / (q.iv30p / Math.sqrt(252)))]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);
const marketBody = (o = {}) => ({ ...dayBody(judgedDay({
  now: BENCH_NOW, reads: BENCH_NOW - 5 * MIN,
  names: { [LARGE[0]]: { prev: 5000, beta: 1, usual: 0.02, own: (m) => (m < 66 ? 0.021 : 0.084) }, [LARGE[1]]: { prev: 5000, beta: 1, usual: 0.02, own: () => -0.02 } },
  headlines: [{ at: T(BENCH_AT(63)), text: EVIL, kind: "deal", level: "major", names: [LARGE[0]] }, { at: BENCH_NOW - 2 * MIN, text: "Lunaro sells a unit", kind: "deal", level: "real", names: [LARGE[1]] }, { at: T(BENCH_AT(120)), text: "Ovrane names a chair", kind: "people", level: "real", names: [LARGE[2]] }], knows: [LARGE[2]],
}), BENCH_NOW), ...o });
async function openDays({ judge = "on", body = null, patch = [] } = {}) {
  const cut = {};
  for (const [file, from, to] of patch) (cut["/assets/js/" + file] = cut["/assets/js/" + file] || []).push([from, to]);
  const w = await openPage(browser, BENCH, "/flows/market/#view=flow", { env: { FLOWS_JUDGE: judge }, over: body ? { headlines: body } : {}, patch: cut });
  await settle(w.page, "#mkDaysB .lx-tb .lx-tr", 8);
  const rows = await w.page.evaluate(() => [...document.querySelectorAll("#mkDaysB .lx-tb .lx-tr .lx-tk")].map((b) => b.textContent));
  return { ...w, rows, asked: () => w.page.asked.filter((p) => /flows-story|\/headlines/.test(p)) };
}
const openAll = async (w) => { await w.page.evaluate(() => document.querySelector("#mkDaysB .mk-more").click()); await settle(w.page, "dialog[open] .lx-tb .lx-tr", 8); };
const readAll = (page) => page.evaluate(() => { const d = document.querySelector("dialog[open]"), txt = (e) => e.textContent.trim(); return { head: [...d.querySelectorAll(".lx-th .lx-tc")].map((c) => [c.dataset.k, txt(c)]), rows: [...d.querySelectorAll(".lx-tb .lx-tr")].map((r) => ({ name: txt(r.querySelector(".lx-tk")), ...Object.fromEntries([...r.querySelectorAll(".lx-tc")].map((c) => [c.dataset.k, [txt(c), c.getAttribute("title"), c.dataset.tone || null]])) })), images: d.querySelectorAll(".mk-hl img").length, wide: document.documentElement.scrollWidth - innerWidth }; });
const MARKET = {
  async days(patch) {
    const w = await openDays({ body: marketBody(), patch });
    ok(w.rows.length > 3 && LARGE.every((t, i) => w.rows[i] === t) && !w.asked().length, "the list asks for nothing until it is opened whole: " + w.rows.join() + " | " + w.asked().join());
    await openAll(w);
    const S = await readAll(w.page), by = (t) => S.rows.find((r) => r.name === t);
    await shot(w.page, "market-days");
    eq(S.head.slice(-2), [["hl", "Headline"], ["ha", "After it"]], "opened whole, the list of large moves gains the headline and what came after it");
    eq(S.rows.slice(0, 3).map((r) => r.name), LARGE, "the largest moves stand first in the opened list");
    const [a, b, d] = LARGE.map((t) => by(t)), rest = S.rows.filter((r) => !LARGE.includes(r.name));
    eq([a.hl[0], a.ha[0], a.ha[2]], [SAFE, pct(own(0.084 - 0.021)), "up"], "a name with a headline carries its words and its own move after it");
    ok(a.hl[1].startsWith("Deal, " + trt(BENCH_AT(63)) + " TRT. ") && a.ha[1] === "75% of the move came after it." && S.images === 0, "with its kind, its time and the site's own line behind it, and never as markup: " + a.hl[1] + " | " + a.ha[1]);
    eq([b.hl[0], b.ha[0], b.ha[1]], ["Lunaro sells a unit", "\u2014", "Not measured yet."], "a headline the prices have not passed has a dash and its reason");
    eq([d.hl[0], d.ha[0], d.ha[1]], ["Ovrane names a chair", "\u2014", "The stored prices do not measure it."], "and one of a name with no stored prices has another reason");
    ok(rest.length > 5 && rest.every((r) => r.hl[0] === "" && r.ha[0] === ""), "a name nothing names is left blank");
    ok(S.wide <= 0 && !w.errors.length, "and the page holds: " + w.errors.join(" | "));
    await w.done();
  },
  async closed(patch) {
    const w = await openDays({ judge: "off", patch });
    await openAll(w);
    ok(!(await readAll(w.page)).head.some(([k]) => k === "hl") && !w.asked().length, "a reader without the judge has the list as it was, and no request is refused: " + w.asked().join());
    await w.done();
    for (const [body, why] of [[marketBody({ session: BENCH.truth.last }), "headlines of another session never stand beside this one's moves"], [marketBody({ status: "stale" }), "a judge that has fallen silent says nothing in the list"]]) {
      const old = await openDays({ body, patch });
      await openAll(old);
      const S = await readAll(old.page);
      ok(old.asked().length >= 1 && S.rows.length > 5 && !S.head.some(([k]) => k === "hl"), why);
      await old.done();
    }
  },
};

const HOME_HEADS = [
  { at: T("2026-08-24T14:27:00Z"), text: "Corvane wins a $900 million order", kind: "deal", level: "major", names: ["SYN001"], told: 3 },
  { at: T("2026-08-24T15:10:00Z"), text: "Lunaro cuts its outlook for the year", kind: "results", level: "major", names: ["SYN002"] },
  { at: T("2026-08-24T15:14:00Z"), text: EVIL, kind: "product", level: "real", names: ["SYN003"] },
  { at: T("2026-08-24T13:02:00Z"), text: "Factory orders rise for a third month", kind: "economy", level: "real", names: [] },
  { at: T("2026-08-24T12:40:00Z"), text: "Vestel to speak at a forum", kind: "other", level: "minor", names: ["SYN007"] },
  { at: T("2026-08-24T11:40:00Z"), text: "Brelic posts a schedule", kind: "other", level: "minor", names: ["SYN010"] },
  { at: T("2026-08-24T11:20:00Z"), text: "Ovrane says it is in talks", kind: "deal", level: null, names: ["SYN011"] },
];
const homeDay = (o = {}) => judgedDay({ now: LIVE_NOW, names: { SYN001: { prev: 5000, beta: 1, usual: 0.02, own: (m) => (m < 66 ? 0.021 : 0.06) }, SYN002: { prev: 5000, beta: 1, usual: 0.02, own: (m) => (m < 101 ? -0.031 : -0.032) } }, headlines: HOME_HEADS, knows: ["SYN003", "SYN007", "SYN010", "SYN011"], asOf: LIVE_NOW - 3 * MIN, left: 1, ...o });
const UNREAD = [newsRow({ at: T("2026-08-24T15:24:30Z"), text: "A headline that came a moment ago", names: [] }), newsRow({ at: T("2026-08-24T15:19:00Z"), text: "A headline the judge has not reached", names: [] })], HOME_ROWS = [...UNREAD, ...HOME_HEADS.map(newsRow)];
const homeNews = (judge) => (w) => { const rows = HOME_ROWS; w.night.news = { status: "ok", generatedAt: "2026-08-24T15:24:50.000Z", readAt: "2026-08-24T15:24:50.000Z", sessionDate: "2026-08-24", rows, ...(judge ? { judge } : {}) }; delete w.live.news; return w; };
const readTile = (page, at = "#hmNews") => page.evaluate((q) => {
  const host = document.querySelector(q), shown = (e) => Boolean(e) && e.getClientRects().length > 0, box = (e) => e.getBoundingClientRect(), t = (e) => (e ? e.textContent.trim() : null);
  return { meta: t(host.querySelector(".lx-meta")), html: (host.querySelector(".hx-nl") || host).innerHTML, images: host.querySelectorAll(".hx-n-h img").length, minor: t(host.querySelector(".hx-n-g")), rows: [...host.querySelectorAll(".hx-nl > li")].filter((li) => li.querySelector(".hx-n")).map((li) => ({ kind: li.dataset.kind, class: li.dataset.class || null, h: t(li.querySelector(".hx-n-h")), href: li.querySelector("a") ? li.querySelector("a").getAttribute("href") : null, word: t(li.querySelector(".hx-n-k")), when: li.querySelector("time") ? li.querySelector("time").dateTime : null, first: t(li.querySelector(".hx-n-lt")), said: t(li.querySelector(".hx-n-ls")), pic: li.querySelectorAll(".hx-n-p svg path").length, tall: box(li.querySelector(".hx-n")).height, cut: shown(li.querySelector(".hx-n-h")) && li.querySelector(".hx-n-h").scrollHeight > li.querySelector(".hx-n-h").clientHeight + 1 })) };
}, at);
async function openTile(judge, patch = [], o = {}) {
  const cut = {};
  for (const [file, from, to] of patch) (cut["/assets/js/" + file] = cut["/assets/js/" + file] || []).push([from, to]);
  HOME.world = HOME.world || luxHomeWorld();
  const day = o.day || null, w = await openLuxHome(browser, HOME.world, { viewport: { width: 1440, height: 900 }, patch: patch.length ? cut : null, tweak: (x) => { homeNews(judge)(x); if (day) { const whole = dayBody(day, LIVE_NOW); x.night.headlines = o.turned ? { ...whole, stories: [...whole.stories].reverse() } : whole; } return x; }, ...o.view });
  await settle(w.page, "#hmNewsB .hx-n", 8);
  return w;
}
const HOME = {
  async judged(patch) {
    const day = homeDay(), body = newsBody(day, HOME_ROWS, LIVE_NOW), w = await openTile(body.judge, patch, { day }), S = await readTile(w.page);
    await shot(w.page, "home-tile");
    const known = new Set(HOME_HEADS.map((x) => (x.text === EVIL ? SAFE : x.text)));
    ok(S.rows.length >= 2 && S.rows.length < 9 && S.meta === S.rows.length + " of 9", "the tile says how many of the day's stories it shows: " + S.meta);
    ok(S.rows.every((r, i) => !i || T(r.when) <= T(S.rows[i - 1].when)), "the newest stands on top");
    ok(S.rows.every((r) => r.class !== "minor"), "no minor headline takes a place while a story of weight has none");
    ok(S.rows.every((r) => !r.cut) && S.images === 0, "no headline is cut and none is markup");
    const deal = S.rows.find((r) => r.h.startsWith("Corvane wins"));
    const share = Math.round(100 * (0.06 - 0.021) / 0.06);
    ok(deal, "the day's first story by weight and age is in the tile: " + S.rows.map((r) => r.h).join(" | "));
    eq([deal.h.replace(/\s+/g, " "), deal.href, deal.first, deal.said], ["Corvane wins a $900 million order told 3 times", "/flows/ticker/?t=SYN001&s=signal&from=overview#m-news=" + encodeURIComponent(day.view.stories.find((x) => x.h.startsWith("Corvane wins")).id), "17:27 TRT", share + "% of the move came after it."], "it says how often it was told, opens its company's headlines, and carries when it was first told and the site's measure");
    ok(deal.pic >= 2, "with the day before it and the day after it drawn apart");
    for (const r of S.rows.filter((x) => x.kind === "story")) ok(known.has(r.h.replace(/\s+told (?:twice|\d+ times)$/, "").replace(/\s+/g, " ")), "every story shown is one the day holds: " + r.h);
    await w.page.locator("#hmNewsT button").first().click();
    await settle(w.page, "dialog[open] .hx-nl", 10);
    const all = await readTile(w.page, "dialog[open]");
    await shot(w.page, "home-sheet");
    eq([all.rows.length, new Set(all.rows.map((r) => r.h)).size, all.minor], [9, 9, "Minor, 2"], "opened, the whole day stands there once, the minor ones under their own word");
    const doubt = all.rows.findIndex((r) => r.h.startsWith("Ovrane says")), dim = (name) => w.page.evaluate((t) => { const e = [...document.querySelectorAll("dialog[open] .hx-n-h")].find((x) => x.textContent.startsWith(t)); return getComputedStyle(e).color; }, name);
    eq([doubt >= 0 && doubt < 7, all.rows[doubt].class, await dim("Ovrane says"), await dim("Brelic posts") === await dim("Factory orders")], [true, null, await dim("Factory orders"), false], "and a headline whose weight nobody knows is not filed under it, and stands as plain as the others");
    eq(all.rows.slice(-2).map((r) => r.class), ["minor", "minor"], "and last");
    const cut2 = all.rows.find((r) => r.h.startsWith("Lunaro"));
    eq([cut2.said, cut2.first], [pct(own(-0.001)) + " since, within its usual move.", "18:10 TRT"], "a headline that came after its move says what came since");
    eq(all.rows.filter((r) => r.kind === "unread").map((r) => [r.h, r.word, r.said]), UNREAD.map((r) => [r.headline, null, null]), "a headline nobody has read yet is shown plain, and stays when the whole day has come");
    ok(!/because|\bwhy\b|explain/i.test(await w.page.evaluate(() => document.querySelector("dialog[open]").innerText)), "and nobody guesses a cause");
    eq(w.errors, [], "no error");
    await w.context.close();
  },
  async opened(patch) {
    const day = homeDay(), w = await openTile(newsBody(day, HOME_ROWS, LIVE_NOW).judge, patch, { day, turned: true }), was = await readTile(w.page), told = (S) => S.rows.map((r) => r.h);
    await w.page.locator("#hmNewsT button").first().click();
    await settle(w.page, "dialog[open] .hx-nl", 10);
    const all = await readTile(w.page, "dialog[open]");
    eq([was.rows.length > 1 && was.rows.length < 9, all.rows.length], [true, 9], "the tile holds a part of the day and the sheet the whole of it");
    await w.page.keyboard.press("Escape");
    await settle(w.page, "#hmNewsB .hx-n", 10);
    const now = await readTile(w.page);
    ok(await w.page.evaluate(() => !document.querySelector("dialog[open]")), "the sheet is closed again");
    eq([told(now), now.meta], [told(was), was.meta], "and the tile keeps the stories Home chose, in whatever order the whole day came");
    eq(w.errors, [], "no error");
    await w.context.close();
  },
  async closed(patch) {
    const bare = await openTile(null, patch), was = await readTile(bare.page), whole = homeDay(), fine = newsBody(whole, HOME_ROWS, LIVE_NOW).judge;
    await bare.context.close();
    ok(was.rows.length > 2 && was.rows.every((r) => !r.said && !r.class && r.kind !== "story"), "without the judge the tile is the one it was");
    for (const [name, judge] of [["stale", { ...fine, status: "stale", stories: [], paths: null }], ["pending", { status: "pending", session: null, asOf: null, prices: null, stories: [], paths: null }], ["an hour old on an open page", { ...fine, asOf: new Date(LIVE_NOW - 61 * MIN).toISOString() }]]) {
      const w = await openTile(judge, patch), S = await readTile(w.page);
      eq([S.html, S.meta], [was.html, was.meta], name + ": the judge's marks leave the tile, and it is the one it was");
      await w.context.close();
    }
    const aged = structuredClone(fine);
    for (const x of aged.stories) if (x.line) x.line.asOf = new Date(LIVE_NOW - 46 * MIN).toISOString();
    const w = await openTile(aged, patch), S = await readTile(w.page);
    ok(S.rows.some((r) => r.kind === "story") && S.rows.every((r) => r.said === null), "a measure older than its prices should be leaves its headline standing alone");
    await w.context.close();
  },
};

const source = (file) => path.join(ROOT, "assets", file.endsWith(".css") ? "css" : "js", file);
const WORK = Object.entries({ NAME, MOVES, MARKET, HOME }).flatMap(([group, set]) => Object.entries(set).filter(([, f]) => typeof f === "function").map(([k, f]) => [group.toLowerCase() + " " + k, f.bind(set)]));
const PLANTS = [
  ["the sheet marks a headline at the wrong minute", NAME.full, [["flows-story.js", "const bell = ringsAt(S.block.session, path), from = (Date.parse(path.from) - bell) / MIN", "const bell = ringsAt(S.block.session, path), from = 0"]], ["desk"]],
  ["the count lifts its word above the others of the dock", NAME.full, [["flows-lux-name.css", "font: var(--lx-f-label); line-height: 1; }", "font: var(--lx-f-label); }"]], ["desk"]],
  ["the two figures are swapped", NAME.full, [["flows-story.js", '"Before it", m.before,', '"Before it", m.after,']], ["desk"]],
  ["the picture lights the part before", NAME.full, [["flows-story.js", "if (cut.before.length > 1) s(\"path\", { class: \"lx-split-b\", d: draw(cut.before) }, svg);", "if (cut.before.length > 1) s(\"path\", { class: \"lx-split-b\", d: draw(cut.after) }, svg);"]], ["desk"]],
  ["the cone does not widen with time", NAME.full, [["flows-story.js", "dawn ? SESSION : t - born", "dawn ? SESSION : last - born"]], ["desk"]],
  ["the cone is two usual moves", NAME.full, [["flows-story.js", "Math.log1p(path.usual / 10000) *", "2 * Math.log1p(path.usual / 10000) *"]], ["desk"]],
  ["a headline from before the bell is read against five minutes", NAME.full, [["flows-story.js", "dawn ? SESSION : t - born", "dawn ? 5 : t - born"]], ["desk"]],
  ["the cone starts at the headline and not at the price before it", NAME.full, [["flows-story.js", "dawn ? -from : cut.since", "dawn ? -from : cut.node[0]"]], ["desk"]],
  ["the day beside the picture is the name's own part", NAME.full, [["flows-story.js", "whole: whole / 10000, own", "whole: own / 10000, own"]], ["desk"]],
  ["the caption does not say which close", NAME.full, [["flows-story.js", 'S.path.close ? F.day(S.path.close) + "\\u2019s close" : "the last close"', '"the last close"']], ["desk"]],
  ["a story's link opens another headline", NAME.link, [["flows-ticker.js", "judge: card.judge, pick: storyAsked() }", "judge: card.judge }"]]],
  ["a name with no card has no headlines", NAME.lite, [["flows-ticker.js", 'STATE.card && STATE.card.lite ? (hasStory() ? [["m-news", "Headlines"]] : []) :', "STATE.card && STATE.card.lite ? [] :"]]],
  ["the sheet of a name with no card is named twice", NAME.lite, [["flows-lux-sheets.js", "!x.card.panels && fn !== skin", "!x.card.panels"]]],
  ["the dock counts the six it was sent", NAME.many, [["flows-ticker.js", "J.count ?? J.heads.length", "J.heads.length"]]],
  ["the chosen headline is kept by its place", NAME.many, [["flows-story.js", "S.heads.findIndex((x) => x.id === S.id)", "S.on === null ? -1 : S.on"]]],
  ["a half day is drawn as a whole one", NAME.half, [["flows-story.js", "path.span || SESSION", "SESSION"]]],
  ["the older headline keeps its link", NAME.full, [["flows-story.js", ".replace(/(?:\\s+(?:https?:\\/\\/|www\\.)\\S*)+$/i, \"\")", ""]], ["desk"]],
  ["times are not Turkish", NAME.full, [["flows-story.js", "clock = (iso) => F.time(iso, false)", "clock = (iso) => new Date(iso).toISOString().slice(11, 16)"]], ["desk"]],
  ["a headline told the day before passes for today's", NAME.full, [["flows-story.js", "live && F.trtDay(x.from) !== S.block.session ? h(\"span\", null, F.day(F.trtDay(x.from))) : null", "null"]], ["desk"]],
  ["a part that did not move is coloured", NAME.full, [["flows-lux.js", "line && line.state !== \"within\" ? toneOf(line.after) : \"flat\"", "line ? toneOf(line.after) : \"flat\""]], ["desk"]],
  ["choosing a headline loses the keyboard", NAME.full, [["flows-story.js", "if (b) b.focus({ preventScroll: true });", ""]], ["desk"]],
  ["Escape in the picture closes the sheet", NAME.full, [["flows-story.js", 'svg.dataset.esc = "first";', ""]], ["desk"]],
  ["the arrow keys start at the open", NAME.full, [["flows-story.js", '"End" || at === null ? n :', '"End" ? n : at === null ? 0 :']], ["desk"]],
  ["a link to the headlines opens every module instead", NAME.link, [["flows-ticker.js", "if (storyAsked() !== null && STATE.glance", "if (storyAsked() === undefined && STATE.glance"]]],
  ["none is said of a name a headline may be about", NAME.empty, [["flows-story.js", "No headline of the session is matched to it.", "None of today\\u2019s stored headlines names it."]]],
  ["a judge that fell silent is said not to have begun", NAME.late, [["flows-story.js", 'S.block && S.block.status !== "pending" ?', "false ?"]]],
  ["the dock counts an old block", NAME.late, [["flows-ticker.js", "UI.lux.judged(STATE.card.judge)", "STATE.card.judge"]]],
  ["a reader without the judge gets an empty Headlines", NAME.closed, [["flows-ticker.js", "const hasStory = () => ", "const hasStory = () => true || "]]],
  ["the sheet forgets that prices are stored", NAME.unmeasured, [["flows-story.js", "reasonOf(x, S.path, S.path ?", "reasonOf(x, null, S.path ?"]]],
  ["the usual move stands around a headline nothing measured", NAME.unmeasured, [["flows-story.js", "far = !m || level === null ? null : cone(last, m.after < 0 ? -1 : 1)", "far = level === null ? null : cone(last, m && m.after < 0 ? -1 : 1)"]]],
  ["a headline is put in as markup", NAME.text, [["flows-story.js", 'h("span", { class: "hl-h" }, tidy(x.h))', 'Object.assign(h("span", { class: "hl-h" }), { innerHTML: tidy(x.h) })']]],
  ["a headline turns its own words around", NAME.text, [["flows-story.js", "\\u200b-\\u200f\\u202a-\\u202e", "\\u200b-\\u200f"]]],
  ["the drill reads another session's headline", MOVES.quiet, [["flows-moves.js", "session: S.live ? S.live.session : S.day, past", "session: null, past"]]],
  ["the drill leads to a sheet that is not there", MOVES.quiet, [["flows-moves.js", 'href: e.state === "ok" || e.page ? ', "href: e ? "]]],
  ["the drill knows no page for a name without a full card", MOVES.quiet, [["flows-moves.js", "page: body.lite === true", "page: false"]]],
  ["a headline nothing measured is not said beside the move", MOVES.quiet, [["flows-story.js", "J.moved : J.heads.find((x) => heavy(x) && !x.line) || null", "J.moved : null"]]],
  ["the drill's link forgets the headline", MOVES.told, [["flows-story.js", 'o.href + "=" + encodeURIComponent(x.id)', "o.href"]], ["desk"]],
  ["the drill says none for a quiet name", MOVES.quiet, [["flows-moves.js", "past: Math.abs(x.m) > 1", "past: true"]]],
  ["the drill says none for a name that reported", MOVES.quiet, [["flows-moves.js", "report: REPORTED.includes(x.state)", "report: false"]]],
  ["a name with no card loses its headline", MOVES.quiet, [["flows-moves.js", 'page: body.lite === true, judge }', "page: body.lite === true }"]]],
  ["the story pushes the card's figures out at 1024", MOVES.told, [["flows-story.css", ".mv-detail:has(> .hl) > .mv-year.lx-plot { min-height: 44px; }", ".mv-detail:has(> .hl) > .mv-year.lx-plot { min-height: 180px; }"]], ["tablet"]],
  ["Market asks a reader who is refused", MARKET.closed, [["flows-market-flow.js", "if (told.asked || !document.querySelector('i[data-defer=\"story\"]')) return Promise.resolve(false);", "if (told.asked) return Promise.resolve(false);"]]],
  ["Market shows another session's headlines", MARKET.closed, [["flows-market-flow.js", " && told.day === seen ? [", " ? ["]]],
  ["a name nothing names gets a dash", MARKET.days, [["flows-market-flow.js", "if (!x) { if (n.firstChild) n.replaceChildren(); T.attr(n, \"title\", null); return; }", "if (!x) { T.put(n, null); return; }"]]],
  ["the tile keeps an old judge", HOME.closed, [["flows-lux-home.js", "J = body ? L.judged(body.judge) : null", "J = body && body.judge && body.judge.stories.length ? body.judge : null"]]],
  ["the tile shows a line past its prices", HOME.closed, [["flows-lux-home.js", "m = L.measured(j), path", "m = j.line, path"]]],
  ["a headline leads past itself", HOME.judged, [["flows-lux-home.js", '(j.names.includes(t) ? "#m-news=" + encodeURIComponent(j.id) : "")', '""']]],
  ["a minor headline is mixed with the others", HOME.judged, [["flows-lux-home.js", "return NW.all.filter(heavy).map(storyRow).concat(", "return NW.all.map(storyRow).concat("]]],
  ["a headline nobody could weigh is filed under Minor", HOME.judged, [["flows-lux-home.js", 'const heavy = (x) => x.j.class !== "minor";', 'const heavy = (x) => x.j.unread || x.j.class === "major" || x.j.class === "real";']]],
  ["the whole day drops what nobody has read", HOME.judged, [["flows-lux-home.js", "stories: J.stories.concat(plain), count", "count"]]],
  ["opening the whole day chooses the tile again", HOME.opened, [["flows-lux-home.js", "      const { all, count } = judgedPick(NW.judge, K.R.news && K.R.news.rows);\n      NW.all = all;\n      NW.count = count;\n", "      Object.assign(NW, judgedPick(NW.judge, K.R.news && K.R.news.rows));\n"]]],
  ["the count is the rows it was sent", HOME.judged, [["flows-lux-home.js", "count: (J.count || J.stories.length) + late.length", "count: all.length + 5"]]],
];

const rotten = PLANTS.flatMap(([name, , patch]) => patch.filter(([file, from]) => fs.readFileSync(source(file), "utf8").split(from).length !== 2).map(([file, from]) => `${name}: ${file}: ${from.slice(0, 80)}`));
eq(rotten, [], "every planted build still changes one place of the file it is planted in");
const mine = (i) => i % PART[1] === PART[0], bad = [];
const t0 = Date.now(), lap = (said) => console.log(`  ${said}, ${Math.round((Date.now() - t0) / 1000)} s`);
for (const [i, [name, run]] of WORK.entries()) {
  if (!mine(i) || (ONLY && !ONLY.test(name))) continue;
  try { await run([]); lap(`${name}: ${checks} checks`); } catch (e) { bad.push(name + ": " + e.message); lap("RED " + name + ": " + e.message); }
}
for (const [i, [name, run, patch, sizes]] of PLANTS.entries()) {
  if (!mine(i) || !PLANT.test(name)) continue;
  const held = checks;
  let caught = null;
  try { await run(patch, sizes); } catch (e) { caught = e; }
  checks = held;
  if (caught instanceof assert.AssertionError) { killed++; continue; }
  bad.push(caught ? `the planted build fails by a crash and not by a check: ${name}: ${caught.message}` : "the planted build passes: " + name);
  lap("RED " + bad[bad.length - 1]);
}
await browser.close();
assert.equal(bad.length, 0, bad.length + " failed:\n" + bad.join("\n\n"));
console.log(`\u2713 flows-judge-render${PART[1] > 1 ? " " + (PART[0] + 1) + "/" + PART[1] : ""}: ${checks} assertions and ${killed} planted wrong builds - the Headlines sheet of a name, the drill of Moves, Market's list opened whole and Home's tile, judged and not`);
