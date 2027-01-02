import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { launch } from "./lib/browser.mjs";
import { COURSE_STAGE_BY_ID } from "../shared/stage-manifest.js";
import { SKILL_BY_ID } from "../shared/skill-manifest.js";
import { COURSE_TOPICS } from "../shared/course-seo.js";
import { grown, NEW } from "./lib/sky-grown.mjs";
import { COUNT } from "../scripts/build-lab-home.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, ".."), ORIGIN = "https://example.test";
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".html": "text/html; charset=utf-8" };
const SIZES = Object.freeze({ s: [320, 640], n: [360, 740], m: [390, 844], v: [768, 1024], t: [1024, 768], q: [1280, 720], l: [1366, 768], d: [1440, 900], x: [1920, 1080], w: [2560, 1440] });
const only = (process.env.LAB_ONLY || "").split(",").filter(Boolean), wanted = (name) => !only.length || only.includes(name);
const TODAY = "2026-12-22";
let checks = 0, planted = 0;
const eq = (got, want, words) => { checks++; assert.deepStrictEqual(got, want, words); };

const shelf = { window: {} };
for (const file of ["course-catalog.js", "skill-catalog.js", "skill-notes.js"]) vm.runInNewContext(readFileSync(path.join(ROOT, "assets/js", file), "utf8"), shelf);
const NOTED = shelf.window.SKILL_CATALOG.map((s, i) => ({ ...s, practice: shelf.window.Lab.notes.practice[i], diagnostic: shelf.window.Lab.notes.diagnostic[i], course: shelf.window.TOPIC_BY_ID[s.courseId].title }));
const meets = (word, ...fields) => NOTED.filter((s) => fields.some((field) => s[field].toLowerCase().includes(word))).map((s) => s.id).sort(), lone = (field) => { const others = ["title", "practice", "diagnostic", "course"].filter((f) => f !== field), word = NOTED.flatMap((s) => s[field].toLowerCase().match(/[a-z]{6,}/g) || []).find((w) => !meets(w, ...others).length); return [word, meets(word, field)]; };
const PATHS = shelf.window.LEARNING_PATHS, KALMAN = NOTED.filter((s) => [s.title, s.practice, s.diagnostic, shelf.window.TOPIC_BY_ID[s.courseId].title].join(" ").toLowerCase().includes("kalman")), bare = vm.createContext({ console });
vm.runInContext(readFileSync(path.join(ROOT, "assets/js/lab-sky.js"), "utf8"), bare);
const NAMES = vm.runInContext("globalThis.__LabSkyTest.NAMES", bare), SHORT = Object.fromEntries(shelf.window.TOPIC_META.map((t) => [t.id, NAMES[t.id] || t.shortTitle])), ADVANCED = shelf.window.TOPIC_META.filter((t) => t.level === "Advanced").length;
const TITLE = Object.fromEntries(shelf.window.SKILL_CATALOG.map((s) => [s.id, s.title]));
const LINKED = Object.fromEntries(COURSE_TOPICS.map((t) => [t.id, new Set()]));
for (const s of shelf.window.SKILL_CATALOG) for (const p of s.after || []) { const a = SKILL_BY_ID[p].courseId, b = s.courseId; if (a !== b) { LINKED[a].add(b); LINKED[b].add(a); } }
const LESSONS = {};
for (const lesson of Object.values(COURSE_STAGE_BY_ID)) (LESSONS[lesson.courseId] ||= [])[lesson.index] = lesson;
const upto = (n) => Array.from({ length: n }, (_, i) => i);
const ALL = { lessons: Object.keys(COURSE_STAGE_BY_ID).length, skills: Object.keys(SKILL_BY_ID).length, courses: COURSE_TOPICS.length };
const starsOf = (id) => Object.values(SKILL_BY_ID).filter((s) => s.courseId === id).sort((a, b) => a.order - b.order).map((s) => s.id), lessonsOf = (skill) => LESSONS[SKILL_BY_ID[skill].courseId].filter((l) => l.skillIds[0] === skill);
const next = (id, index) => [`Next, lesson ${index + 1}.`, `${LESSONS[id][index].estimatedMinutes} minutes. A right answer without a hint lights a star.`];
const held = (level, dueDay = "2027-01-20") => ({ level, dueDay, attempts: 6, correct: 5, lastResult: true, lastAttemptId: "seed", updatedAt: 1 });
const all = Object.fromEntries(COURSE_TOPICS.map((t) => [t.id, { done: upto(LESSONS[t.id].length) }]));
const ols = ["least-squares-geometry", "coefficient-interpretation", "matrix-estimator", "sampling-uncertainty", "t-inference", "gauss-markov", "robust-standard-errors"].map((k) => "ols." + k);
for (const id of ols) assert(SKILL_BY_ID[id], id);

const APART = ["panel", "gmm", "var", "coint", "financial", "logit"].map((id) => starsOf(id)[3]), many = (id) => LESSONS[id].length;
const WORLDS = {
  fresh: {},
  apart: { progress: { ols: { done: upto(2) } }, mastery: { [APART[0]]: held(5), [APART[1]]: held(3), [APART[2]]: held(1), [APART[4]]: held(3, TODAY), [APART[5]]: held(2, "2026-12-01") } },
  some: {
    progress: { foundations: all.foundations, ols: all.ols, mle: { done: upto(23) }, did: { done: upto(4) } },
    mastery: { [ols[0]]: held(5), [ols[1]]: held(3), [ols[2]]: held(1), [ols[3]]: held(3, TODAY), [ols[4]]: held(2, "2026-12-01") },
    gamify: { points: 0, streak: 4, last: TODAY },
  },
  long: { progress: { var: { done: upto(12) } } },
  asked: { mastery: { [ols[0]]: held(1), [ols[2]]: held(1), [ols[4]]: held(2) }, gamify: { points: 0, streak: 1, last: TODAY } },
  whole: { progress: all, mastery: Object.fromEntries(Object.keys(SKILL_BY_ID).map((id) => [id, held(5)])), gamify: { points: 0, streak: 40, last: TODAY } },
};
const doneIn = (world) => Object.values(WORLDS[world].progress || {}).reduce((sum, { done }) => sum + done.length, 0);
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

const SOON = `\n;(() => { ${readFileSync(path.join(HERE, "lib/sky-grown.mjs"), "utf8").replace(/export /g, "")}
  const { courses, skills } = grown(window.TOPIC_META, window.SKILL_CATALOG);
  window.TOPIC_META = courses; window.TOPIC_BY_ID = Object.fromEntries(courses.map((c) => [c.id, c])); window.SKILL_CATALOG = skills; window.SKILL_BY_ID = Object.fromEntries(skills.map((s) => [s.id, s]));
  window.COURSE_STAGE_POINTS = Object.fromEntries(courses.map((c) => [c.id, Array(c.stages).fill(10)]));
})();`;

const BARE = {
  "assets/js/light.js": [[`, ["bayes", "bayesian-econometrics", "Bayesian econometrics"]`, ""]],
  "lab/index.html": [[/\n *<div class="lb-idea" data-course="bayes"[^\n]*/.exec(readFileSync(path.join(ROOT, "lab/index.html"), "utf8"))[0], ""]],
};

const browser = await launch();
async function open(world = "fresh", { size = "d", patch = null, motion = false, api = null, seen = null, extra = null, wait = true, soon = false, forced = false, hold = null } = {}) {
  const [width, height] = SIZES[size] || size, touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch, reducedMotion: motion ? "no-preference" : "reduce", forcedColors: forced ? "active" : "none", timezoneId: "Europe/Istanbul" });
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
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== ORIGIN) return r.fulfill({ status: 404, body: "" });
    if (u.pathname.startsWith("/api/")) return api ? api(r, u) : r.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' });
    let key = decodeURIComponent(u.pathname).slice(1);
    if (existsSync(path.join(ROOT, key)) && statSync(path.join(ROOT, key)).isDirectory()) key = path.join(key, "index.html");
    if (!existsSync(path.join(ROOT, key))) return r.fulfill({ status: 404, body: "" });
    const type = MIME[path.extname(key)] || "application/octet-stream";
    if (hold && hold[key]) { await hold[key]; if (page.isClosed()) return; }
    if (soon && BARE[key]) return r.fulfill({ status: 200, contentType: type, body: once(readFileSync(path.join(ROOT, key), "utf8"), BARE[key], key) });
    if (soon && key === "assets/js/lab-suite.bundle.js") return r.fulfill({ status: 200, contentType: type, body: readFileSync(path.join(ROOT, key), "utf8") + SOON });
    return patch && patch[key] ? r.fulfill({ status: 200, contentType: type, body: once(readFileSync(path.join(ROOT, key), "utf8"), patch[key], key) }) : r.fulfill({ status: 200, contentType: type, path: path.join(ROOT, key) });
  });
  await page.goto(ORIGIN + "/lab/", { waitUntil: hold ? "commit" : "load" });
  if (!hold) await page.evaluate(() => document.fonts.ready);
  if (wait) await settled(page);
  return { page, ctx, errors };
}
const NOTES = "assets/js/skill-notes.js", SENT = Object.freeze({ status: 200, contentType: "text/javascript", body: readFileSync(path.join(ROOT, NOTES), "utf8") }), GONE = Object.freeze({ status: 404, body: "" });
async function late(world, answer, options) {
  const got = await open(world, { ...options, wait: false }), asked = [];
  let drawn = false;
  await told(got.page);
  got.page.on("load", () => { drawn = true; });
  await got.page.route(`**/${NOTES}*`, async (r) => { asked.push({ drawn, version: new URL(r.request().url()).search }); const reply = await answer(asked.length); if (!got.page.isClosed()) await r.fulfill(reply); });
  await got.page.reload({ waitUntil: "domcontentloaded" });
  await got.page.waitForLoadState("load", { timeout: 15000 }).catch(() => {});
  await settled(got.page);
  return { ...got, asked };
}
const asTyped = (s) => !/['^\]]|beta/.test(s.practice), leads = (own) => { const minutes = own.reduce((n, l) => n + l.estimatedMinutes, 0); return own.length > 1 ? `${own.length} lessons, ${minutes} minutes in all.` : `1 lesson, ${minutes} minutes.`; };
const told = (page) => page.waitForFunction(() => window.Lab && window.Lab.notes, null, { timeout: 8000 });
const settled = async (page) => {
  await page.waitForFunction(() => { const sky = window.Lab && window.Lab.sky && window.Lab.sky.of(document.querySelector("#sky")), account = window.Auth && window.Auth.status && window.Auth.status(); return document.querySelector("#academyDashboard").getAttribute("aria-busy") === "false" && sky && !sky.busy() && account && account !== "checking" && account !== "syncing"; }, null, { timeout: 15000 });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};
const texts = (page, ...ids) => page.evaluate((list) => list.map((id) => { const el = document.getElementById(id); return el.hidden || !el.offsetParent ? null : el.innerText.replace(/\s+/g, " ").trim(); }), ids);
const glow = (page, ids, r = 8) => page.evaluate(([list, r]) => {
  const cv = document.querySelector(".sky-cv"), g = cv.getContext("2d"), k = cv.width / cv.clientWidth, sky = window.Lab.sky.of(document.querySelector("#sky"));
  return list.map((id) => { const [x, y] = sky.at(id), n = Math.round(2 * r * k), d = g.getImageData(Math.round((x - r) * k), Math.round((y - r) * k), n, n).data, sum = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += d[i + c] * d[i + 3] / 255; return { light: sum[0] + sum[1] + sum[2], warm: sum[0] / Math.max(1, sum[2]) }; });
}, [ids, r]);

const ROOM = (least) => {
  const out = [], W = innerWidth, H = innerHeight, box = (el) => el.getBoundingClientRect(), hit = (a, b, m = 0) => a.left < b.right + m && a.right > b.left - m && a.top < b.bottom + m && a.bottom > b.top - m, top = box(document.querySelector("#sky"));
  if (document.documentElement.scrollWidth > W + 1) out.push(`the page is ${document.documentElement.scrollWidth} px wide`);
  const words = [...document.querySelectorAll("#skyWords > *")].filter((e) => e.offsetParent && getComputedStyle(e).visibility !== "hidden" && box(e).height > 2).map(box), names = [...document.querySelectorAll(".sky-n")].filter((n) => Number(getComputedStyle(n).opacity) > 0.05), sky = window.Lab.sky.of(document.querySelector("#sky"));
  for (const s of window.SKILL_CATALOG) { const [x, y] = sky.at(s.id), p = { left: top.left + x, right: top.left + x, top: top.top + y, bottom: top.top + y }; if (words.some((w) => hit(p, w, 5))) out.push(`${s.id} stands in the words`); if (p.left < 0 || p.right > W) out.push(`${s.id} stands outside`); }
  names.forEach((n, i) => { const b = box(n); if (b.left < 0 || b.right > W) out.push(`${n.textContent} is cut`); if (words.some((w) => hit(b, w))) out.push(`${n.textContent} stands in the words`); names.slice(i + 1).forEach((o) => { if (hit(b, box(o))) out.push(`${n.textContent} and ${o.textContent}`); }); });
  if (names.length < least) out.push(`${names.length} names`);
  const foot = box(document.querySelector(".lb-foot"));
  if (words.some((w) => w.bottom > foot.top + 12)) out.push("the words run into the paths");
  const cta = box(document.querySelector("#heroPrimaryCta")), tabs = [...document.querySelectorAll(".pill")].map(box).find((b) => b.top > H / 2);
  if (cta.height < 44 || cta.bottom > (tabs ? tabs.top : H) + 1 || cta.right > W) out.push(`the one control is off the first screen: ${Math.round(cta.bottom)}`);
  for (const e of document.querySelectorAll("#skyPaths button, #skyList, .session-control select, .rows a, .rows button, #filterMore")) if (e.offsetParent && box(e).height < 43.5) out.push(`${e.id || e.textContent.slice(0, 20)} is ${box(e).height} px high`);
  return out;
};

const slowAccount = async (r) => { await new Promise((done) => setTimeout(done, 800)); await r.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' }); };

const CHECKS = {
  async words({ patch } = {}) {
    const out = [], say = (page, want, name) => texts(page, "academyTitle", "skyNote", "skySay", "dashboardSummary", "heroPrimaryCta", "skyAside", "figLessons", "figSkills", "figDays", "figPoints").then((got) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`${name}: ${JSON.stringify(got)}`); });
    const fresh = await open("fresh", { patch });
    await say(fresh.page, ["Econometrics Lab", null, "Nothing is lit yet.", "Begin with Foundations, lesson 1. Python runs in the page.", "Start Foundations · lesson 1", "Find your level", "", "", "", ""], "a new reader, who meets no row of zeros");
    out.push(...fresh.errors);
    await fresh.ctx.close();
    const some = await open("some", { patch });
    if (TITLE[LESSONS.mle[23].skillIds[0]] !== "Likelihood identification") out.push("the world's own sums are wrong");
    await say(some.page, ["Econometrics Lab", null, ...next("mle", 23), "Continue Likelihood · lesson 24", "2 skills due today", `${doneIn("some")} of ${ALL.lessons}`, `5 of ${ALL.skills}`, "4", pointsOf("some")], "a reader under way");
    const links = await some.page.evaluate(() => ["heroPrimaryCta", "skyAside", "skyPlay"].map((id) => document.getElementById(id).getAttribute("href")));
    if (JSON.stringify(links) !== JSON.stringify(["/lab/maximum-likelihood-numerical-econometrics/#s23", "/lab/challenge/", "/lab/maximum-likelihood-numerical-econometrics/#play"])) out.push("the links of a reader under way: " + links);
    out.push(...some.errors);
    await some.ctx.close();
    const long = await open("long", { patch });
    await say(long.page, ["Econometrics Lab", null, ...next("var", 12), "Continue VAR · lesson 13", null, `12 of ${ALL.lessons}`, `0 of ${ALL.skills}`, "0", pointsOf("long")], "a reader of one course");
    await long.ctx.close();
    const asked = await open("asked", { patch });
    await say(asked.page, ["Econometrics Lab", null, "3 stars lit.", "Begin with Foundations, lesson 1. Python runs in the page.", "Start Foundations · lesson 1", "Find your level", "", "", "", ""], "a reader who began with the challenge");
    await asked.ctx.close();
    const whole = await open("whole", { patch });
    await say(whole.page, ["Econometrics Lab", null, "Every star is lit.", "Recall keeps them lit.", "Review OLS", null, `${ALL.lessons} of ${ALL.lessons}`, `${ALL.skills} of ${ALL.skills}`, "40", pointsOf("whole")], "a reader who has done it all");
    await whole.ctx.close();
    const placed = await open("fresh", { patch, extra: { placement: { band: "applied", score: 9, total: 15, completedDay: "2026-07-15", recommendedTopic: "did" } } });
    await say(placed.page, ["Econometrics Lab", null, "Nothing is lit yet.", "Your applied diagnostic result recommends DiD first.", "Start DiD · lesson 1", "Retake diagnostic", "", "", "", ""], "a reader who took the diagnostic");
    await placed.ctx.close();
    return out;
  },

  async light({ patch } = {}) {
    const out = [], apart = await open("apart", { patch }), stars = await glow(apart.page, APART), [five, three, one, dark, due, late] = stars;
    await apart.ctx.close();
    const { page, ctx, errors } = await open("some", { patch, api: slowAccount });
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
    const seen = { done: { foundations: marks(many("foundations"), many("foundations")), ols: marks(many("ols") - 2, many("ols")), mle: marks(23, many("mle")), did: marks(4, many("did")) }, level: { [ols[0]]: 3, [ols[1]]: 3, [ols[2]]: 1, [ols[3]]: 3 } };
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
    if (again.done.ols !== marks(many("ols"), many("ols")) || again.level[ols[4]] !== 2) out.push("the sky remembers what it has shown");
    out.push(...errors);
    await ctx.close();
    const gone2 = await open("some", { patch, seen });
    if ((await texts(gone2.page, "skyNote"))[0] !== say) out.push("the note before a reset");
    await gone2.page.locator("#resetProgressBtn").click();
    await gone2.page.locator("#resetConfirm").click();
    await gone2.page.waitForFunction(() => !document.querySelector("#resetDialog").open && document.querySelector("#skySay").textContent === "Nothing is lit yet.", null, { timeout: 6000 }).catch(() => out.push("a confirmed reset does not darken the sky"));
    const [left] = await texts(gone2.page, "skyNote");
    if (left !== null) out.push(`after a reset the note still counts: ${left}`);
    out.push(...gone2.errors);
    await gone2.ctx.close();
    return out;
  },

  async greets({ patch } = {}) {
    const out = [], script = "assets/js/lab-ui.js", never = new Promise(() => {}), t0 = Date.now();
    const seen = (page) => page.evaluate(() => { const at = (q) => getComputedStyle(document.querySelector(q)).visibility; return { name: at("#academyTitle"), words: ["#skySay", "#dashboardSummary", "#heroPrimaryCta"].map(at).join(), say: document.querySelector("#skySay").textContent, age: document.timeline.currentTime }; });
    const drawn = (page) => page.waitForFunction(() => document.querySelector("#skySay") && [...document.styleSheets].some((s) => /site-lab\.css/.test(s.href || "")), null, { timeout: 8000 });
    let free;
    const late = await open("some", { patch, wait: false, hold: { [script]: new Promise((resolve) => { free = resolve; }) } });
    await drawn(late.page);
    const early = await seen(late.page);
    checks += 4;
    if (early.age < 2900 && (early.name !== "visible" || early.words !== "hidden,hidden,hidden")) out.push(`a reader under way is greeted as a stranger until the page knows better: ${JSON.stringify(early)}`);
    if (early.age >= 2900) out.push(`the machine was too slow to look: ${Date.now() - t0} ms`);
    free();
    await settled(late.page);
    const own = await seen(late.page);
    if (own.words !== "visible,visible,visible" || own.say.replace(/\s+/g, " ") !== next("mle", 23)[0]) out.push(`then the words are the reader's own: ${JSON.stringify(own)}`);
    out.push(...late.errors);
    await late.ctx.close();
    const mute = await open("fresh", { patch, wait: false, hold: { [script]: never } });
    await drawn(mute.page);
    await mute.page.waitForFunction(() => getComputedStyle(document.querySelector("#skySay")).visibility === "visible", null, { timeout: 6000 }).catch(() => out.push("a script that never comes leaves the Lab without a word"));
    await mute.ctx.close();
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } }), plain = await ctx.newPage();
    await plain.route("**/*", (r) => { const key = decodeURIComponent(new URL(r.request().url()).pathname).slice(1), file = path.join(ROOT, key, key.endsWith("/") ? "index.html" : ""); return existsSync(file) && statSync(file).isFile() ? r.fulfill({ status: 200, contentType: MIME[path.extname(file)] || "application/octet-stream", body: patch && patch[key] ? once(readFileSync(file, "utf8"), patch[key], key) : readFileSync(file) }) : r.fulfill({ status: 404, body: "" }); });
    await plain.goto(ORIGIN + "/lab/", { waitUntil: "load" });
    if (!(await plain.locator("#skySay").isVisible()) || !(await plain.locator("#heroPrimaryCta").isVisible())) out.push("a reader without scripts has no first words");
    await ctx.close();
    return out;
  },

  async below({ patch, sizes = ["m", "t", "d", "w"] } = {}) {
    const out = [];
    for (const size of sizes) {
      const { page, ctx, errors } = await open("some", { size, patch });
      checks += 3;
      const got = await page.evaluate(() => {
        const box = (n) => { const r = n.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top + scrollY), b: Math.round(r.bottom + scrollY) }; }, host = document.querySelector(".lb-more"), pad = getComputedStyle(host), room = box(host);
        return { name: [...host.children].map((s) => s.querySelector("h2").textContent), at: [...host.children].map(box), foot: [...host.children].map((s) => { const list = s.querySelector(".rows"); return list ? box(list.lastElementChild).b : 0; }), work: [...document.querySelectorAll("#projectGrid > li")].map(box), l: Math.round(room.l + parseFloat(pad.paddingLeft)), r: Math.round(room.r - parseFloat(pad.paddingRight)), wide: document.documentElement.scrollWidth - innerWidth };
      });
      const [today, paths, work, own] = got.at, near = (a, b, d = 2) => Math.abs(a - b) <= d, say = JSON.stringify(got);
      if (got.name.join() !== "Today,Guided paths,Projects,Account" || got.wide > 0) out.push(`${size}: the lists in their order: ${say}`);
      if (size === "m") { if (![today, paths, work, own].every((b, i, list) => near(b.l, got.l) && near(b.r, got.r) && (!i || b.t > list[i - 1].b))) out.push(`${size}: one list under the other: ${say}`); }
      else if (size === "w") { if (!near(today.t, paths.t) || !near(paths.t, work.t) || !near(got.foot[0], got.foot[1]) || !near(got.foot[1], got.foot[2]) || !near(work.r, got.r)) out.push(`${size}: three lists that begin and end together: ${say}`); }
      else if (!near(today.t, paths.t) || !near(got.foot[0], got.foot[1]) || !near(paths.r, got.r) || !got.work.every((b) => near(b.t, got.work[0].t)) || !near(got.work[2].r, got.r)) out.push(`${size}: two lists that end together, the projects side by side: ${say}`);
      if (size !== "m" && (own.t < Math.max(paths.b, work.b) || !near(own.l, got.l) || !near(own.r, got.r) || own.b - own.t > 140)) out.push(`${size}: the account is one line at the foot: ${say}`);
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async rest({ patch } = {}) {
    const out = [], ink = {};
    for (const size of ["d", "w"]) {
      const { page, ctx, errors } = await open("fresh", { size, patch });
      ink[size] = await page.evaluate(() => { const cv = document.querySelector(".sky-cv"), d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data, all = []; for (let i = 3; i < d.length; i += 4) if (d[i] >= 10 && d[i] <= 90) all.push(d[i]); all.sort((a, b) => a - b); return all[Math.floor(all.length * 0.9)] || 0; });
      out.push(...errors);
      await ctx.close();
    }
    checks++;
    if (process.env.LAB_SAY) console.log("  the ink of an unlit line", JSON.stringify(ink));
    if (!(ink.d >= 20 && ink.w >= 1.25 * ink.d)) out.push(`on a large screen the resting lines are drawn with more light: ${JSON.stringify(ink)}`);
    return out;
  },

  async dream({ patch } = {}) {
    const out = [], watched = async (world) => {
      const { page, ctx, errors } = await open(world, { patch, motion: true, wait: false });
      const got = await page.evaluate(async () => {
        const cv = document.querySelector(".sky-cv"), g = cv.getContext("2d", { willReadFrequently: true }), sky = window.Lab.sky.of(document.querySelector("#sky")), id = window.SKILL_CATALOG.find((s) => s.courseId === "gmm" && s.order === 4).id, t0 = performance.now();
        const light = () => { const [x, y] = sky.at(id), k = cv.width / cv.clientWidth, d = g.getImageData(Math.round((x - 6) * k), Math.round((y - 6) * k), Math.round(12 * k), Math.round(12 * k)).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] * d[i + 3] / 255; return sum; };
        let most = 0;
        do { await new Promise((r) => requestAnimationFrame(r)); most = Math.max(most, light()); } while ((sky.busy() || performance.now() - t0 < 600) && performance.now() - t0 < 12000);
        await new Promise((r) => setTimeout(r, 200));
        return { most, end: light(), busy: sky.busy() };
      });
      out.push(...errors);
      await ctx.close();
      return got;
    };
    checks += 3;
    const first = await watched("fresh"), other = await watched("some");
    if (!(first.most > 6 * first.end)) out.push(`a new reader sees the whole sky lit once, then dark: ${JSON.stringify(first)}`);
    if (first.busy || other.busy) out.push("and the sky comes to rest");
    if (!(other.most < 1.5 * other.end)) out.push(`a reader under way sees only what is lit: ${JSON.stringify(other)}`);
    return out;
  },

  async links({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch });
    const near = async (id) => { await page.evaluate((id) => document.querySelector(`[data-skill^="${id}."]`).click(), id); await settled(page); return page.evaluate(() => [...document.querySelectorAll(".sky-g-e")].map((e) => { const b = e.getBoundingClientRect(); return [e.textContent, b.left + b.width / 2, b.top + b.height / 2]; })); };
    checks += 4;
    const ends = await near("forecast"), names = ends.map((e) => e[0]);
    if (!names.includes("Financial") || !names.some((n) => n === "Foundations" || n === "OLS") || names.some((n) => !["Foundations", "OLS", "Financial", "VAR", "Cointegration"].includes(n))) out.push(`a constellation names what it rests on and what it opens: ${names}`);
    const go = ends.find((e) => e[0] === "Financial");
    if (go) { await page.mouse.click(go[1], go[2]); await settled(page); }
    const [note] = await texts(page, "skyNote");
    if (!(note || "").startsWith(`Financial, 1 of ${starsOf("financial").length}`)) out.push(`a press on the name goes there: ${note}`);
    const others = () => page.evaluate(() => { const cv = document.querySelector(".sky-cv"), g = cv.getContext("2d"), sky = window.Lab.sky.of(document.querySelector("#sky")); let n = 0; for (const s of window.SKILL_CATALOG) { if (s.courseId === sky.focus()) continue; const [x, y] = sky.at(s.id); if (x < 4 || y < 4 || x > cv.clientWidth - 4 || y > cv.clientHeight - 4) continue; const k = cv.width / cv.clientWidth, d = g.getImageData(Math.round((x - 2) * k), Math.round((y - 2) * k), 4, 4).data; if (Math.max(...d.filter((v, i) => i % 4 === 3)) > 40) n++; } return n; });
    let told = 0, of = 0, lone = await others();
    for (const { id } of COURSE_TOPICS) { const seen = new Set((await near(id)).map((e) => e[0])); lone += await others(); for (const other of LINKED[id]) { of++; if (seen.has(SHORT[other])) told++; } }
    if (process.env.LAB_SAY) console.log("  the courses a close view names", told, "of", of);
    if (lone) out.push(`one constellation stands alone in the close view: ${lone} other stars`);
    if (told < 0.8 * of) out.push(`a close view names the courses it leans on and leads to: ${told} of ${of}`);
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async flick({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch, size: "m" }), cdp = await ctx.newCDPSession(page);
    const finger = async (points, step = 8) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: points[0][0], y: points[0][1] }] }); for (const [x, y] of points.slice(1)) { await page.waitForTimeout(step); await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }); } await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
    const line = (x0, y0, x1, y1) => Array.from({ length: 9 }, (_, i) => [x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8]);
    const on = () => page.evaluate(() => window.Lab.sky.of(document.querySelector("#sky")).focus());
    const starAt = (id) => page.evaluate((id) => { const b = document.querySelector("#sky").getBoundingClientRect(), [x, y] = window.Lab.sky.of(document.querySelector("#sky")).at(id); return [b.left + x, b.top + y]; }, id);
    checks += 6;
    const { result } = await cdp.send("Runtime.evaluate", { expression: 'document.querySelector(".sky-cv")' }), blocks = async () => (await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId })).listeners.filter((l) => /^touch/.test(l.type) && !l.passive).map((l) => l.type).join();
    await finger(line(300, 250, 80, 256));
    if ((await on()) !== null) out.push("a flick over the whole sky changes nothing");
    await page.evaluate(() => { document.querySelector("[data-skill^='mle.']").click(); });
    await settled(page);
    await page.evaluate(() => document.querySelector("#skyBack").click());
    await settled(page);
    if (await blocks()) out.push(`over the whole sky a scroll never waits for the script: ${await blocks()}`);
    await page.evaluate(() => document.querySelector("[data-skill^='mle.']").click());
    await settled(page);
    await finger(line(300, 250, 80, 256));
    if ((await on()) !== "logit") out.push(`a flick to the left turns to the next course: ${await on()}`);
    await page.waitForTimeout(100);
    const third = Object.values(SKILL_BY_ID).find((s) => s.courseId === "logit" && s.order === 5).id, [x, y] = await starAt(third);
    await finger([[x, y]]);
    await page.waitForTimeout(250);
    const [say] = await texts(page, "skySay");
    if (say !== TITLE[third]) out.push(`a tap right after a flick counts: ${say}`);
    await finger(line(80, 250, 300, 244));
    if ((await on()) !== "mle") out.push(`to the right, the course before: ${await on()}`);
    const top = await page.evaluate(() => scrollY);
    await finger(line(200, 420, 206, 120), 16);
    await page.waitForTimeout(500);
    if ((await on()) !== "mle" || (await page.evaluate(() => scrollY)) < top + 120) out.push(`a finger that goes up scrolls the page: ${await page.evaluate(() => scrollY)}`);
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async leave({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch, motion: true });
    await page.evaluate(() => addEventListener("pageswap", (event) => {
      const place = (n) => { const b = n.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, host = document.querySelector("#sky"), next = window.SKILL_CATALOG.find((s) => s.title === "Likelihood identification").id, at = window.Lab.sky.of(host).at(next), box = host.getBoundingClientRect();
      localStorage.setItem("left", JSON.stringify({ moves: !!event.viewTransition, named: [...document.querySelectorAll("*")].filter((n) => getComputedStyle(n).viewTransitionName === "site-here").map(place), star: [box.left + at[0], box.top + at[1]] }));
    }));
    await page.locator(".pill a[href='/articles/']").first().click();
    await page.waitForURL("**/articles/");
    const told = JSON.parse(await page.evaluate(() => localStorage.getItem("left")) || "null");
    checks++;
    if (told && !told.moves) console.log("  this browser does not carry a change of page, so the star's flight is not seen here");
    else if (!told || told.named.length !== 1 || Math.hypot(told.named[0][0] - told.star[0], told.named[0][1] - told.star[1]) > 2) out.push(`the next star is the one point that travels to the next page: ${JSON.stringify(told)}`);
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
    if (stops.length !== 1 || own(stops[0]).join() !== "mle,4") out.push(`one stop for all the stars, on the next one: ${stops}`);
    await page.locator(".sky-s-i[tabindex='0']").first().focus();
    const spoken = await page.evaluate(() => document.activeElement.getAttribute("aria-label"));
    const mle = starsOf("mle").length, line = starsOf("ols").length, way = lessonsOf(LESSONS.mle[23].skillIds[0]);
    if (spoken !== `Likelihood identification. Likelihood, 4 of ${mle}. ${way.filter((l) => l.index < 23).length} of ${way.length} lessons`) out.push(`a star says its name, its place and its state: ${spoken}`);
    await page.keyboard.press("ArrowRight"); want(await here(), "mle", 5, "right");
    await page.keyboard.press("End"); want(await here(), "mle", mle, "end");
    await page.keyboard.press("Home"); want(await here(), "mle", 1, "home");
    await page.keyboard.press("ArrowLeft"); want(await here(), "ols", line, "left of the first star stands the course learned before");
    await page.keyboard.press("ArrowDown"); want(await here(), "mle", Math.min(line, mle), "down");
    await page.keyboard.press("ArrowUp"); want(await here(), "ols", Math.min(line, mle), "up");
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    checks += 5;
    const [say, note, cta, back] = await texts(page, "skySay", "skyNote", "heroPrimaryCta", "skyBack");
    const top = starsOf("ols").at(-1), steps = lessonsOf(top).length;
    if (say !== TITLE[top] || note !== `OLS, ${line} of ${line} ${steps} of ${steps} lessons` || !/^Lesson \d+ again$/.test(cta) || back !== "Whole sky") out.push(`a pressed star opens: ${[say, note, cta, back]}`);
    if ((await page.evaluate(() => document.querySelector("[aria-current='true'].sky-s-i")?.dataset.skill)) !== await here()) out.push("the pressed star is the current one");
    await page.keyboard.press("ArrowLeft"); want(await here(), "ols", line - 1, "left in the close view");
    if ((await texts(page, "skySay"))[0] !== TITLE[starsOf("ols").at(-2)]) out.push("the words follow the star in the close view");
    await page.keyboard.press("Escape");
    if ((await texts(page, "skySay"))[0] !== next("mle", 23)[0] || (await here()) !== "heroPrimaryCta") out.push("Escape gives the whole sky back and the focus to the one control");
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
    if (twin.rows.length !== ALL.skills || twin.courses.length !== ALL.courses) out.push(`THE TWIN OF THE SKY: ${ALL.skills} skills in ${ALL.courses} courses, not ${twin.rows.length} in ${twin.courses.length}`);
    const states = { "Least-squares geometry": "Mastered", "Coefficient interpretation": "Practicing", "The matrix OLS estimator": "Introduced", "Sampling uncertainty": "Due today", "t inference": "Due today", "Likelihood identification": ((way) => `${way.filter((l) => l.index < 23).length} of ${way.length} lessons`)(lessonsOf(LESSONS.mle[23].skillIds[0])), "Unit-root testing": "Not started" };
    for (const [name, state] of Object.entries(states)) if (byName[name] !== state) out.push(`${name}: ${byName[name]}`);
    if (!twin.courses.includes(`OLS|5 of ${starsOf("ols").length} lit`) || twin.courses[0] !== `Foundations|0 of ${starsOf("foundations").length} lit`) out.push(`the courses in learning order with their count: ${twin.courses.slice(0, 2)}`);
    await told(page);
    await page.fill("#globalSearch", "kalman");
    const found = await read();
    if (found.rows.length !== KALMAN.length || found.title !== `${KALMAN.length} of ${ALL.skills} skills` || found.rows[0][0] !== "Kalman filtering") out.push(`a search in the list: ${found.rows.length}, ${found.title}`);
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
    if (JSON.stringify(on) !== JSON.stringify({ chips: PATHS.map((_, i) => i === 1).join(), rows: PATHS.map((_, i) => i === 1).join(), names: PATHS[1].courses.map((id, i) => `${i + 1} ${SHORT[id]}`), kept: "causal", say: "Causal inference" })) out.push(`a chosen path is numbered, pressed and kept: ${JSON.stringify(on)}`);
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
    if (first.cards.join() !== [...PATHS[0].courses, ...COURSE_TOPICS.map((t) => t.id).filter((id) => !PATHS[0].courses.includes(id))].join() || first.told || first.filters) out.push(`the ideas in learning order, the filters behind one word: ${JSON.stringify(first)}`);
    await page.evaluate(() => { for (const s of document.querySelectorAll(".lb-still")) s.kept = true; });
    await page.locator("#filterMore").click();
    if (!(await seen()).filters) out.push("the word opens the filters");
    await page.selectOption("#levelFilter", "Advanced");
    const level = await seen();
    if (level.cards.length !== ADVANCED || level.count !== `${ADVANCED} courses` || !level.told || level.word !== "Filter, 1 on") out.push(`${ADVANCED} advanced courses: ${JSON.stringify(level)}`);
    await page.selectOption("#levelFilter", "all");
    await page.selectOption("#statusFilter", "in-progress");
    if ((await seen()).cards.join() !== "mle,did") out.push(`the courses under way: ${(await seen()).cards}`);
    await page.selectOption("#statusFilter", "all");
    await page.evaluate(() => document.dispatchEvent(new Event("iewt:synced")));
    await page.waitForTimeout(120);
    if (!(await page.evaluate(() => [...document.querySelectorAll(".lb-still")].length === window.TOPIC_META.length && [...document.querySelectorAll(".lb-still")].every((s) => s.kept)))) out.push("a picture is not begun again when progress is read again");
    await told(page);
    await page.fill("#courseSearch", "kalman");
    const hits = await page.evaluate(() => ({ skills: document.querySelectorAll("#skillHits .lb-star").length, rings: document.querySelector("#skillHits h3")?.textContent }));
    if (hits.skills !== Math.min(12, KALMAN.length) || hits.rings !== `${KALMAN.length} skill${KALMAN.length > 1 ? "s" : ""}`) out.push(`a search finds the skill, too: ${JSON.stringify(hits)}`);
    const empty = () => page.evaluate(() => [document.querySelectorAll("#labGrid .lb-idea").length, !document.querySelector("#courseEmptyState").hidden]);
    if (!(await empty())[0] || (await empty())[1]) out.push(`a course teaches the Kalman filter: ${await empty()}`);
    await page.fill("#courseSearch", "astrology");
    if ((await empty()).join() !== "0,true") out.push(`a search that finds nothing says so: ${await empty()}`);
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async waits({ patch, sizes = ["s", "m", "d"] } = {}) {
    const out = [], star = NOTED.filter(asTyped).reduce((a, b) => (b.practice.length > a.practice.length ? b : a)), way = leads(lessonsOf(star.id));
    for (const size of sizes) {
      let free;
      const gate = new Promise((go) => { free = () => go(SENT); }), { page, ctx, errors, asked } = await late("some", () => gate, { patch, size });
      const look = () => page.evaluate(() => { const of = (id) => document.getElementById(id), at = (id) => { const b = of(id).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round).join(); }; return { words: ["skySay", "skyNote", "dashboardSummary", "heroPrimaryCta"].map((id) => of(id).textContent), at: ["skySay", "skyNote", "heroPrimaryCta", "skyBack"].map(at).join(" ") }; });
      await page.evaluate((id) => document.querySelector(`[data-skill="${id}"]`).click(), star.id);
      await settled(page);
      const was = await look();
      free();
      await told(page).catch(() => out.push(`${size}: the notes never come`));
      const now = await look();
      checks += 6;
      if (was.words[2] !== way) out.push(`${size}: until the words are there the panel says what leads to the star: ${was.words[2]}`);
      if (now.words[2] !== star.practice) out.push(`${size}: then what the skill teaches: ${now.words[2]}`);
      if (was.words[0] !== star.title || /undefined|null|NaN/.test(was.words.concat(now.words).join(" "))) out.push(`${size}: the panel says ${JSON.stringify([was.words, now.words])}`);
      if (was.at !== now.at) out.push(`${size}: the panel moves when the words arrive: ${was.at} and ${now.at}`);
      const version = await page.evaluate(() => new URL(document.querySelector('script[src*="/lab-ui.js"]').src).search);
      if (!asked[0]?.drawn) out.push(`${size}: the notes travel before the first picture is drawn`);
      if (asked.length !== 1 || !/^\?v=\d+$/.test(version) || asked[0].version !== version) out.push(`${size}: the notes are asked for once, under the page's own version ${version}: ${JSON.stringify(asked)}`);
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async fails({ patch } = {}) {
    const out = [], star = NOTED.find((s) => s.courseId === "gmm" && asTyped(s)), { id } = star, own = lessonsOf(id), by = meets("kalman", "title", "course").length, more = { ...SENT, body: SENT.body.replace(/"(practice|diagnostic)":\[/g, '"$1":["A skill of tomorrow.",') };
    if (more.body.split("A skill of tomorrow.").length !== 3) out.push("the newer file is the old one");
    for (const [what, first] of [["gone", GONE], ["newer than the page", more]]) {
      let end, free;
      const gates = [new Promise((go) => { end = () => go(first); }), new Promise((go) => { free = () => go(SENT); })], { page, ctx, errors, asked } = await late("some", (n) => gates[Math.min(n, 2) - 1], { patch });
      const hold = (got, want, words) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`the file is ${what}, ${words}: ${JSON.stringify(got)}`); };
      const found = async (word) => { await page.fill("#globalSearch", word); return page.evaluate(() => [document.querySelector("#skillsTitle").textContent, document.querySelector("#skillMap .lb-none")?.textContent || document.querySelectorAll("#skillMap .lb-star").length]); };
      await page.fill("#courseSearch", "kalman");
      end();
      await page.waitForFunction(() => !document.querySelector('script[src*="/skill-notes.js"]'), null, { timeout: 4000 }).catch(() => out.push(`the file is ${what} and the page goes on waiting`));
      await page.waitForTimeout(200);
      hold([asked.length, await page.evaluate(() => document.querySelector("#skillHits h3")?.textContent)], [1, `${by} skill${by > 1 ? "s" : ""} by title`], "the library says how it looked and lets the network be");
      await page.locator("#skyList").click();
      hold(await found("astrology"), [`0 of ${ALL.skills} skills by title`, "No title matches \u201castrology\u201d."], "a search says what it looked through");
      hold(await found("kalman"), [`${by} of ${ALL.skills} skills by title`, by], "a title is still found");
      await page.locator("#skillsClose").click();
      await page.evaluate((id) => document.querySelector(`[data-skill="${id}"]`).click(), id);
      await settled(page);
      const panel = () => page.evaluate(() => { const cta = document.querySelector("#heroPrimaryCta"); return [document.querySelector("#skySay").textContent, document.querySelector("#dashboardSummary").textContent, cta.textContent, cta.getAttribute("href")]; }), way = [`Open lesson ${own[0].index + 1}`, `/lab/${COURSE_TOPICS.find((t) => t.id === "gmm").slug}/${own[0].index ? `#s${own[0].index}` : ""}`];
      hold(await panel(), [star.title, leads(own), ...way], "a star keeps its name, its place and its lesson");
      const stands = () => page.evaluate(() => ["skySay", "skyNote", "heroPrimaryCta"].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.top].map(Math.round).join(); }).join(" ")), stood = await stands();
      free();
      await page.waitForFunction((words) => document.querySelector("#dashboardSummary").textContent === words, star.practice, { timeout: 4000 }).catch(() => {});
      hold([asked.length, ...await panel()], [2, star.title, star.practice, ...way], "and the words are asked for again when a reader needs them");
      hold(await stands(), stood, "and nothing moves when they come at the second try");
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async finds({ patch } = {}) {
    const out = [], [verb, taught] = lone("practice"), [sign, seen] = lone("diagnostic");
    let free;
    const gate = new Promise((go) => { free = () => go(SENT); }), { page, ctx, errors } = await late("some", () => gate, { patch }), hold = (got, want, words) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`${words}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); };
    const list = (root) => page.evaluate((root) => [...document.querySelectorAll(root + " .lb-star")].map((b) => b.dataset.star).sort(), root), says = () => page.evaluate(() => [document.querySelector("#skillsTitle").textContent, document.querySelector("#skillMap .lb-none")?.textContent || null]), title = meets("kalman", "title", "course").length;
    await page.fill("#courseSearch", verb);
    hold([await list("#skillHits"), await page.locator("#skillHits").isVisible()], [[], false], `no title holds ${verb}`);
    await page.locator("#skyList").click();
    await page.fill("#globalSearch", sign);
    hold(await says(), [`0 of ${ALL.skills} skills so far`, `Looking for \u201c${sign}\u201d\u2026`], "a search that is not over says so");
    await page.fill("#globalSearch", "kalman");
    hold(await says(), [`${title} of ${ALL.skills} skills so far`, null], "the titles are there at once");
    await page.locator("#skillMap .lb-star").first().focus();
    const at = await page.evaluate(() => document.activeElement.dataset.star);
    free();
    await told(page);
    hold([await list("#skillMap"), await says()], [KALMAN.map((s) => s.id).sort(), [`${KALMAN.length} of ${ALL.skills} skills`, null]], "a search typed early is answered when the words arrive");
    hold(await page.evaluate(() => document.activeElement.dataset?.star), at, "and the reader's place in the list is kept");
    hold((await list("#skillHits")).length, Math.min(12, taught.length), "so is a search in the library");
    await page.fill("#globalSearch", verb);
    hold(await list("#skillMap"), taught, `a word of what a skill teaches finds it, ${verb}`);
    await page.fill("#globalSearch", sign);
    hold(await list("#skillMap"), seen, `a word of what to look at finds it, ${sign}`);
    await page.fill("#globalSearch", "astrology");
    hold(await says(), [`0 of ${ALL.skills} skills`, "No skill matches \u201castrology\u201d."], "and what is nowhere is nowhere");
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
      const faults = await page.evaluate(ROOM, Math.min(ALL.courses, size === "s" ? 12 : 14));
      out.push(...faults.map((f) => `${size} ${world}: ${f}`), ...errors);
      await ctx.close();
    }
    return out;
  },

  async soon({ patch, sizes = ["s", "m", "t", "d", "w"] } = {}) {
    const out = [], { courses, skills } = grown(COURSE_TOPICS.map((t) => ({ ...t, stages: LESSONS[t.id].length })), Object.values(SKILL_BY_ID)), lessons = courses.reduce((n, c) => n + c.stages, 0);
    for (const size of sizes) {
      const { page, ctx, errors } = await open("some", { size, patch, soon: true });
      checks += 3;
      const got = await page.evaluate(() => ({ list: document.querySelector("#skyList").textContent, title: document.querySelector("#coursesTitle").textContent, cards: document.querySelectorAll("#labGrid .lb-idea").length, stills: [...document.querySelectorAll("#labGrid .lb-idea")].filter((c) => c.querySelector(".sky-still, [data-film='on']")).length, lessons: document.querySelector("#figLessons").textContent, lit: document.querySelector("#figSkills").textContent, stops: document.querySelectorAll(".sky-s-i").length, plays: [...document.querySelectorAll("#labGrid .lb-idea")].every((c) => !!c.querySelector("[data-play]") === window.Light.ideas.some((i) => i.id === c.dataset.course)), bare: [...document.querySelectorAll("#labGrid .lb-idea")].filter((c) => !c.querySelector("[data-play]")).map((c) => c.dataset.course).join() }));
      const want = { list: `All ${skills.length} skills`, title: `${COUNT[courses.length]} ideas`, cards: courses.length, stills: courses.length, lessons: `${doneIn("some")} of ${lessons}`, lit: `5 of ${skills.length}`, stops: skills.length, plays: true, bare: "bayes" };
      if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`${size}: the page counts what the catalogue gives: ${JSON.stringify(got)}`);
      out.push(...(await page.evaluate(ROOM, size === "s" ? 11 : 14)).map((f) => `${size} grown: ${f}`));
      for (const id of [...Object.keys(NEW), "ols"]) {
        await page.evaluate((id) => document.querySelector(`[data-skill^="${id}."]`).click(), id);
        await settled(page);
        const near = await page.evaluate(() => { const sky = window.Lab.sky.of(document.querySelector("#sky")), tags = document.querySelectorAll(".sky-g-i").length; return { on: sky.focus(), tags }; });
        if (near.on !== id || near.tags < 6) out.push(`${size} ${id}: ${JSON.stringify(near)} in the close view`);
      }
      out.push(...errors);
      await ctx.close();
    }
    return out;
  },

  async close({ patch, sizes = ["m", "d", "w"] } = {}) {
    const out = [], least = { m: 6, d: 7, w: 7 };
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
          return { n: tags.length, out, chosen: tags.some((t) => t.textContent.replace("\n", " ") === document.querySelector("#skySay").textContent), busy: window.Lab.sky.of(document.querySelector("#sky")).busy() };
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
    const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.timeline === document.timeline).map((a) => `${a.animationName || a.transitionProperty || "a script"} on ${a.effect.target.className || a.effect.target.id}`));
    if (moving.length) out.push(`with reduced motion nothing moves but the reader's own scroll: ${moving}`);
    const flown = await page.evaluate(() => { document.querySelector("[data-skill^='gmm.']").click(); const sky = window.Lab.sky.of(document.querySelector("#sky")); return [sky.busy(), sky.focus()]; });
    if (flown[0] || flown[1] !== "gmm") out.push(`with reduced motion the camera is there at once: ${flown}`);
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async forced({ patch } = {}) {
    const out = [], { page, ctx, errors } = await open("some", { patch, forced: true });
    checks += 3;
    const seen = await page.evaluate(([lit, due]) => {
      const cv = document.querySelector(".sky-cv"), g = cv.getContext("2d"), k = cv.width / cv.clientWidth, sky = window.Lab.sky.of(document.querySelector("#sky")), probe = document.createElement("i"), ink = (name) => { probe.style.color = name; return getComputedStyle(probe).color.match(/\d+/g).slice(0, 3).map(Number).join(); };
      document.body.append(probe);
      const at = (id) => { const [x, y] = sky.at(id), d = g.getImageData(Math.round(x * k) - 1, Math.round(y * k) - 1, 3, 3).data; let top = 0; for (let i = 4; i < d.length; i += 4) if (d[i + 3] > d[top + 3]) top = i; return { ink: [d[top], d[top + 1], d[top + 2]].join(), strength: d[top + 3] / 255 }; };
      const dark = window.SKILL_CATALOG.find((s) => s.courseId === "panel" && s.order === 3).id;
      return { lit: at(lit), due: at(due), dark: at(dark), text: ink("CanvasText"), mark: ink("Highlight"), ground: ink("Canvas") };
    }, [ols[0], ols[4]]);
    if (seen.lit.ink !== seen.text || seen.lit.strength < 0.9) out.push(`with forced colours a lit star has the ink of the text: ${JSON.stringify(seen)}`);
    if (seen.due.ink !== seen.mark) out.push(`and one due the ink of a mark: ${JSON.stringify(seen)}`);
    if (seen.dark.ink !== seen.text || seen.dark.strength < 0.5) out.push(`and a dark star can be seen: ${JSON.stringify(seen.dark)}`);
    out.push(...errors);
    await ctx.close();
    return out;
  },

  async account({ patch } = {}) {
    const out = [], user = { id: "g_reader", name: "A Reader", email: "" };
    const reply = (r, body, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const boot = { user, progress: { foundations: all.foundations, ols: { done: upto(2) } }, stats: { points: 15, streak: 2, last: TODAY }, mastery: {}, stableProgress: {}, skillMastery: { [ols[0]]: held(4) }, preferences: { activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 }, projects: {}, placement: null, generation: 0 };
    let free;
    const gate = new Promise((resolve) => { free = resolve; });
    const late = await open("fresh", { patch, wait: false, extra: { owner: "user:g_reader" }, api: async (r, u) => { if (u.pathname === "/api/v2/bootstrap") { await gate; return reply(r, boot); } return reply(r, u.pathname === "/api/v2/preferences" ? { ok: true, preferences: boot.preferences, generation: 0 } : { ok: true, user, generation: 0 }); } });
    const state = () => late.page.evaluate(() => ({ words: getComputedStyle(document.querySelector("#skyWords")).visibility, say: document.querySelector("#skySay").textContent.replace(/\s+/g, " "), account: document.querySelector("#account").innerText.replace(/\s+/g, " ").trim() }));
    checks += 3;
    const held1 = await state();
    if (held1.words !== "hidden") out.push(`the words of a known reader wait for the account: ${JSON.stringify(held1)}`);
    free();
    await late.page.waitForFunction(() => window.Auth.status() === "ready" && window.Auth.isSignedIn());
    await settled(late.page);
    await late.page.waitForFunction(() => /^Next/.test(document.querySelector("#skySay").textContent) && !/Synchronizing/.test(document.querySelector("#account").textContent), null, { timeout: 8000 }).catch(() => {});
    const ready = await state();
    if (ready.words !== "visible" || ready.say !== next("ols", 2)[0] || !/^A Reader Progress syncs across your devices\. Sign out Reset progress$/.test(ready.account)) out.push(`then the page is the reader's: ${JSON.stringify(ready)}`);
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
  ["the next star's name for the next lesson", "words", { [UI]: [['"Next, lesson\\u00a0" + (m.active.firstOpen + 1) + "."', '"Next, " + m.next.title + "."']] }],
  ["nothing lit beside three lit stars", "words", { [UI]: [['lit ? plural(lit, "star") + " lit." : "Nothing is lit yet."', '"Nothing is lit yet."']] }],
  ["news of what a reset took away", "news", { [UI]: [["      fresh = null;\n      delete dialog", "      delete dialog"]] }],
  ["a stranger's greeting for a moment", "greets", { [SHEET]: [["@media (scripting: enabled) {", "@media (scripting: initial-only) {"]] }],
  ["words that wait for ever", "greets", { [SHEET]: [[" animation: lb-late 1ms 3s forwards;", ""]] }],
  ["words that need a script to be seen", "greets", { [SHEET]: [["@media (scripting: enabled) {\n  .lb-sky[aria-busy=\"true\"] .lb-w:not(.is-held) > :not(.eye, .lb-fig) { visibility: hidden; animation: lb-late 1ms 3s forwards; }", "@media all {\n  .lb-sky[aria-busy=\"true\"] .lb-w:not(.is-held) > :not(.eye, .lb-fig) { visibility: hidden; animation: lb-late 1ms 9s forwards; }"]] }],
  ["the first course instead of the one under way", "words", { [UI]: [["const active = running || states", "const active = states"]] }],
  ["every star equally bright", "light", { [SKY]: [["const k = Math.max(0.2, lv / 5)", "const k = 0.6"]] }],
  ["a skill due in white", "light", { [SKY]: [['which = s.due ? "amber" : "white"', 'which = "white"']] }],
  ["the light on another star", "light", { [UI]: [["next: m.next ? m.next.id : null", "next: SKILLS[0].id"]] }],
  ["lists that end where they like", "below", { [SHEET]: [["  .lb-more .rows { flex: 1; display: grid; grid-auto-rows: 1fr; }\n", ""]] }, { sizes: ["d"] }],
  ["an account that hangs in a corner", "below", { [SHEET]: [["  .lb-more > :is(.lb-work, .lb-own) { grid-column: 1 / -1; }", "  .lb-more > .lb-work { grid-column: 1 / -1; }"]] }, { sizes: ["d"] }],
  ["neighbours named at one place only", "links", { [SKY]: [["[0.5, 1, 0, 1.15, -0.15].flatMap((k) => [0.5, 1, 0].map((up)", "[0.5].flatMap((k) => [0.5].map((up)"]] }],
  ["a large sky as faint as a small one", "rest", { [SKY]: [["const rest = 1 + 3 * (big - 1);", "const rest = 1;"]] }],
  ["a sky that never rests", "light", { [SKY]: [["      if (more) wake();\n", "      wake();\n"]] }],
  ["news told on every visit", "news", { [UI]: [["if (!same) store().setSkySeen(now);", ""]] }],
  ["news counted as lessons only", "news", { [UI]: [["if (level > (seen.level[id] || 0)) stars.push", "if (false) stars.push"]] }],
  ["a promise that is never shown", "dream", { [SKY]: [["dream = !Object.values(light.stars).some((s) => s.lit || s.done);", "dream = false;"]] }],
  ["a promise to a reader under way", "dream", { [SKY]: [["dream = !Object.values(light.stars).some((s) => s.lit || s.done);", "dream = true;"]] }],
  ["links without a name", "links", { [SKY]: [["        ends.push({ x: r.x + w / 2, y: r.y + h / 2, id: other });\n", "        continue;\n"]] }],
  ["a name that leads nowhere", "links", { [SKY]: [["let id = end ? end.id : nearest", "let id = nearest"]] }],
  ["other constellations in the close view", "links", { [SKY]: [["id !== on_ ? 1 - zoom : 1);", "id !== on_ ? 1 - 0.5 * zoom : 1);"]] }],
  ["two points that travel", "leave", { [UI]: [['point.style.viewTransitionName = on ? "none" : "";', ""]] }],
  ["a flick that turns the wrong way", "flick", { [SKY]: [["turn(dx < 0 ? 1 : -1);", "turn(dx < 0 ? -1 : 1);"]] }],
  ["a finger that cannot scroll", "flick", { [SKY]: [["if (grip.side < 1) return;", ""]] }],
  ["a flick that eats the next tap", "flick", { [SKY]: [["      e.preventDefault();\n      if (focus && !grip.done", "      if (focus && !grip.done"]] }],
  ["a scroll that waits for the script", "flick", { [SKY]: [['if (options.pick && focus) canvas.addEventListener("touchmove", pulled, { passive: false });', 'if (options.pick) canvas.addEventListener("touchmove", pulled, { passive: false });']] }],
  ["84 stops for the keyboard", "keys", { [SKY]: [["        b.tabIndex = -1;\n", "        b.tabIndex = 0;\n"]] }],
  ["arrows that lose the row", "keys", { [SKY]: [['if (e.key === "ArrowDown") to = beside(1)[Math.min(i, beside(1).length - 1)]', 'if (e.key === "ArrowDown") to = beside(1)[0]']] }],
  ["Escape that leaves the reader in a course", "keys", { [UI]: [['event.key === "Escape" && !document', 'event.key === "Esc" && !document']] }],
  ["a twin without its first course", "twin", { [UI]: [["root.replaceChildren(...ORDERED.map((topic) => {\n      const skills", "root.replaceChildren(...ORDERED.slice(1).map((topic) => {\n      const skills"]] }],
  ["a keyboard that jumps up on a phone", "twin", { "lab/index.html": [[' tabindex="-1" autofocus>', '>']] }],
  ["a path that is forgotten", "ways", { [UI]: [["    if (path) choosePath(path);\n", ""]] }],
  ["a path without its line", "ways", { [SKY]: [["if (from < end) beam(line.slice(from, Math.min(end, s.from)), 0.9 * big, 0.5, 0.62, \"ice\");", ""]] }],
  ["pictures begun again", "library", { [UI]: [["if (!ideas.size) mountIdeas(grid);", "for (const s of grid.querySelectorAll(\".lb-still\")) s.replaceWith(s.cloneNode()); mountIdeas(grid);"]] }],
  ["a panel that falls over without its words", "waits", { [UI]: [['!notes ? plural(own.length, "lesson")', 'false ? plural(own.length, "lesson")']] }, { sizes: ["d"] }],
  ["a panel that moves when they arrive", "waits", { [UI]: [["line.style.minHeight = skill && !notes ?", "line.style.minHeight = false ?"]] }, { sizes: ["m"] }],
  ["words that travel before the first picture", "waits", { [UI]: [["if (!arrived) atRest(learn);", "learn();"]] }, { sizes: ["d"] }],
  ["words under no version, kept for a year", "waits", { [UI]: [['"/assets/js/skill-notes.js" + STAMP', '"/assets/js/skill-notes.js"']] }, { sizes: ["d"] }],
  ["a lost file that is waited for", "fails", { [UI]: [["file.onload = file.onerror = () => {", "file.onload = () => {"]] }],
  ["a lost file that is asked for without end", "fails", { [UI]: [["    if (!query) return [];\n", "    if (!query) return [];\n    learn();\n"]] }],
  ["a panel that moves when they arrive at the second try", "fails", { [UI]: [["line.style.minHeight = skill && !notes ?", "line.style.minHeight = skill && !notes && !missed ?"]] }],
  ["a newer file that gives a star its neighbour's words", "fails", { [UI]: [["whole = !!got && [got.practice, got.diagnostic].every((column) => column.length === SKILLS.length)", "whole = !!got"]] }],
  ["a search through the titles alone", "finds", { [UI]: [["[skill.title, noteOf(skill).practice, noteOf(skill).diagnostic, byId", "[skill.title, byId"]] }],
  ["a search that forgets what was typed early", "finds", { [UI]: [['      again("globalSearch", "skillMap", renderSkillMap);\n', ""]] }],
  ["nothing found, said before the search is over", "finds", { [UI]: [['notes ? "No skill matches" : missed ? "No title matches" : "Looking for"', '"No skill matches"']] }],
  ["a list that loses the reader's place", "finds", { [UI]: [["    if (star) $(list).querySelector(`[data-star=\"${star}\"]`)?.focus();\n", ""]] }],
  ["a constellation seated in the words", "room", { [SKY]: [["wide && row ? [0.415, 0.57]", "wide && row ? [0.2, 0.57]"]] }, { sizes: ["q", "t"], worlds: ["some"] }],
  ["names under each other on a phone", "room", { [SKY]: [["cell * (col + 0.5 - here / 2)", "cell * (col + 0.5 - here / 2) * 0.5"]] }, { sizes: ["m"], worlds: ["some"] }],
  ["a sky that seats twelve", "soon", { [SKY]: [["n = list.length, out = {};", "n = Math.min(12, list.length), out = Object.fromEntries(list.map((id) => [id, [0.5, 0.5, 100]]));"]] }, { sizes: ["d"] }],
  ["Play without a film", "soon", { [UI]: [["const on = filmed(topic);", "const on = true;"]] }, { sizes: ["d"] }],
  ["totals written by hand", "soon", { [UI]: [["META.reduce((sum, topic) => sum + topic.stages, 0)", "365"]] }, { sizes: ["m"] }],
  ["names laid over each other in the close view", "close", { [SKY]: [["|| !o || !meet(r, o, 10, 4))", "|| true)"]] }, { sizes: ["m", "d"] }],
  ["a flight for a reader who asked for none", "calm", { [SKY]: [["if (instant || REDUCED.matches) { cam = b;", "if (instant) { cam = b;"]] }],
  ["white light on a white page", "forced", { [SKY]: [["    if (PLAIN.matches) {\n      const probe", "    if (false) {\n      const probe"]] }],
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
  const faults = await CHECKS[check]({ patch, ...(options || {}) }).catch((error) => { if (error.code === "ERR_ASSERTION") throw error; return [`the check could not go on: ${error.message.split("\n")[0]}`]; });
  await Promise.all(browser.contexts().map((c) => c.close()));
  if (!faults.length) missed.push(`${title} (${check})`);
  else console.log(`  caught ${title}: ${faults[0].slice(0, 150)}`);
}
assert.deepEqual(missed, [], `planted wrong builds that passed: ${missed.join("; ")}`);
await browser.close();
console.log(`lab-home-render ok: ${checks} checks, ${planted} planted wrong builds caught`);
