import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { launch } from "./lib/browser.mjs";
import { COURSE_STAGE_BY_ID } from "../shared/stage-manifest.js";
import { SKILL_BY_ID } from "../shared/skill-manifest.js";
import { COURSE_TOPICS } from "../shared/course-seo.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, ".."), ORIGIN = "https://example.test";
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".html": "text/html; charset=utf-8" };
const SIZES = Object.freeze({ s: [320, 640], n: [360, 740], m: [390, 844], v: [768, 1024], t: [1024, 768], q: [1280, 720], l: [1366, 768], d: [1440, 900], x: [1920, 1080], w: [2560, 1440] });
const only = (process.env.LAB_ONLY || "").split(",").filter(Boolean), wanted = (name) => !only.length || only.includes(name);
const TODAY = "2026-12-22";
let checks = 0, planted = 0;
const eq = (got, want, words) => { checks++; assert.deepStrictEqual(got, want, words); };

const shelf = { window: {} };
vm.runInNewContext(readFileSync(path.join(ROOT, "assets/js/skill-catalog.js"), "utf8"), shelf);
const TITLE = Object.fromEntries(shelf.window.SKILL_CATALOG.map((s) => [s.id, s.title]));
const LESSONS = {};
for (const lesson of Object.values(COURSE_STAGE_BY_ID)) (LESSONS[lesson.courseId] ||= [])[lesson.index] = lesson;
const upto = (n) => Array.from({ length: n }, (_, i) => i);
const held = (level, dueDay = "2027-01-20") => ({ level, dueDay, attempts: 6, correct: 5, lastResult: true, lastAttemptId: "seed", updatedAt: 1 });
const all = Object.fromEntries(COURSE_TOPICS.map((t) => [t.id, { done: upto(LESSONS[t.id].length) }]));
const ols = ["least-squares-geometry", "coefficient-interpretation", "matrix-estimator", "sampling-uncertainty", "t-inference", "gauss-markov", "robust-standard-errors"].map((k) => "ols." + k);
for (const id of ols) assert(SKILL_BY_ID[id], id);

const WORLDS = {
  fresh: {},
  some: {
    progress: { foundations: { done: upto(32) }, ols: { done: upto(20) }, mle: { done: upto(23) }, did: { done: upto(4) } },
    mastery: { [ols[0]]: held(5), [ols[1]]: held(3), [ols[2]]: held(1), [ols[3]]: held(3, TODAY), [ols[4]]: held(2, "2026-12-01") },
    gamify: { points: 0, streak: 4, last: TODAY },
  },
  long: { progress: { var: { done: upto(12) } } },
  whole: { progress: all, mastery: Object.fromEntries(Object.keys(SKILL_BY_ID).map((id) => [id, held(5)])), gamify: { points: 0, streak: 40, last: TODAY } },
};
const pointsOf = (world) => Object.entries(WORLDS[world].progress || {}).reduce((sum, [id, { done }]) => sum + done.reduce((n, i) => n + LESSONS[id][i].points, 0), 0).toLocaleString("en-US");
const seedOf = ({ progress, mastery, gamify, placement, seen, owner }) => {
  const box = (version, value) => JSON.stringify({ version, owner: "anonymous", value }), out = {};
  if (progress) out["iewt:progress:v2:anonymous"] = box(2, progress);
  if (mastery) out["iewt:skill-mastery:v3:anonymous"] = box(3, mastery);
  if (gamify) out["iewt:gamify:v2:anonymous"] = box(2, gamify);
  if (placement) out["iewt:placement:v2:anonymous"] = box(2, placement);
  if (seen) out["iewt:sky-seen:v1:anonymous"] = box(1, seen);
  if (owner) out["iewt:activeOwner"] = owner;
  return out;
};

function once(src, edits, where) {
  let out = src;
  for (const [from, to] of edits) {
    assert.equal(out.split(from).length - 1, 1, `a planted build's anchor must stand once in ${where}: ${from.slice(0, 90)}`);
    out = out.replace(from, () => to);
  }
  return out;
}

const browser = await launch();
async function open(world = "fresh", { size = "d", patch = null, motion = false, api = null, seen = null, extra = null, wait = true } = {}) {
  const [width, height] = SIZES[size] || size, touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch, reducedMotion: motion ? "no-preference" : "reduce", timezoneId: "Europe/Istanbul" });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.clock.setFixedTime(new Date(TODAY + "T09:00:00Z"));
  await page.addInitScript(([keys]) => {
    if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v); }
    window.paints = 0;
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...a) { if (this.canvas.className === "sky-cv") window.paints++; return clear.apply(this, a); };
  }, [seedOf({ ...WORLDS[world], seen, ...(extra || {}) })]);
  await page.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== ORIGIN) return r.fulfill({ status: 404, body: "" });
    if (u.pathname.startsWith("/api/")) return api ? api(r, u) : r.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' });
    let key = decodeURIComponent(u.pathname).slice(1);
    if (existsSync(path.join(ROOT, key)) && statSync(path.join(ROOT, key)).isDirectory()) key = path.join(key, "index.html");
    if (!existsSync(path.join(ROOT, key))) return r.fulfill({ status: 404, body: "" });
    const type = MIME[path.extname(key)] || "application/octet-stream";
    return patch && patch[key] ? r.fulfill({ status: 200, contentType: type, body: once(readFileSync(path.join(ROOT, key), "utf8"), patch[key], key) }) : r.fulfill({ status: 200, contentType: type, path: path.join(ROOT, key) });
  });
  await page.goto(ORIGIN + "/lab/", { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  if (wait) await settled(page);
  return { page, ctx, errors };
}
const settled = (page) => page.waitForFunction(() => { const sky = window.Lab && window.Lab.sky && window.Lab.sky.of(document.querySelector("#sky")); return document.querySelector("#academyDashboard").getAttribute("aria-busy") === "false" && sky && !sky.busy(); }, null, { timeout: 15000 });
const texts = (page, ...ids) => page.evaluate((list) => list.map((id) => { const el = document.getElementById(id); return el.hidden || !el.offsetParent ? null : el.innerText.replace(/\s+/g, " ").trim(); }), ids);
const glow = (page, ids, r = 8) => page.evaluate(([list, r]) => {
  const cv = document.querySelector(".sky-cv"), g = cv.getContext("2d"), k = cv.width / cv.clientWidth, sky = window.Lab.sky.of(document.querySelector("#sky"));
  return list.map((id) => { const [x, y] = sky.at(id), n = Math.round(2 * r * k), d = g.getImageData(Math.round((x - r) * k), Math.round((y - r) * k), n, n).data, sum = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += d[i + c] * d[i + 3] / 255; return { light: sum[0] + sum[1] + sum[2], warm: sum[0] / Math.max(1, sum[2]) }; });
}, [ids, r]);

const CHECKS = {
  async words({ patch } = {}) {
    const out = [], say = (page, want, name) => texts(page, "academyTitle", "skyNote", "skySay", "dashboardSummary", "heroPrimaryCta", "skyAside", "figLessons", "figSkills", "figDays", "figPoints").then((got) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`${name}: ${JSON.stringify(got)}`); });
    const fresh = await open("fresh", { patch });
    await say(fresh.page, ["Econometrics Lab", null, "Nothing is lit yet.", "Begin with Foundations, lesson 1. Python runs in the page.", "Start Foundations · lesson 1", "Find your level", "0 of 365", "0 of 84", "0", "0"], "a new reader");
    out.push(...fresh.errors);
    await fresh.ctx.close();
    const some = await open("some", { patch });
    const last = LESSONS.mle[23], mine = LESSONS.mle.filter((l) => l.skillIds[0] === last.skillIds[0] && l.index > 23).length;
    if (mine || TITLE[last.skillIds[0]] !== "Likelihood identification" || last.estimatedMinutes !== 7) out.push("the world's own sums are wrong");
    await say(some.page, ["Econometrics Lab", null, "Next, likelihood identification.", "7 minutes, the last step to its star.", "Continue Likelihood · lesson 24", "2 skills due today", "79 of 365", "5 of 84", "4", pointsOf("some")], "a reader under way");
    const links = await some.page.evaluate(() => ["heroPrimaryCta", "skyAside", "skyPlay"].map((id) => document.getElementById(id).getAttribute("href")));
    if (JSON.stringify(links) !== JSON.stringify(["/lab/maximum-likelihood-numerical-econometrics/#s23", "/lab/challenge/", "/lab/maximum-likelihood-numerical-econometrics/#play"])) out.push("the links of a reader under way: " + links);
    out.push(...some.errors);
    await some.ctx.close();
    const long = await open("long", { patch });
    await say(long.page, ["Econometrics Lab", null, "Next, " + (() => { const t = TITLE[LESSONS.var[12].skillIds[0]]; return /^VAR/.test(t) ? t : t[0].toLowerCase() + t.slice(1); })() + ".", (() => { const l = LESSONS.var[12], more = LESSONS.var.filter((q) => q.index > 12 && q.skillIds[0] === l.skillIds[0]).length; return `${l.estimatedMinutes} minutes, ` + (more ? `then ${["", "one", "two", "three", "four", "five"][more]} more lesson${more > 1 ? "s" : ""} to its star.` : "the last step to its star."); })(), "Continue VAR · lesson 13", null, "12 of 365", "0 of 84", "0", pointsOf("long")], "a reader of one course");
    await long.ctx.close();
    const whole = await open("whole", { patch });
    await say(whole.page, ["Econometrics Lab", null, "Every star is lit.", "Recall keeps them lit.", "Review OLS", null, "365 of 365", "84 of 84", "40", pointsOf("whole")], "a reader who has done it all");
    await whole.ctx.close();
    const placed = await open("fresh", { patch, extra: { placement: { band: "applied", score: 9, total: 15, completedDay: "2026-07-15", recommendedTopic: "did" } } });
    await say(placed.page, ["Econometrics Lab", null, "Nothing is lit yet.", "Your applied diagnostic result recommends DiD first.", "Start DiD · lesson 1", "Retake diagnostic", "0 of 365", "0 of 84", "0", "0"], "a reader who took the diagnostic");
    await placed.ctx.close();
    return out;
  },

  async light({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch });
    const stars = await glow(page, [ols[0], ols[1], ols[2], ols[5], ols[3], ols[4]]), [five, three, one, dark, due, late] = stars;
    checks += 6;
    if (!(five.light > 1.25 * three.light && three.light > 1.25 * one.light && one.light > 1.5 * dark.light)) out.push(`a star is as bright as its skill is mastered: ${stars.slice(0, 4).map((s) => Math.round(s.light))}`);
    if (![due, late].every((s) => s.warm > 1.5) || ![five, three, one].every((s) => s.warm < 1.1)) out.push(`a skill due burns amber, the others do not: ${stars.map((s) => s.warm.toFixed(2))}`);
    const next = Object.keys(TITLE).find((id) => TITLE[id] === "Likelihood identification");
    const where = await page.evaluate((id) => { const b = document.querySelector(".sky-b"), at = window.Lab.sky.of(document.querySelector("#sky")).at(id), m = new DOMMatrix(getComputedStyle(b).transform); return b.hidden ? null : Math.hypot(m.e - at[0], m.f - at[1]); }, next);
    if (where === null || where > 1.5) out.push(`the breathing light stands on the next star: ${where}`);
    const before = await page.evaluate(() => window.paints);
    await page.waitForTimeout(700);
    if ((await page.evaluate(() => window.paints)) !== before) out.push("nothing is painted while nothing changes");
    out.push(...errors);
    await ctx.close();
    const moving = await open("some", { patch, motion: true }), was = await moving.page.evaluate(() => window.paints);
    await moving.page.waitForTimeout(700);
    if ((await moving.page.evaluate(() => window.paints)) !== was) out.push("the sky comes to rest with motion on, too");
    await moving.ctx.close();
    return out;
  },

  async news({ patch } = {}) {
    const out = [], marks = (n, of) => "1".repeat(n) + "0".repeat(of - n);
    const seen = { done: { foundations: marks(32, 32), ols: marks(18, 20), mle: marks(23, 32), did: marks(4, 29) }, level: { [ols[0]]: 3, [ols[1]]: 3, [ols[2]]: 1, [ols[3]]: 3 } };
    const { page, ctx, errors } = await open("some", { patch, seen, motion: true });
    checks += 4;
    const [note] = await texts(page, "skyNote"), say = "Since last time 2 lessons 1 new skill 1 skill brighter";
    if (note !== say) out.push(`what is new since the last visit: ${note}`);
    const [gone] = await texts(page, "academyTitle");
    if (gone !== null && await page.evaluate(() => document.querySelector("#academyTitle").getBoundingClientRect().height > 2)) out.push("the note takes the place of the page's name");
    await page.reload({ waitUntil: "load" });
    await settled(page);
    if ((await texts(page, "skyNote"))[0] !== null) out.push("the news is told once");
    const again = await page.evaluate(() => window.IEWTStorage.skySeen());
    if (again.done.ols !== marks(20, 20) || again.level[ols[4]] !== 2) out.push("the sky remembers what it has shown");
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async keys({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch });
    const own = (id) => { const s = SKILL_BY_ID[id]; return [s.courseId, s.order]; };
    const here = () => page.evaluate(() => document.activeElement.dataset.skill || document.activeElement.id);
    const want = (got, course, order, words) => { checks++; const [c, o] = SKILL_BY_ID[got] ? own(got) : [got, 0]; if (c !== course || o !== order) out.push(`${words}: ${got}`); };
    const stops = await page.evaluate(() => [...document.querySelectorAll(".sky-s-i")].filter((b) => b.tabIndex === 0).map((b) => b.dataset.skill));
    checks++;
    if (stops.length !== 1 || own(stops[0]).join() !== "mle,4") out.push(`one stop for 84 stars, on the next one: ${stops}`);
    await page.locator(".sky-s-i[tabindex='0']").focus();
    const spoken = await page.evaluate(() => document.activeElement.getAttribute("aria-label"));
    if (spoken !== "Likelihood identification. Likelihood, 4 of 7. 3 of 4 lessons") out.push(`a star says its name, its place and its state: ${spoken}`);
    await page.keyboard.press("ArrowRight"); want(await here(), "mle", 5, "right");
    await page.keyboard.press("End"); want(await here(), "mle", 7, "end");
    await page.keyboard.press("Home"); want(await here(), "mle", 1, "home");
    await page.keyboard.press("ArrowLeft"); want(await here(), "foundations", 7, "left of the first star stands the course before");
    await page.keyboard.press("ArrowDown"); want(await here(), "mle", 7, "down");
    await page.keyboard.press("ArrowUp"); want(await here(), "foundations", 7, "up");
    await page.keyboard.press("Enter");
    checks += 5;
    const [say, note, cta, back] = await texts(page, "skySay", "skyNote", "heroPrimaryCta", "skyBack");
    if (say !== "Bootstrap inference" || note !== "Foundations, 7 of 7 6 of 6 lessons".replace("6 of 6", LESSONS.foundations.filter((l) => SKILL_BY_ID[l.skillIds[0]].order === 7).length + " of " + LESSONS.foundations.filter((l) => SKILL_BY_ID[l.skillIds[0]].order === 7).length) || !/^Lesson \d+ again$/.test(cta) || back !== "Whole sky") out.push(`a pressed star opens: ${[say, note, cta, back]}`);
    if ((await page.evaluate(() => document.querySelector("[aria-current='true'].sky-s-i")?.dataset.skill)) !== await here()) out.push("the pressed star is the current one");
    await page.keyboard.press("ArrowLeft"); want(await here(), "foundations", 6, "left in the close view");
    if ((await texts(page, "skySay"))[0] !== "Monte Carlo experiments") out.push("the words follow the star in the close view");
    await page.keyboard.press("Escape");
    if ((await texts(page, "skySay"))[0] !== "Next, likelihood identification." || (await here()) !== "heroPrimaryCta") out.push("Escape gives the whole sky back and the focus to the one control");
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async twin({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch });
    await page.locator("#skyList").click();
    const read = () => page.evaluate(() => ({ open: document.querySelector("#skillsDialog").open, focus: document.activeElement.id, rows: [...document.querySelectorAll("#skillMap .lb-star")].map((b) => [b.querySelector("span").textContent, b.querySelector("small").textContent]), courses: [...document.querySelectorAll("#skillMap h3")].map((h) => h.firstChild.textContent + "|" + h.querySelector("small").textContent), title: document.querySelector("#skillsTitle").textContent }));
    const twin = await read(), byName = Object.fromEntries(twin.rows);
    checks += 7;
    if (!twin.open || twin.focus !== "skillsTitle") out.push(`the list opens on its title: ${twin.focus}`);
    if (twin.rows.length !== 84 || new Set(twin.rows.map((r) => r[0])).size !== 84 || twin.courses.length !== 12) out.push(`THE TWIN OF THE SKY: 84 skills in twelve courses, not ${twin.rows.length} in ${twin.courses.length}`);
    const states = { "Least-squares geometry": "Mastered", "Coefficient interpretation": "Practicing", "The matrix OLS estimator": "Introduced", "Sampling uncertainty": "Due today", "t inference": "Due today", "Likelihood identification": "3 of 4 lessons", "Unit-root testing": "Not started" };
    for (const [name, state] of Object.entries(states)) if (byName[name] !== state) out.push(`${name}: ${byName[name]}`);
    if (!twin.courses.includes("OLS|5 of 7 lit") || twin.courses[0] !== "Foundations|0 of 7 lit") out.push(`the courses in learning order with their count: ${twin.courses.slice(0, 2)}`);
    await page.fill("#globalSearch", "kalman");
    const found = await read();
    if (found.rows.length !== 1 || found.title !== "1 of 84 skills") out.push(`a search in the list: ${found.rows.length}, ${found.title}`);
    await page.locator("#skillMap .lb-star").first().click();
    await settled(page);
    const after = await page.evaluate(() => ({ open: document.querySelector("#skillsDialog").open, say: document.querySelector("#skySay").textContent, near: document.querySelector("#sky").dataset.near, focus: document.activeElement.id }));
    if (after.open || after.say !== "Kalman filtering" || after.near !== "1" || after.focus !== "heroPrimaryCta") out.push(`a skill chosen in the list is shown in the sky: ${JSON.stringify(after)}`);
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async ways({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch });
    const blue = () => page.evaluate(() => { const cv = document.querySelector(".sky-cv"), d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 60 && d[i + 2] > d[i] + 25) n++; return n; });
    const state = () => page.evaluate(() => ({ chips: [...document.querySelectorAll("#skyPaths button")].map((b) => b.getAttribute("aria-pressed")).join(), rows: [...document.querySelectorAll("#learningPaths .path-card")].map((b) => b.getAttribute("aria-pressed")).join(), names: [...document.querySelectorAll(".sky-n")].map((n) => n.textContent).filter((t) => /^\d/.test(t)).sort((a, b) => parseInt(a) - parseInt(b)).map((t) => t.replace(/\s+/g, " ")), kept: window.IEWTStorage.preferences().activePathId, say: document.querySelector("#skySay").textContent }));
    const none = await blue();
    await page.locator("#skyPaths button").nth(1).click();
    await settled(page);
    checks += 3;
    const on = await state(), drawn = await blue();
    if (JSON.stringify(on) !== JSON.stringify({ chips: "false,true,false,false,false", rows: "false,true,false,false,false", names: ["1 Foundations", "2 OLS", "3 DiD", "4 IV", "5 Panel", "6 GMM"], kept: "causal", say: "Causal inference" })) out.push(`a chosen path is numbered, pressed and kept: ${JSON.stringify(on)}`);
    if (!(drawn > none + 900)) out.push(`one line runs through the constellations of the path: ${none} and ${drawn}`);
    await page.locator("#skyPaths button").nth(1).click();
    await settled(page);
    const off = await state();
    if (off.names.length || /true/.test(off.chips + off.rows) || Math.abs(await blue() - none) > 60) out.push("pressed again, the sky is whole");
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async library({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch, size: "m" });
    const seen = () => page.evaluate(() => ({ cards: [...document.querySelectorAll("#labGrid .lb-idea")].map((c) => c.dataset.course), count: document.querySelector("#courseResults").textContent, told: !document.querySelector("#courseResults").classList.contains("visually-hidden"), filters: !!document.querySelector("#levelFilter").offsetParent, word: document.querySelector("#filterMore").textContent }));
    checks += 7;
    const first = await seen();
    if (first.cards.join() !== "foundations,ols,mle,logit,did,iv2sls,panel,forecast,var,coint,gmm,financial" || first.told || first.filters) out.push(`twelve ideas in learning order, the filters behind one word: ${JSON.stringify(first)}`);
    await page.evaluate(() => { for (const s of document.querySelectorAll(".lb-still")) s.kept = true; });
    await page.locator("#filterMore").click();
    if (!(await seen()).filters) out.push("the word opens the filters");
    await page.selectOption("#levelFilter", "Advanced");
    const level = await seen();
    if (level.cards.length !== 4 || level.count !== "4 courses" || !level.told || level.word !== "Filter, 1 on") out.push(`four advanced courses: ${JSON.stringify(level)}`);
    await page.selectOption("#levelFilter", "all");
    await page.selectOption("#statusFilter", "in-progress");
    if ((await seen()).cards.join() !== "mle,did") out.push(`the courses under way: ${(await seen()).cards}`);
    await page.selectOption("#statusFilter", "all");
    await page.evaluate(() => document.dispatchEvent(new Event("iewt:synced")));
    await page.waitForTimeout(120);
    if (!(await page.evaluate(() => [...document.querySelectorAll(".lb-still")].length === 12 && [...document.querySelectorAll(".lb-still")].every((s) => s.kept)))) out.push("a picture is not begun again when progress is read again");
    await page.fill("#courseSearch", "kalman");
    const hits = await page.evaluate(() => ({ skills: document.querySelectorAll("#skillHits .lb-star").length, rings: document.querySelector("#skillHits h3")?.textContent }));
    if (hits.skills !== 1 || hits.rings !== "1 skill") out.push(`a search finds the skill, too: ${JSON.stringify(hits)}`);
    const card = await page.evaluate(() => { const c = document.querySelector("[data-course='ols']"); return c ? null : document.querySelector("#courseEmptyState").hidden; });
    if (card === true) out.push("a search without a course says so");
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async film({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch });
    const link = page.locator("[data-course='ols'] .lb-play");
    await link.scrollIntoViewIfNeeded();
    await link.click();
    checks += 2;
    const played = await page.waitForSelector("dialog.fm[open]", { timeout: 8000 }).then(() => true, () => false);
    if (!played) out.push("Play on a picture plays its idea");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog.fm[open]"), null, { timeout: 4000 }).catch(() => out.push("Escape ends it"));
    if (!(await page.evaluate(() => document.activeElement.matches("[data-course='ols'] .lb-play")))) out.push("the focus comes back to the picture");
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async room({ patch, sizes = Object.keys(SIZES), worlds = ["fresh", "some", "long"] } = {}) {
    const out = [];
    for (const size of sizes) for (const world of worlds) {
      const { page, ctx, errors } = await open(world, { size, patch });
      checks++;
      const faults = await page.evaluate(() => {
        const out = [], W = innerWidth, H = innerHeight, box = (el) => el.getBoundingClientRect(), hit = (a, b, m = 0) => a.left < b.right + m && a.right > b.left - m && a.top < b.bottom + m && a.bottom > b.top - m, top = box(document.querySelector("#sky"));
        if (document.documentElement.scrollWidth > W + 1) out.push(`the page is ${document.documentElement.scrollWidth} px wide`);
        const words = [...document.querySelectorAll("#skyWords > *")].filter((e) => e.offsetParent && getComputedStyle(e).visibility !== "hidden" && box(e).height > 2).map(box), names = [...document.querySelectorAll(".sky-n")].filter((n) => Number(getComputedStyle(n).opacity) > 0.05), sky = window.Lab.sky.of(document.querySelector("#sky"));
        for (const s of window.SKILL_CATALOG) { const [x, y] = sky.at(s.id), p = { left: top.left + x, right: top.left + x, top: top.top + y, bottom: top.top + y }; if (words.some((w) => hit(p, w, 5))) out.push(`${s.id} stands in the words`); if (p.left < 0 || p.right > W) out.push(`${s.id} stands outside`); }
        names.forEach((n, i) => { const b = box(n); if (b.left < 0 || b.right > W) out.push(`${n.textContent} is cut`); if (words.some((w) => hit(b, w))) out.push(`${n.textContent} stands in the words`); names.slice(i + 1).forEach((o) => { if (hit(b, box(o))) out.push(`${n.textContent} and ${o.textContent}`); }); });
        if (names.length !== 12) out.push(`${names.length} names`);
        const foot = box(document.querySelector(".lb-foot"));
        if (words.some((w) => w.bottom > foot.top + 12)) out.push("the words run into the paths");
        const cta = box(document.querySelector("#heroPrimaryCta")), tabs = [...document.querySelectorAll(".pill")].map(box).find((b) => b.top > H / 2);
        if (cta.height < 44 || cta.bottom > (tabs ? tabs.top : H) + 1 || cta.right > W) out.push(`the one control is off the first screen: ${Math.round(cta.bottom)}`);
        for (const e of document.querySelectorAll("#skyPaths button, #skyList, .session-control select, .rows a, .rows button, #filterMore")) if (e.offsetParent && box(e).height < 43.5) out.push(`${e.id || e.textContent.slice(0, 20)} is ${box(e).height} px high`);
        return out;
      });
      out.push(...faults.map((f) => `${size} ${world}: ${f}`), ...errors);
      await ctx.close();
    }
    return out;
  },

  async close({ patch, sizes = ["m", "d", "w"] } = {}) {
    const out = [], least = { m: 5, d: 6, w: 7 };
    for (const size of sizes) {
      const { page, ctx, errors } = await open("some", { size, patch });
      for (const topic of COURSE_TOPICS) {
        checks++;
        const own = Object.values(SKILL_BY_ID).filter((s) => s.courseId === topic.id).sort((a, b) => a.order - b.order);
        await page.evaluate((id) => document.querySelector(`[data-skill="${id}"]`).click(), own[3].id);
        await settled(page);
        const got = await page.evaluate(() => {
          const box = (el) => el.getBoundingClientRect(), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top, tags = [...document.querySelectorAll(".sky-g-i")], said = document.querySelector(".sky-c"), out = [], words = [...document.querySelectorAll("#skyWords > *")].filter((e) => e.offsetParent && getComputedStyle(e).visibility !== "hidden").map(box);
          const list = [...tags, said].map((t) => [t.textContent, box(t)]);
          list.forEach(([name, b], i) => { if (b.left < 0 || b.right > innerWidth || b.top < 0) out.push(name + " is cut"); if (words.some((w) => hit(b, w))) out.push(name + " stands in the words"); list.slice(i + 1).forEach(([other, o]) => { if (hit(b, o)) out.push(name + " and " + other); }); });
          return { n: tags.length, out, chosen: tags.some((t) => t.textContent === document.querySelector("#skySay").textContent), busy: window.Lab.sky.of(document.querySelector("#sky")).busy() };
        });
        if (got.n < least[size]) out.push(`${size} ${topic.id}: ${got.n} names in the close view`);
        if (!got.chosen) out.push(`${size} ${topic.id}: the chosen star has no name`);
        out.push(...got.out.map((f) => `${size} ${topic.id}: ${f}`));
      }
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async calm({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch });
    checks += 2;
    if (await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length)) out.push("with reduced motion nothing moves");
    const flown = await page.evaluate(() => { document.querySelector("[data-skill^='gmm.']").click(); const sky = window.Lab.sky.of(document.querySelector("#sky")); return [sky.busy(), sky.focus()]; });
    if (flown[0] || flown[1] !== "gmm") out.push(`with reduced motion the camera is there at once: ${flown}`);
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async account({ patch } = {}) {
    const out = [], user = { id: "g_reader", name: "A Reader", email: "" };
    const reply = (r, body, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const boot = { user, progress: { foundations: { done: upto(32) }, ols: { done: upto(2) } }, stats: { points: 15, streak: 2, last: TODAY }, mastery: {}, stableProgress: {}, skillMastery: { [ols[0]]: held(4) }, preferences: { activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 }, projects: {}, placement: null, generation: 0 };
    let free;
    const gate = new Promise((resolve) => { free = resolve; });
    const late = await open("fresh", { patch, wait: false, extra: { owner: "user:g_reader" }, api: async (r, u) => { if (u.pathname === "/api/v2/bootstrap") { await gate; return reply(r, boot); } return reply(r, u.pathname === "/api/v2/preferences" ? { ok: true, preferences: boot.preferences, generation: 0 } : { ok: true, user, generation: 0 }); } });
    const state = () => late.page.evaluate(() => ({ words: getComputedStyle(document.querySelector("#skyWords")).visibility, say: document.querySelector("#skySay").textContent, account: document.querySelector("#account").innerText.replace(/\s+/g, " ").trim() }));
    checks += 3;
    const held1 = await state();
    if (held1.words !== "hidden") out.push(`the words of a known reader wait for the account: ${JSON.stringify(held1)}`);
    free();
    await late.page.waitForFunction(() => window.Auth.status() === "ready" && window.Auth.isSignedIn());
    await settled(late.page);
    await late.page.waitForFunction(() => /^Next/.test(document.querySelector("#skySay").textContent), null, { timeout: 5000 }).catch(() => {});
    const ready = await state();
    if (ready.words !== "visible" || ready.say !== "Next, least-squares geometry." || !/^A Reader Progress syncs across your devices\. Sign out Reset progress$/.test(ready.account)) out.push(`then the page is the reader's: ${JSON.stringify(ready)}`);
    out.push(...late.errors);
    await late.ctx.close();
    const mute = await open("fresh", { patch, wait: false, extra: { owner: "user:g_reader" }, api: () => {} });
    await mute.page.waitForFunction(() => getComputedStyle(document.querySelector("#skyWords")).visibility === "visible", null, { timeout: 6000 }).catch(() => out.push("an account that never answers does not hide the page"));
    await mute.ctx.close();
    return out;
  },
};

const SKY = "assets/js/lab-sky.js", UI = "assets/js/lab-ui.js", SHEET = "assets/css/site-lab.css";
const WRONG = [
  ["the levels lost in the words", "words", { [UI]: [['left > 0 ? `${minutes}, then', 'left >= 0 ? `${minutes}, then']] }],
  ["the first course instead of the one under way", "words", { [UI]: [["const active = running || states", "const active = states"]] }],
  ["every star equally bright", "light", { [SKY]: [["const k = Math.max(0.2, lv / 5)", "const k = 0.6"]] }],
  ["a skill due in white", "light", { [SKY]: [['which = s.due ? "amber" : "white"', 'which = "white"']] }],
  ["the light on another star", "light", { [UI]: [["next: m.next ? m.next.id : null", "next: SKILLS[0].id"]] }],
  ["a sky that never rests", "light", { [SKY]: [["      if (more) wake();\n", "      wake();\n"]] }],
  ["news told on every visit", "news", { [UI]: [["if (!same) store().setSkySeen(now);", ""]] }],
  ["news counted as lessons only", "news", { [UI]: [["if (level > (seen.level[id] || 0)) stars.push", "if (false) stars.push"]] }],
  ["84 stops for the keyboard", "keys", { [SKY]: [["        b.tabIndex = -1;\n", "        b.tabIndex = 0;\n"]] }],
  ["arrows that lose the row", "keys", { [SKY]: [['if (e.key === "ArrowDown") to = ofCourse[order[(row + 1) % order.length]][i]', 'if (e.key === "ArrowDown") to = ofCourse[order[(row + 1) % order.length]][0]']] }],
  ["Escape that leaves the reader in a course", "keys", { [UI]: [['event.key === "Escape" && !document', 'event.key === "Esc" && !document']] }],
  ["a twin without its first course", "twin", { [UI]: [["root.replaceChildren(...ORDERED.map((topic) => {\n      const skills", "root.replaceChildren(...ORDERED.slice(1).map((topic) => {\n      const skills"]] }],
  ["a keyboard that jumps up on a phone", "twin", { "lab/index.html": [['tabindex="-1" autofocus>84 skills', 'tabindex="-1">84 skills']] }],
  ["a path that is forgotten", "ways", { [UI]: [["    if (path) choosePath(path);\n", ""]] }],
  ["a path without its line", "ways", { [SKY]: [["beam(part, 0.9 * big, 0.5, 0.62, \"ice\");", ""]] }],
  ["pictures begun again", "library", { [UI]: [["if (!ideas.size) mountIdeas(grid);", "for (const s of grid.querySelectorAll(\".lb-still\")) s.replaceWith(s.cloneNode()); mountIdeas(grid);"]] }],
  ["a constellation behind the words", "room", { [UI]: [["keep: () => { const e = edge(); return tall() ? null : {", "keep: () => { const e = edge(); return true ? null : {"]] }, { sizes: ["t", "q"], worlds: ["long"] }],
  ["names under each other on a phone", "room", { [SKY]: [["forecast: [0.505, 0.35, 104]", "forecast: [0.36, 0.35, 104]"]] }, { sizes: ["m"], worlds: ["some"] }],
  ["names laid over each other in the close view", "close", { [SKY]: [["|| hits(r)) return;", ") return;"]] }, { sizes: ["m", "d"] }],
  ["a flight for a reader who asked for none", "calm", { [SKY]: [["if (instant || REDUCED.matches) { cam = b;", "if (instant) { cam = b;"]] }],
  ["another reader's words for a moment", "account", { [UI]: [["waiting = expected();", "waiting = false;"]] }],
  ["a page that waits for ever", "account", { [UI]: [["setTimeout(begin, 2500);", ""]] }],
];

for (const [name, check] of Object.entries(CHECKS)) {
  if (!wanted(name)) continue;
  const t0 = Date.now(), faults = await check();
  eq(faults, [], `${name}: ${faults.join("; ")}`);
  console.log(`  ${name} holds, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
const missed = [];
for (const [title, check, patch, options] of WRONG) {
  if (!wanted(check) && !wanted("planted")) continue;
  if (only.length && !only.includes("planted")) continue;
  planted++;
  const faults = await CHECKS[check]({ patch, ...(options || {}) });
  if (!faults.length) missed.push(`${title} (${check})`);
  else console.log(`  caught ${title}: ${faults[0].slice(0, 150)}`);
}
assert.deepEqual(missed, [], `planted wrong builds that passed: ${missed.join("; ")}`);
await browser.close();
console.log(`lab-home-render ok: ${checks} checks, ${planted} planted wrong builds caught`);
