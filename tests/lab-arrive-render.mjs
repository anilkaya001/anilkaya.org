import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import vm from "node:vm";
import { COURSE_BY_ID, COURSE_TOPICS } from "../shared/course-seo.js";
import { launch } from "./lib/browser.mjs";
import { bootFilm, bootLight } from "./lib/film-boot.mjs";
import { slice } from "./lib/source-scan.mjs";

const ROOT = new URL("../", import.meta.url), HOST = "https://lab.test";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const read = (path) => readFileSync(new URL(path, ROOT)), text = (path) => read(path).toString("utf8");
let checks = 0;
const ok = (value, message) => { checks++; assert.ok(value, message); };
const same = (a, b, message) => { checks++; assert.deepEqual(a, b, message); };

const WORKER = text("worker.js");
const crawled = new Function("COURSE_TOPICS", slice(WORKER, "const escapeHTML", "function courseStructuredData") + slice(WORKER, "function courseFallback", "async function renderCourse") + "return { courseFallback, courseOverview };")(COURSE_TOPICS);
const addressed = (page, id) => [['<div class="course" id="course"><h1>Econometrics course</h1></div>', '<div class="course" id="course">' + crawled.courseFallback(COURSE_BY_ID[id]) + "</div>"], ['<div id="courseOverview"></div>', '<div id="courseOverview">' + crawled.courseOverview(COURSE_BY_ID[id]) + "</div>"]]
  .reduce((html, [from, to]) => { assert.equal(html.split(from).length, 2, "the course page has one place for " + from); return html.replace(from, () => to); }, page);
const stagesOf = (id) => JSON.parse(text(`assets/data/courses/${id}.json`)).modules.flatMap((module) => module.stages.map((stage) => ({ ...stage, home: `assets/data/courses/${id}/${module.id}.json` })));
const OLS = stagesOf("ols"), FIGURE = OLS.findIndex((stage) => stage.type === "interactive"), ASKED = OLS.findIndex((stage) => stage.type === "quiz");
const moved = () => { window.__shift = 0; new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__shift += entry.value; }).observe({ type: "layout-shift", buffered: true }); };
const jump = (page) => page.evaluate(() => Math.round(window.__shift * 1000) / 1000);

const browser = await launch();
async function open(path, { width = 1440, height = 900, touch = false, motion = true, edits = {}, hold = () => null, scripts = true, seed = null, swap = {} } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, reducedMotion: motion ? "no-preference" : "reduce", javaScriptEnabled: scripts });
  await context.addInitScript(moved);
  if (seed) await context.addInitScript(seed);
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== HOST) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' });
    const known = COURSE_TOPICS.find((topic) => topic.path === url.pathname), file = known ? "lab/course.html" : decodeURIComponent(url.pathname).replace(/^\//, "").replace(/\/$/, "/index.html"), held = hold(file);
    if (held === false) return route.abort();
    if (held) await held;
    if (!existsSync(new URL(file, ROOT))) return route.fulfill({ status: 404, contentType: "text/plain", body: "none" });
    let body = read(file);
    for (const [from, to] of edits[file] || []) { const now = body.toString("utf8"); assert.equal(now.split(from).length, 2, `the planted build no longer applies exactly once to ${file}: ${from}`); body = Buffer.from(now.replace(from, () => to)); }
    if (known) body = Buffer.from(addressed(body.toString("utf8"), known.id));
    if (swap[file]) body = Buffer.from(swap[file](body.toString("utf8")));
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] || "application/octet-stream", body });
  });
  await page.goto(HOST + path, { waitUntil: "commit" });
  return { page, errors, close: () => context.close() };
}
const gate = () => { let open; const shut = new Promise((resolve) => { open = resolve; }); return { shut, open }; };
const drawn = (page) => page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))));
const titled = () => { const h = document.querySelector("main h1"), r = document.createRange(); r.selectNodeContents(h); const b = r.getBoundingClientRect(); return [h.textContent, ...[b.left, b.top, b.width, b.height].map((v) => Math.round(v))]; };
const legible = () => { const out = [], walk = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const words = walk.currentNode.data.trim(), host = walk.currentNode.parentElement, r = host.getBoundingClientRect(); if (words && host.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && r.width && r.bottom > 0 && r.top < innerHeight) out.push(words); } return out; };
const waited = () => Math.round(document.querySelector(".course-loading").getClientRects()[0].bottom);

const ARRIVALS = [["ols", 1440, 900, false], ["foundations", 768, 1024, true], ["mle", 390, 844, true], ["coint", 320, 640, true], ["did", 2560, 1440, false]];
async function course(edits) {
  for (const [id, width, height, touch] of ARRIVALS) {
    const player = gate(), manifest = gate(), lesson = gate(), name = COURSE_BY_ID[id].name, where = `${id} at ${width}`;
    const { page, errors, close } = await open(COURSE_BY_ID[id].path, { edits, width, height, touch, hold: (file) => (/lab-course\.js$/.test(file) ? player.shut : /\/manifest\.json$/.test(file) ? manifest.shut : /courses\/[^/]+\/[^/]+\.json$/.test(file) ? lesson.shut : null) });
    try {
      await page.waitForSelector("main h1", { state: "attached" });
      await drawn(page);
      const first = await page.evaluate(titled);
      same([first[0], await page.evaluate(legible)], [name, [name]], `${where}: before the scripts are there the name of the course stands alone, not a page that is thrown away`);
      player.open();
      await page.locator('#course[aria-busy="true"]').waitFor({ state: "attached" });
      same([await page.evaluate(titled), await page.locator(".course-loading").textContent()], [first, ""], `${where}: the name stays where it is while the lessons come, and nothing talks of loading yet`);
      await page.waitForFunction(() => document.querySelector(".course-loading").textContent, null, { timeout: 5000 });
      const at = await page.evaluate(waited);
      same(await page.locator(".course-loading").innerText(), "Loading the lessons\u2026", `${where}: after a second the page says what it waits for`);
      manifest.open();
      await page.locator("#cNav .spine__mod").first().waitFor();
      ok(Math.abs(await page.evaluate(waited) - at) <= 1, `${where}: and says it in the same place once the spine is there, ${at} and ${await page.evaluate(waited)}`);
      same(await page.evaluate(titled), first, `${where}: the name does not move when the spine comes`);
      lesson.open();
      await page.waitForFunction(() => /\d/.test(document.querySelector("#cPos").textContent));
      same([await page.evaluate(titled), await page.locator(".course-loading").count()], [first, 0], `${where}: nor when the lesson comes`);
      ok(await jump(page) < 0.01, `${where}: and nothing else jumps, ${await jump(page)}`);
      same(errors, [], `${where}: a slow line raises no error`);
    } finally { await close(); }
  }
}
const settledIn = (page) => page.waitForFunction(() => /\d/.test((document.querySelector("#cPos") || {}).textContent || ""));
async function names(edits) {
  for (const { id, path } of COURSE_TOPICS) {
    const player = gate(), { page, close } = await open(path, { edits, width: 390, height: 844, touch: true, motion: false, hold: (file) => (/lab-course\.js$/.test(file) ? player.shut : null) });
    const boxes = async () => { const out = []; for (const width of [320, 344, 360, 390, 768]) { await page.setViewportSize({ width, height: 844 }); await drawn(page); out.push([width, ...await page.evaluate(titled)]); } return out; };
    try {
      await page.waitForSelector("main h1", { state: "attached" });
      const first = await boxes();
      player.open();
      await settledIn(page);
      same(await boxes(), first, `${id}: its name has one place on every phone, before the lessons and with them`);
    } finally { await close(); }
  }
}
async function bare(edits) {
  for (const [path, words, way] of [[COURSE_BY_ID.ols.path, ".course-fallback__meta", ".course-fallback .btn"], ["/lab/review/", "#reviewIntro", "#reviewFallback .btn"]]) {
    const lost = await open(path, { edits, hold: (file) => (/\.js$/.test(file) ? false : null) });
    try {
      await lost.page.waitForSelector("main h1", { state: "attached" });
      ok(await lost.page.locator(words).isHidden(), `${path}: a script on its way hides the page for readers without one`);
      await lost.page.locator(way).waitFor({ timeout: 8000 });
      ok(await lost.page.locator(words).isVisible(), `${path}: a script that never comes leaves a page that can be read`);
    } finally { await lost.close(); }
    const plain = await open(path, { edits, scripts: false });
    try { await plain.page.locator(way).waitFor({ timeout: 1800 }); ok(await plain.page.locator(words).isVisible(), `${path}: a reader without scripts has the words at once`); } finally { await plain.close(); }
  }
}

const LEARNT = `(() => { const day = new Date(Date.now() - 864e5 * 9).toISOString().slice(0, 10), owner = "anonymous", put = (key, value) => localStorage.setItem("iewt:" + key + ":v2:" + owner, JSON.stringify({ version: 2, owner, value })); put("progress", { ols: { done: ${JSON.stringify([...Array(20).keys()])} } }); })()`;
async function review(edits) {
  for (const [who, width, height, touch, seed] of [["a new reader", 1440, 900, false, null], ["a learner", 1440, 900, false, LEARNT], ["a new reader", 1280, 720, false, null], ["a learner", 390, 844, true, LEARNT]]) {
    const bank = gate(), where = `the review for ${who} at ${width}`;
    const { page, errors, close } = await open("/lab/review/", { edits, width, height, touch, seed, hold: (file) => (/review-bank/.test(file) ? bank.shut : null) });
    try {
      await page.waitForSelector("main h1", { state: "attached" });
      await drawn(page);
      same(await page.evaluate(legible), [], `${where}: no other page stands there first`);
      await page.locator("#reviewBootStatus").waitFor({ timeout: 5000 });
      same(await page.evaluate(legible), ["Preparing today\u2019s questions\u2026"], `${where}: after a second it says what it waits for`);
      bank.open();
      await page.waitForFunction(() => document.querySelector("#reviewApp").dataset.view !== "cover");
      await page.waitForTimeout(300);
      same(await page.locator("#reviewApp").getAttribute("data-view"), seed ? "ask" : "end", `${where}: and then its own first page stands`);
      ok(await jump(page) < 0.01, `${where}: nothing jumps, ${await jump(page)}`);
      same(errors, [], `${where}: no error`);
    } finally { await close(); }
  }
}

async function bench(edits) {
  for (const [path, width, height, touch] of [["/lab/projects/factor-pricing-lab/", 1440, 900, false], ["/lab/projects/macro-forecasting-desk/", 1280, 720, false], ["/lab/projects/fx-volatility-risk/", 390, 844, true]]) {
    const data = gate(), { page, errors, close } = await open(path, { edits, width, height, touch, hold: (file) => (/\.csv$/.test(file) ? data.shut : null) });
    try {
      await page.waitForLoadState("load");
      await drawn(page);
      const first = await page.evaluate(titled);
      data.open();
      await page.locator("#projectTasks input").first().waitFor({ state: "attached" });
      await page.waitForTimeout(500);
      same(await page.evaluate(titled), first, `${path} at ${width}: the name stays where it was`);
      ok(await jump(page) < 0.01, `${path} at ${width}: the page moved by ${await jump(page)} when its bench came`);
      same(errors, [], `${path}: no error`);
    } finally { await close(); }
  }
}

const poised = () => {
  const box = (node) => { const r = node.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }, at = (s) => box(document.querySelector(s)), field = document.querySelector(".stage__figs"), f = field.getBoundingClientRect(), look = getComputedStyle(field), said = [...document.querySelectorAll(".stage__guide p:not([class])")];
  return { words: box(said[said.length - 1]), hands: at(".interactive__controls"), pill: at(".cell__run"), idle: at(".cell__idle"), foot: at(".course-foot"), lines: look.backgroundImage === "none" ? [] : look.backgroundPosition.split(",").map((one) => Math.round(f.top + (f.height - 1) * parseFloat(one.trim().split(/\s+/)[1]) / 100)) };
};
const toDrag = { [OLS[FIGURE].home]: (body) => { const payload = JSON.parse(body), lesson = payload.module.stages.find((stage) => stage.id === OLS[FIGURE].id); lesson.note = "Drag the sliders. Watch the line, the estimated slope and its standard error react."; lesson.params = lesson.params.slice(0, 2); delete lesson.first; return JSON.stringify(payload); } };
async function launching(edits) {
  for (const [width, height, touch] of [[390, 844, true], [320, 640, true], [768, 1024, true], [1000, 620, false], [1280, 720, false], [1440, 900, false], [2560, 1440, false]]) {
    const where = `a figure to launch at ${width} x ${height}`, { page, errors, close } = await open(`/lab/course.html?m=ols#s${FIGURE}`, { edits, swap: toDrag, width, height, touch, motion: false });
    try {
      await page.locator(".cell__idle").waitFor();
      await drawn(page);
      const { words, hands, pill, idle, foot, lines } = await page.evaluate(poised);
      if (width < 1000) {
        ok(hands[0] >= words[1] && hands[0] - words[1] <= 48 && pill[0] >= hands[1], `${where}: the sliders the sentence speaks of stand under it, and the button under them, ${words} ${hands} ${pill}`);
        same(lines, [], `${where}: no empty chart is drawn`);
        if (height > 800) ok(pill[1] <= foot[0], `${where}: the button is on the first screen, ${pill} ${foot}`);
      } else {
        ok(lines.length > 1, `${where}: the field is there, ${lines}`);
        ok(lines.every((y) => y <= pill[0] - 8 || y >= idle[1] + 8), `${where}: no line runs through the button or its words, ${pill} ${idle} and ${lines}`);
        ok(foot[0] - lines[lines.length - 1] <= 100, `${where}: the field reaches down to the foot of the page, ${lines[lines.length - 1]} and ${foot[0]}`);
      }
      same(errors, [], `${where}: no error`);
    } finally { await close(); }
  }
}

async function answered(edits) {
  for (const [width, height, touch] of [[1440, 900, false], [2560, 1440, false], [1280, 720, false], [390, 844, true]]) {
    const where = `a question at ${width}`, { page, errors, close } = await open(`/lab/course.html?m=ols#s${ASKED}`, { edits, width, height, touch, motion: false }), art = page.locator(".stage__art"), picture = () => document.querySelector(".stage__art canvas").toDataURL();
    try {
      await page.locator(".quiz__check").waitFor();
      let asked = null;
      if (!touch) {
        await page.waitForFunction(() => (document.querySelector(".stage__art") || { dataset: {} }).dataset.film === "on");
        await drawn(page);
        const [question, drawing, foot] = await Promise.all([page.locator(".has-art > .stage__work").boundingBox(), art.boundingBox(), page.locator(".course-foot").boundingBox()]);
        ok(question.x + question.width <= drawing.x && drawing.x + drawing.width <= width && drawing.y + drawing.height <= foot.y + 1, `${where}: its picture stands beside it and inside the screen, ${JSON.stringify([question, drawing, foot])}`);
        ok(drawing.height >= 0.45 * height, `${where}: and it uses the room, ${drawing.height} of ${height} px`);
        asked = await page.evaluate(picture);
      } else ok(await art.isHidden(), `${where}: a phone keeps to the question`);
      await page.locator(".quiz__choice").nth(OLS[ASKED].answer).click();
      await page.locator(".quiz__check").focus();
      await page.keyboard.press("Enter");
      await page.locator(".quiz.is-solved").waitFor();
      ok(await page.locator(".quiz__check").isHidden() && await page.locator(".quiz__hint").isHidden(), `${where}: once it is answered nothing asks to be checked`);
      same(await page.evaluate(() => document.activeElement.id), "cNext", `${where}: and the keyboard stands on the way on`);
      if (!touch) ok(await page.waitForFunction((was) => document.querySelector(".stage__art canvas").toDataURL() !== was, asked, { timeout: 4000 }), `${where}: the picture answers too`);
      same(errors, [], `${where}: no error`);
    } finally { await close(); }
  }
}

const drawnOut = (body) => { const course = JSON.parse(body); course.modules.forEach((module, k) => { module.title = `${k + 1} \u00b7 A module whose name is longer than its lessons are wide`; }); return JSON.stringify(course); };
const seen = () => {
  const reach = (name) => { const r = document.createRange(); r.selectNodeContents(name); const boxes = [...r.getClientRects()].filter((b) => b.width); return [Math.min(...boxes.map((b) => b.left)), Math.max(...boxes.map((b) => b.right))]; };
  const names = [...document.querySelectorAll(".course-nav__name")], open = names.find((name) => name.parentElement.classList.contains("is-current")), mine = reach(open);
  return names.filter((name) => name !== open).map((name) => { const at = reach(name); return [name.textContent.split(" ")[0], at[0] >= mine[1] + 8 || at[1] <= mine[0] - 8, name.checkVisibility({ visibilityProperty: true })]; });
};
async function spine(edits) {
  let under = 0;
  for (const [id, swap] of [["foundations", {}], ["foundations", { "assets/data/courses/foundations/manifest.json": drawnOut }], ["gmm", {}]]) {
    const { page, errors, close } = await open(`/lab/course.html?m=${id}#s0`, { edits, swap, motion: false });
    try {
      await settledIn(page);
      for (const width of [1440, 1280, 1000, 800]) {
        await page.setViewportSize({ width, height: 900 });
        const count = await page.locator(".course-nav__mod").count();
        for (let k = 0; k < count; k++) {
          await page.locator(".course-nav__mod").nth(k).evaluate((node) => node.click());
          await page.waitForFunction((n) => document.querySelectorAll(".course-nav__mod")[n].classList.contains("is-current"), k);
          await drawn(page);
          for (const [name, free, shown] of await page.evaluate(seen)) { if (!free) under++; same(shown, free, `${id} at ${width}, module ${k + 1} open: the ${name} ${free ? "stands free and is shown" : "lies under the open name and is not"}`); }
        }
      }
      same(errors, [], `${id}: no error`);
    } finally { await close(); }
  }
  ok(under > 4, `a long name covers its neighbours in ${under} cases`);
}

const under = () => { const node = document.activeElement; if (!node.closest(".desk__tasks")) return null; const r = (node.closest("label") || node).getBoundingClientRect(), hit = [4, r.height / 2].map((dy) => document.elementFromPoint(r.left + r.width / 2, r.top + dy)); return [(node.getAttribute("aria-label") || node.textContent).trim().slice(0, 40), hit.every((one) => one && !one.closest(".desk__see"))]; };
async function pinned(edits) {
  for (const [width, height] of [[390, 844], [768, 1024]]) {
    const { page, errors, close } = await open("/lab/projects/factor-pricing-lab/", { edits, width, height, touch: true, motion: false }), hidden = [];
    let met = 0;
    try {
      await page.locator("#projectTasks input").first().waitFor({ state: "attached" });
      await page.evaluate(() => { const all = document.querySelectorAll(".desk__tasks button"); all[all.length - 1].focus(); });
      for (let at = await page.evaluate(under); at && met < 60; met++) { if (!at[1]) hidden.push(at[0]); await page.keyboard.press("Shift+Tab"); at = await page.evaluate(under); }
      ok(met > 8, `a project at ${width}: ${met} controls were met on the way up`);
      same(hidden, [], `a project at ${width}: what the keyboard stands on never lies under the pinned figure`);
      same(errors, [], `a project at ${width}: no error`);
    } finally { await close(); }
  }
}

const FILES = { "macro-forecasting-desk": "macro-synthetic-v1.csv", "fx-volatility-risk": "fx-synthetic-v1.csv", "factor-pricing-lab": "factors-synthetic-v1.csv" };
function sentences(light, film, data) {
  return film.pictures.map((picture) => {
    const said = new Map(), end = picture.hold === undefined ? 8000 : picture.hold, touch = picture.touch, word = (value, s) => (typeof value === "function" ? value(s) : value || "");
    const put = (ms, own) => { const s = light.settle(film, picture, data, ms, own), f = picture.figure ? picture.figure(s) : "", pair = [f && typeof f === "object" ? f.text : String(f), word(picture.say, s)]; said.set(pair.join("|"), pair); };
    for (let k = 0; k <= 240; k++) put(end * k / 240, null);
    if (touch) { const [lo, hi] = touch.limits ? touch.limits[touch.key] : [touch.min, touch.max]; for (let k = 0; k <= 80; k++) { const v = lo + (hi - lo) * k / 80, two = touch.key2 && touch.limits[touch.key2]; put(end, { [touch.key]: touch.step >= 1 ? Math.round(v) : v, ...(two ? { [touch.key2]: two[k % 2] } : {}) }); } }
    return [picture.id, [...said.values()]];
  });
}
const heights = (list) => { const line = document.querySelector(".fm-figline"), out = {}; for (const [id, said] of list) { const made = said.map(([figure, words]) => { const copy = line.cloneNode(true); copy.firstChild.textContent = figure; copy.lastChild.textContent = words; line.after(copy); return copy; }); out[id] = [...new Set(made.map((copy) => Math.round(copy.getBoundingClientRect().height)))].sort((a, b) => a - b); made.forEach((copy) => copy.remove()); } return out; };
async function steady(edits) {
  const { box, light } = bootLight(), wrong = [], whole = !Object.keys(edits).length;
  let pictures = 0;
  vm.runInContext(text("assets/js/project.js"), box);
  const kit = vm.runInContext("globalThis.__ProjectTest", box), desks = Object.entries(FILES).map(([id, file]) => ["/lab/projects/" + id + "/", () => sentences(light, kit.DESK[id].def, kit.DESK[id].of(kit.parse(text("assets/data/projects/" + file))))]);
  const rooms = COURSE_TOPICS.map(({ id }) => { const list = stagesOf(id), own = list.findIndex((stage) => stage.figure && stage.figure.film === id), first = own < 0 ? list.findIndex((stage) => stage.type === "read") : own; return [`/lab/course.html?m=${id}#s${first}`, () => { const own = bootFilm(id); return sentences(own.light, own.film, own.film.data); }]; });
  for (const [path, list] of whole ? [...desks, ...rooms] : [...desks, ...rooms.slice(0, 2)]) {
    const said = list(), { page, close } = await open(path, { edits, width: 390, height: 844, touch: true, motion: false });
    try {
      await page.locator(".fm-room").first().scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector(".fm-figline span")?.textContent);
      await drawn(page);
      for (const width of [768, 430, 390, 360, 320]) {
        await page.setViewportSize({ width, height: 844 });
        const all = Object.entries(await page.evaluate(heights, said));
        for (const [id, n] of all) { pictures++; if (n.length > 1) wrong.push(`${path} ${id} at ${width}: ${n.join(" or ")} px`); }
        if (path.includes("/projects/") && width >= 360 && new Set(all.flatMap(([, n]) => n)).size > 1) wrong.push(`${path} at ${width}: one picture for another moves the tasks, ${all.map(([id, n]) => id + " " + n).join(", ")} px`);
      }
    } finally { await close(); }
  }
  same(wrong, [], "what stands under a figure stays where it is, whatever the figure says");
  if (whole) ok(pictures > 200, `${pictures} pictures were read`);
}

const PARTS = { course, names, bare, review, bench, pinned, launching, answered, spine, steady };
const only = process.env.LAB_ONLY;
for (const [name, run] of Object.entries(PARTS)) if (!only || only.split(",").includes(name)) { const t0 = Date.now(); await run({}); console.log(`  ${name}: ${((Date.now() - t0) / 1000).toFixed(1)} s`); }

const PLAYER = "assets/js/lab-course.js", CSS = "assets/css/site-course.css", ASK = "assets/css/site-quiz.css";
const PLANTED = [
  ["the crawlers' page is shown first", "course", { [CSS]: [["@media (scripting: enabled) { .course-fallback > :not(h1) { visibility: hidden;", "@media (scripting: enabled) { .course-fallback > :not(h1) { color: inherit;"]] }],
  ["the name stands lower until the lessons come", "course", { [CSS]: [[".course-fallback h1 { display: flex; align-items: center; min-height: 44px; }", ".course-fallback h1 { display: flex; align-items: center; min-height: 60px; }"]] }],
  ["the name folds elsewhere until the lessons come", "names", { [CSS]: [[".course-fallback h1 { padding-right: 63px; }", ".course-fallback h1 { padding-right: 0; }"]] }],
  ["it talks of loading at once", "course", { [PLAYER]: [['setTimeout(() => { waits.textContent = "Loading the lessons\u2026"; }, 1000);', 'waits.textContent = "Loading the lessons\u2026";']] }],
  ["a long name folds when the count comes", "course", { [CSS]: [[".gamify, .course-list__n { display: none; }", ".gamify { display: none; }"]] }],
  ["a page that waits for ever for its script", "bare", { [CSS]: [["@keyframes fallback-late { to { visibility: visible; } }", "@keyframes fallback-late { to { color: inherit; } }"]] }],
  ["the review opens with another page", "review", { [ASK]: [[":is(.q-h1, .q-live) { visibility: hidden; animation: q-late 1ms 3s forwards; }", ":is(.q-h1, .q-live) { animation: q-late 1ms 3s forwards; }"]] }],
  ["the tasks jump while the line draws", "steady", { [CSS]: [[".bench .fm-figline { min-height: 80px;", ".bench .fm-figline { min-height: 40px;"]] }],
  ["the words of a lesson jump on a tablet", "steady", { [CSS]: [[".stage__touch .fm-figline { min-height: 66px;", ".stage__touch .fm-figline { min-height: 20px;"]] }],
  ["the pinned figure lies over what the keyboard stands on", "pinned", { [CSS]: [[".bench .desk__tasks :is(button, input) { scroll-margin-top: calc(clamp(250px, 38vh, 520px) + 112px); }", ".bench .desk__tasks :is(button, input) { scroll-margin-top: 0; }"]] }],
  ["the sliders stand under the button on a phone", "launching", { [CSS]: [[":not(.is-live, .has-first) .interactive__stand { order: 3;", ":not(.is-live, .has-first) .interactive__stand { order: 1;"]] }],
  ["a phone draws an empty chart", "launching", { [CSS]: [[":not(.is-live, .has-first) .stage__figs { min-height: 0; background: none; }", ":not(.is-live, .has-first) .stage__figs { min-height: 0; }"]] }],
  ["the button stands on a line", "launching", { [CSS]: [["linear-gradient(var(--sep) 0 0) 0 33.33% / 100% 1px no-repeat", "linear-gradient(var(--sep) 0 0) 0 50% / 100% 1px no-repeat"]] }],
  ["the lower third of a large screen stays empty", "launching", { [CSS]: [["min-height: clamp(280px, calc(100dvh - 330px), 1080px);", "min-height: clamp(280px, calc(100dvh - 330px), 760px);"]] }],
  ["an answered question asks to be checked", "answered", { [PLAYER]: [["        acts.hidden = true;\n", ""]] }],
  ["the keyboard is lost with the button", "answered", { [PLAYER]: [["if (held) nextBtn.focus({ preventScroll: true });", ""]] }],
  ["the picture does not hear the answer", "answered", { [PLAYER]: [["if (alive && alive.solve) alive.solve();", ""]] }],
  ["the picture lies over the question", "answered", { [CSS]: [[".has-art > .stage__art { display: block; grid-area: 1 / 2 / span 2;", ".has-art > .stage__art { display: block; grid-area: 1 / 1 / span 2;"]] }],
  ["the open name runs over a number", "spine", { [PLAYER]: [["said[k].left < mine.right + 8", "said[k].left < mine.right - 900"]] }],
  ["the open name puts out numbers it does not reach", "spine", { [PLAYER]: [["said[k].left < mine.right + 8", "said[k].left < mine.right + 90"]] }],
  ["the notes are thrown down by the bench", "bench", { [CSS]: [["@media (scripting: enabled) { .project-workbench:empty {", "@media (scripting: none) { .project-workbench:empty {"]] }],
];
const chosen = !only || only.split(",").includes("planted") ? PLANTED.filter(([name]) => !process.env.LAB_PLANT || name.includes(process.env.LAB_PLANT)) : [];
for (const [name, part, edits] of chosen) {
  let failed = false;
  try { await PARTS[part](edits); } catch (error) { if (error.code !== "ERR_ASSERTION" && error.name !== "TimeoutError") throw error; if (/no longer applies/.test(error.message)) throw error; failed = true; }
  ok(failed, `the planted build "${name}" passes`);
}
await browser.close();
console.log(`lab-arrive-render: ${checks} checks, ${chosen.length} of ${PLANTED.length} planted builds put in, and each failed as it must`);
