import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname } from "node:path";
import { launch } from "./lib/browser.mjs";
import { planted, press } from "./lib/lab-press.mjs";

const from = performance.now(), ROOT = new URL("../", import.meta.url), HOST = "https://lab.test", P = await press();
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };
const read = (path) => readFileSync(new URL(path, ROOT)), DATA = "assets/data/courses/";
let checks = 0, caught = 0;
const ok = (value, message) => { checks++; assert.ok(value, message); };
const same = (a, b, message) => { checks++; assert.deepEqual(a, b, message); };

const lessons = readdirSync(new URL(DATA, ROOT)).filter((name) => name.endsWith(".json")).sort().flatMap((name) => { const whole = JSON.parse(read(DATA + name)); return whole.modules.flatMap((module) => module.stages.map((stage) => ({ stage, module: module.id }))).map((one, i, all) => ({ ...one, course: whole.id, i, of: all.length })); });
const pick = (what, want) => { const got = lessons.find(want); if (!got) throw new Error(`no lesson ${what}`); return got; };
const CODE = pick("with code draws and prints", ({ stage: { type, first } }) => type === "code" && first?.sheets && first.out);
const DIAL = pick("with two sliders fills its place, prints and has pictures along them", ({ course, stage: { type, first, params } }) => type === "interactive" && first?.frames >= 8 && first.out && first.sheets.slice(1).every(([, high, tall]) => high === tall) && params.length > 1 && new Set(frames(course, first, 0).at.map(([j]) => j)).size > 1);
const WORDS = pick("prints and draws nothing", ({ stage: { type, first } }) => type === "code" && first?.out && !first.sheets);
function file(course, first, k, end) { return `${DATA}${course}/first/${first.file}-${first.sheets[k][0]}.${end}`; }
function frames(course, first, k) { return JSON.parse(read(file(course, first, k, "json"))); }
const path = ({ course, i }) => `/lab/course.html?m=${course}#s${i}`;
const drawn = (text) => [...text.matchAll(/\sd="([^"]*)"/g)].map((m) => m[1]);
const digits = (text) => String(text).replace(/\u2212/g, "-").match(/\d+(?:\.\d+)?/g) || [];

function fake({ mode, saver, sheets, svgs, caption }) {
  Object.assign(window, { __runs: [], __asks: 0, __sheets: [], __seen: [], __say: "live 1.25" });
  if (saver) Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true });
  const watch = () => {
    const figs = document.querySelector(".stage__figs"), plot = figs && figs.querySelector(".plot"), svg = plot && plot.querySelector("svg");
    if (figs && figs.isConnected && (plot || window.__seen.length)) {
      const top = figs.getBoundingClientRect(), r = svg ? svg.getBoundingClientRect() : { top: 0, width: 0, height: 0 }, after = figs.nextElementSibling, under = after ? after.getBoundingClientRect().top - top.bottom : -1, next = under >= 0 && under < 80 ? after : null;
      window.__seen.push([figs.querySelectorAll(".plot").length, svg ? svg.childElementCount : -1, Math.round(10 * (r.top - top.top)) / 10, Math.round(10 * r.width) / 10, Math.round(10 * r.height) / 10, Math.round(10 * top.height) / 10, next ? Math.round(10 * (next.getBoundingClientRect().top - top.top)) / 10 : 0]);
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  if (mode === "absent") return;
  window.loadPyodide = async (config = {}) => {
    window.__asks++;
    if (mode === "broken") throw new Error("no network");
    if (window.__wait) await window.__wait;
    const loadedPackages = Object.fromEntries((config.packages || []).map((name) => [name, "default channel"]));
    let out = () => {};
    return {
      loadedPackages, loadPackage: async (names) => { for (const name of [].concat(names)) loadedPackages[name] = "default channel"; },
      setStdout: (to) => { out = to ? to.batched : () => {}; }, setStderr: () => {}, pyimport: () => { throw new Error("none"); },
      runPythonAsync: async (code) => {
        if (code === "_grab_figs()") {
          const sheet = { ...window.Lab.sheet }, k = sheets.findIndex(([w, , tall]) => w === sheet.width && tall === sheet.tall);
          window.__sheets.push(sheet);
          const w = k < 0 ? sheet.width : sheets[k][0], h = k < 0 ? Math.round(sheet.width * 0.41) : sheets[k][1];
          const svg = k < 0 ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><path d="M0 0L1 1"/></svg>` : svgs[k].replace("</svg>", '<path d="M0 0L1 1" style="stroke:#ffffff"/></svg>');
          return { toJs: () => [JSON.stringify({ ...caption, svg, w, h })], destroy: () => {} };
        }
        if (Object.values(window.Lab.setup).includes(code)) return undefined;
        window.__runs.push(code); out(window.__say);
        return undefined;
      },
    };
  };
}

const browser = await launch();
async function open(lesson, { width = 1440, height = 900, touch = width < 900, motion = false, edits = {}, hold = null, lose = null, saver = false, asks = false, mode = "live", mocks = {} } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, reducedMotion: motion ? "no-preference" : "reduce" });
  const { first } = lesson.stage, { title = "", keys = [], x = "", y = "", sheets = [] } = first;
  await context.addInitScript(fake, { mode, saver, sheets, svgs: sheets.map((_, k) => read(file(lesson.course, first, k, "svg")).toString("utf8")), caption: { title, keys, x, y } });
  if (!asks && lesson.stage.type === "code") await context.addInitScript(([course, i]) => localStorage.setItem("iewt:progress:v2:anonymous", JSON.stringify({ version: 2, owner: "anonymous", value: { [course]: { done: [i] } } })), [lesson.course, lesson.i]);
  const page = await context.newPage(), errors = [], asked = [];
  page.setDefaultTimeout(8000);
  let go; const gate = new Promise((resolve) => { go = resolve; });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url()), name = decodeURIComponent(url.pathname).replace(/^\//, "").replace(/\/$/, "/index.html");
    asked.push(url.origin === HOST ? name : url.href);
    if (url.origin !== HOST) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' });
    if (hold && hold.test(name)) await gate;
    if (mocks[name] !== undefined) return route.fulfill({ status: 200, contentType: TYPES[extname(name)], body: typeof mocks[name] === "string" ? mocks[name] : JSON.stringify(mocks[name]) });
    if ((lose && lose.test(name)) || !existsSync(new URL(name, ROOT))) return route.fulfill({ status: 404, contentType: "text/plain", body: "none" });
    let body = read(name);
    for (const [was, is] of edits[name] || []) { const text = body.toString("utf8"); assert.equal(text.split(was).length, 2, `the planted build no longer applies exactly once to ${name}: ${was}`); body = Buffer.from(text.replace(was, () => is)); }
    return route.fulfill({ status: 200, contentType: TYPES[extname(name)] || "application/octet-stream", body });
  });
  await page.goto(HOST + path(lesson), { waitUntil: "domcontentloaded" });
  await page.waitForFunction((want) => document.querySelector("#cPos")?.textContent.trim() === want && document.querySelector(".cell"), `${lesson.i + 1} / ${lesson.of}`, { timeout: 15000 });
  return { page, errors, asked, go, close: () => context.close() };
}
const settled = (page) => page.waitForFunction(() => { const svg = document.querySelector(".stage__figs .plot__svg"); return svg && svg.childElementCount > 0; }, null, { timeout: 8000 });
const steady = (list) => [...new Set(list.map(([, , ...box]) => JSON.stringify(box)))];
const paths = (page) => page.evaluate(() => [...document.querySelectorAll(".stage__figs .plot__svg [d]")].map((node) => node.getAttribute("d")));
const words = (page) => page.evaluate(() => [...document.querySelectorAll(".cell__stream")].map((node) => node.textContent).join("\n"));
const idle = (page) => page.locator(".cell__idle").innerText();
const later = (page) => page.evaluate(() => { window.__wait = new Promise((go) => { window.__go = go; }); });
const drag = (page, j, share) => page.evaluate(([j, share]) => new Promise((resolve) => {
  const range = document.querySelectorAll(".control__range")[j], figs = document.querySelector(".stage__figs"), step = Number(range.step), bare = () => figs.innerHTML.replace(/f\d+-/g, "f-"), before = bare();
  range.value = Number(range.min) + Math.round((range.max - range.min) * share / step) * step;
  range.dispatchEvent(new Event("input", { bubbles: true }));
  let n = 0;
  const watch = () => { n++; if (bare() !== before || n > 40) resolve({ frames: n, value: Number(range.value) }); else requestAnimationFrame(watch); };
  requestAnimationFrame(watch);
}), [j, share]);
const SIZES = [[390, 844], [1440, 900], [2560, 1440]], LOW = [[1440, 780], [1920, 940]], PICTURE = /\/first\/.*\.svg$/;
async function taken({ course, stage: { first } }, asked, page) {
  for (let i = 0; i < 200 && !asked.some((name) => PICTURE.test(name)); i++) await page.waitForTimeout(20);
  return first.sheets.findIndex((_, k) => asked.includes(file(course, first, k, "svg")));
}

async function stands(edits) {
  for (const lesson of [CODE, DIAL]) for (const [width, height] of lesson === DIAL ? [...SIZES, ...LOW] : SIZES) {
    const what = `${lesson.stage.type} at ${width} by ${height}`, { first } = lesson.stage, { page, errors, asked, go, close } = await open(lesson, { width, height, edits, hold: PICTURE });
    try {
      await page.waitForFunction(() => document.querySelector(".stage__figs .plot") && window.__seen.length > 4, null, { timeout: 8000 });
      const k = await taken(lesson, asked, page), sheet = first.sheets[k];
      ok(sheet, `${what}: a stored picture is asked for`);
      same(await page.locator(".stage__figs .plot__svg > *").count(), 0, `${what}: the picture is still on its way`);
      go(); await settled(page); await page.waitForTimeout(80);
      const seen = await page.evaluate(() => window.__seen), last = seen.at(-1);
      same(steady(seen).length, 1, `${what}: the place has the size of the picture from the first frame, and nothing moves when it comes: ${steady(seen).slice(0, 3)}`);
      ok(Math.abs(last[4] / last[3] - sheet[1] / sheet[0]) < 0.01 && last[4] > 120, `${what}: the box is as high as the picture`);
      same(await paths(page), drawn(read(file(lesson.course, first, k, "svg")).toString("utf8")), `${what}: every line of the stored picture is drawn`);
      same(asked.filter((name) => PICTURE.test(name)).length, 1, `${what}: one picture is fetched`);
      ok(last[3] / sheet[0] > 0.8 && last[3] / sheet[0] < 1.45, `${what}: it is drawn for a place of this width: ${sheet[0]} on ${last[3]}`);
      if (lesson === DIAL && width >= 1000) {
        const [ends, line, foot] = await page.evaluate(() => [".stage__figs .plot__svg", ".cell__bar", ".course-foot"].map((name) => document.querySelector(name).getBoundingClientRect()).map((r, k) => Math.round(k < 2 ? r.bottom : r.top)));
        ok(ends <= foot, `${what}: the whole picture stands above the foot of the page, ${ends} of ${foot}`);
        ok(LOW.some(([, low]) => low === height) || (line <= foot && foot - line <= 120), `${what}: its line stands right above the foot, and the page has no hollow under it, ${line} of ${foot}`);
      }
      same(digits(await words(page)).slice(0, 6), digits(first.out).slice(0, 6), `${what}: the numbers stand with it`);
      same([await page.evaluate(() => window.__asks), asked.filter((name) => /pyodide/.test(name)).length], [0, 0], `${what}: nobody has asked for Python`);
      const said = lesson === CODE ? await page.locator(".cell__first").allInnerTexts() : [await idle(page)];
      ok(said.length === 1 && /worked out before you came/i.test(said[0]) && said[0].split(" ").length <= 14, `${what}: one short line says it was worked out before, not ${JSON.stringify(said)}`);
      if (lesson === CODE) {
        const [over, says] = await page.evaluate(() => { const figs = document.querySelector(".stage__figs"); return [document.querySelector(".cell").getBoundingClientRect().top - figs.getBoundingClientRect().bottom, getComputedStyle(figs, "::after").content]; });
        ok(/Worked out before/.test(says), `${what}: the figure says so itself`);
        ok(over >= 0 || width >= 1000, `${what}: on a phone the figure stands before the code`);
      }
      same(errors, [], `${what}: no error`);
    } finally { await close(); }
  }
}

async function runs(edits) {
  for (const [width, height] of SIZES) {
    const what = `a run at ${width}`, { page, errors, close } = await open(CODE, { width, height, edits });
    try {
      await settled(page); await later(page);
      await page.evaluate(() => { window.__seen.length = 0; });
      await page.locator(".cell__run").click(); await page.waitForTimeout(150);
      same(digits(await words(page)).slice(0, 4), digits(CODE.stage.first.out).slice(0, 4), `${what}: the stored result stands while Python loads`);
      await page.evaluate(() => window.__go()); await page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-ran"));
      await page.waitForTimeout(60);
      const seen = await page.evaluate(() => window.__seen), sheet = (await page.evaluate(() => window.__sheets)).at(-1);
      ok(seen.every(([plots, parts]) => plots === 1 && parts > 0), `${what}: at no moment is the place empty`);
      same(steady(seen).length, 1, `${what}: the box keeps its place and its size: ${steady(seen).slice(0, 3)}`);
      ok(CODE.stage.first.sheets.some(([w, , tall]) => w === sheet.width && tall === sheet.tall), `${what}: Python is asked for the sheet that is stored, not ${JSON.stringify(sheet)}`);
      ok((await paths(page)).at(-1) === "M0 0L1 1", `${what}: the figure is the one the run drew`);
      same([(await words(page)).trim(), await page.locator(".cell__first").count()], ["live 1.25", 0], `${what}: the words are the run's, and no line calls them older`);
      same(await page.evaluate(() => getComputedStyle(document.querySelector(".stage__figs"), "::after").content.includes("Worked")), false, `${what}: nor does the figure`);
      same(await page.evaluate(() => window.__runs.length), 1, `${what}: it ran once`);
      same(errors, [], `${what}: no error`);
    } finally { await close(); }
  }
}

async function waits(edits) {
  const { first } = CODE.stage, stored = digits(first.out).slice(0, 4), room = (page) => page.evaluate(() => { const figs = document.querySelector(".stage__figs"); return [figs.childElementCount, getComputedStyle(figs, "::after").content.replace(/"/g, "")]; });
  for (const [width, height] of SIZES) {
    const what = `a lesson that asks, at ${width}`, { page, errors, asked, close } = await open(CODE, { width, height, edits, asks: true }), ours = () => asked.filter((name) => /\/first\//.test(name)).length;
    try {
      await page.waitForTimeout(300);
      same([await words(page), await page.locator(".cell__first").count(), ours(), await page.locator(".stage__after").isHidden()], ["", 0, 0, true], `${what}: nothing of the result is shown or fetched before the answer`);
      same(await room(page), [0, width < 1000 ? "none" : "The figure waits for your guess."], `${what}: the place says what it waits for`);
      await page.getByLabel("Your guess, before you look").fill("less than half"); await page.keyboard.press("Enter"); await settled(page);
      same([digits(await words(page)).slice(0, 4), ours(), await page.evaluate(() => window.__asks), await page.locator(".guess").count()], [stored, 1, 0, 0], `${what}: an answer brings the stored result, and no Python`);
      ok(/less than half/.test(await page.locator(".guess__said").innerText()) && await page.locator(".stage__after").isVisible(), `${what}: with the words about it, which begin with the answer`);
      await page.locator("#cNext").click(); await page.waitForFunction((want) => document.querySelector("#cPos").textContent.trim() === want, `${CODE.i + 2} / ${CODE.of}`);
      await page.locator("#cPrev").click(); await page.waitForFunction((want) => document.querySelector("#cPos").textContent.trim() === want && document.querySelector(".cell__stream"), `${CODE.i + 1} / ${CODE.of}`); await settled(page);
      same([await page.locator(".guess").count(), await page.locator(".stage__after").isVisible()], [0, true], `${what}: who comes back is not asked again`);
      same(errors, [], `${what}: no error`);
    } finally { await close(); }
  }
  const own = await open(CODE, { edits, asks: true });
  try {
    await later(own.page); await own.page.locator(".cell__run").click(); await settled(own.page);
    same([digits(await words(own.page)).slice(0, 4), await own.page.locator(".cell__run").isDisabled()], [stored, true], "who presses Run instead sees the stored result while Python loads");
    await own.page.evaluate(() => window.__go()); await own.page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-ran"));
    same([(await words(own.page)).trim(), await own.page.locator(".cell__first").count()], ["live 1.25", 0], "and then the run's own");
  } finally { await own.close(); }
  const other = await open(CODE, { edits, asks: true });
  try {
    await later(other.page); await other.page.locator(".cell__editor").fill('print("mine")'); await other.page.locator(".cell__run").click(); await other.page.waitForTimeout(250);
    same([digits(await words(other.page)), await other.page.locator(".stage__figs .plot").count()], [[], 0], "who changed the code is not shown the result of another");
    await other.page.evaluate(() => window.__go()); await other.page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-ran"));
    ok(await other.page.locator(".stage__after").isVisible(), "and has the words once it has run");
    await other.page.locator(".cell__reset").click(); await settled(other.page);
    same(digits(await words(other.page)).slice(0, 4), stored, "Reset brings the lesson's code and its result");
  } finally { await other.close(); }
  const none = await open(CODE, { edits, asks: true, mode: "broken" });
  try {
    await none.page.locator(".cell__editor").fill('print("mine")'); await none.page.locator(".cell__run").click(); await none.page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-ran"), null, { timeout: 8000 });
    same(await none.page.locator(".cell__first").allInnerTexts(), ["Python did not load. This result was worked out before you came."], "without Python the stored result comes, and says what it is");
  } finally { await none.close(); }
}

async function slides(edits) {
  const { stage: { first, params, template }, course } = DIAL;
  for (const [width, height] of SIZES) {
    const what = `a slider at ${width}`, { page, errors, asked, close } = await open(DIAL, { width, height, edits });
    try {
      await settled(page); await later(page);
      const k = await taken(DIAL, asked, page), rest = read(file(course, first, k, "svg")).toString("utf8"), all = frames(course, first, k);
      await page.waitForTimeout(150);
      same(asked.filter((name) => /\/first\/.*\.json$/.test(name)), [file(course, first, k, "json")], `${what}: its pictures are fetched once`);
      await page.evaluate(() => { window.__seen.length = 0; });
      for (const [j, share] of [[0, 1], [0, 0.06], [1, 0.93]]) {
        const { frames: n, value } = await drag(page, j, share), mine = all.at.flatMap(([on], at) => (on === j ? [at] : [])), spots = [params[j].value, ...mine.map((at) => all.at[at][1])];
        const best = spots.reduce((a, spot, i) => (Math.abs(spot - value) < Math.abs(spots[a] - value) ? i : a), 0), at = best ? mine[best - 1] : -1, want = at < 0 ? rest : P.patched(rest, all.pics[at]);
        ok(n <= 3, `${what}: the picture answers within three frames, not ${n}`);
        same(await paths(page), drawn(want), `${what}: ${params[j].name} at ${value} shows the stored picture nearest to it, at ${spots[best]}`);
        same(digits(await words(page)).slice(0, 8), digits(at < 0 ? first.out : all.out[at]).slice(0, 8), `${what}: with its own numbers`);
        const note = await page.locator(".control__at").nth(j).innerText();
        ok(spots[best] === value ? note === "" : /^picture at /.test(note) && Math.abs(Number(note.slice(11).replace("\u2212", "-")) - spots[best]) < 1e-9, `${what}: and says where it was drawn: ${note}`);
        same(await idle(page), "Nearest stored picture. Python is loading.", `${what}: one line says what it is`);
      }
      same(await page.evaluate(() => window.__asks), 1, `${what}: the drag has asked for Python, once`);
      await page.evaluate(() => window.__go());
      await page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-live")); await page.waitForTimeout(120);
      const values = await page.evaluate(() => [...document.querySelectorAll(".control__range")].map((range) => parseFloat(range.value))), code = template.replace(/\{\{(\w+)\}\}/g, (_, name) => values[params.findIndex((p) => p.name === name)]);
      same([...new Set((await page.evaluate(() => window.__runs)).map((run) => run.trim()))], [code.trim()], `${what}: Python takes over at the values the sliders have now, from its first run on`);
      ok((await paths(page)).at(-1) === "M0 0L1 1", `${what}: with its own figure`);
      const seen = await page.evaluate(() => window.__seen);
      ok(seen.every(([plots, parts]) => plots >= 1 && parts > 0), `${what}: at no moment is the place empty`);
      same(steady(seen).length, 1, `${what}: from the first drag to the live figure the box keeps its place and its size: ${steady(seen).slice(0, 3)}`);
      same([await idle(page), await page.locator(".control__at").allInnerTexts()], ["Python draws every step now.", params.map(() => "")], `${what}: and the line says so`);
      const before = await page.evaluate(() => window.__runs.length);
      await page.evaluate(() => { const range = document.querySelector(".control__range"); range.value = range.min; range.dispatchEvent(new Event("input", { bubbles: true })); });
      await page.waitForFunction((n) => window.__runs.length > n, before, { timeout: 4000 });
      ok((await paths(page)).at(-1) === "M0 0L1 1" && await page.evaluate(() => window.__asks) === 1, `${what}: from then on every step is drawn live`);
      same(errors, [], `${what}: no error`);
    } finally { await close(); }
  }
}

async function hand(edits) {
  const { page, errors, close } = await open(DIAL, { edits, motion: true });
  try {
    await settled(page); await later(page); await page.waitForTimeout(200);
    const before = await paths(page), box = await page.locator(".control__range").first().boundingBox(), share = await page.evaluate(() => { const r = document.querySelector(".control__range"); return (r.value - r.min) / (r.max - r.min); });
    const x = box.x + 9 + share * (box.width - 18), y = box.y + box.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + (share > 0.5 ? -1 : 1) * box.width * 0.3, y, { steps: 6 });
    await page.waitForTimeout(80);
    ok(JSON.stringify(await paths(page)) !== JSON.stringify(before), "a hand that drags moves the picture before it lets go");
    await page.mouse.up();
    await page.evaluate(() => window.__go()); await page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-live"));
    await page.waitForTimeout(1200);
    same(await page.evaluate(() => document.getAnimations().filter((one) => one.playState === "running" && one.effect.target.closest(".stage")).length), 0, "nothing in the lesson moves once the figure stands");
    same(errors, [], "a drag by hand raises no error");
  } finally { await close(); }
  const calm = await open(DIAL, { edits });
  try {
    await settled(calm.page); await later(calm.page); await calm.page.waitForTimeout(150);
    const { course, stage: { first } } = DIAL, k = await taken(DIAL, calm.asked, calm.page), rest = read(file(course, first, k, "svg")).toString("utf8"), all = frames(course, first, k), was = drawn(rest), shape = (d) => d.replace(/-?\d*\.?\d+/g, "0");
    const [alike, slider, value] = all.at.map(([on, at], i) => { const next = drawn(P.patched(rest, all.pics[i])); return [next.length === was.length ? next.filter((d, n) => d !== was[n] && shape(d) === shape(was[n])).length : 0, on, at]; }).sort((a, b) => b[0] - a[0])[0];
    ok(alike > 0, "two stored pictures of this lesson have lines that could melt into each other");
    const states = await calm.page.evaluate(([slider, value]) => new Promise((resolve) => {
      const range = document.querySelectorAll(".control__range")[slider], lines = () => [...document.querySelectorAll(".stage__figs .plot__svg [d]")].map((node) => node.getAttribute("d")).join("|"), seen = [lines()];
      range.value = value; range.dispatchEvent(new Event("input", { bubbles: true }));
      let n = 0;
      const watch = () => { const now = lines(); if (now !== seen.at(-1)) seen.push(now); if (++n > 24) resolve(seen.length); else requestAnimationFrame(watch); };
      requestAnimationFrame(watch);
    }), [slider, value]);
    same(states, 2, "with reduced motion one picture replaces the other at once");
  } finally { await calm.close(); }
}

async function presses(edits) {
  const { page, errors, close } = await open(DIAL, { edits });
  try {
    await settled(page); await later(page);
    const button = page.locator(".cell__run");
    await button.click(); await page.waitForTimeout(60);
    same([await button.innerText(), await button.isDisabled(), await button.getAttribute("aria-busy")], ["Running\u2026", true, "true"], "Launch says that it works");
    ok((await paths(page)).length > 1, "and the stored figure stays");
    await page.evaluate(() => window.__go()); await page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-live"));
    same([await button.innerText(), await button.isDisabled()], ["Re-run", false], "then it runs again on demand");
    same(await page.evaluate((i) => Object.values(window.IEWTStorage.progress())[0].done.includes(i), DIAL.i), true, "and the lesson is done");
    same(errors, [], "a launch raises no error");
  } finally { await close(); }
}

async function lost(edits) {
  for (const mode of ["broken", "absent"]) {
    const one = await open(CODE, { edits, mode, width: 390, height: 844 });
    try {
      await settled(one.page);
      const before = await paths(one.page), said = await words(one.page);
      await one.page.locator(".cell__run").click();
      await one.page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-ran"), null, { timeout: 8000 });
      same([await paths(one.page), await words(one.page)], [before, said], `${mode}: without Python the first result stays`);
      same(await one.page.locator(".cell__first").allInnerTexts(), ["Python did not load. This result was worked out before you came."], `${mode}: and one line says so`);
      same([await one.page.locator(".cell__run").innerText(), await one.page.locator(".cell__run").isDisabled(), await one.page.locator(".err").count()], ["Run", false, 0], `${mode}: the reader can try again`);
      same(one.errors, [], `${mode}: no error`);
    } finally { await one.close(); }
  }
  const two = await open(DIAL, { edits, mode: "broken" });
  try {
    await settled(two.page); await two.page.waitForTimeout(150);
    await drag(two.page, 0, 0.95); await two.page.waitForFunction(() => /did not load/.test(document.querySelector(".cell__idle").textContent), null, { timeout: 8000 });
    const first = await paths(two.page), asks = await two.page.evaluate(() => window.__asks);
    const { frames: n } = await drag(two.page, 0, 0.05);
    ok(n <= 3 && JSON.stringify(await paths(two.page)) !== JSON.stringify(first), "without Python the sliders still move the stored pictures");
    same(await idle(two.page), "Python did not load. The pictures are stored ones.", "and the line says that they are");
    await two.page.waitForTimeout(250);
    same(await two.page.evaluate(() => window.__asks), asks, "a drag does not ask again and again");
    same(two.errors, [], "sliders without Python raise no error");
  } finally { await two.close(); }
}

async function gone(edits) {
  const code = await open(CODE, { edits, lose: /\/first\/.*\.svg$/ });
  try {
    await code.page.locator(".plot.is-missing").waitFor({ timeout: 8000 });
    same(digits(await words(code.page)).slice(0, 4), digits(CODE.stage.first.out).slice(0, 4), "a picture that cannot be fetched leaves the words");
    await code.page.locator(".cell__run").click(); await settled(code.page);
    same(steady(await code.page.evaluate(() => window.__seen)).length, 1, "and a run draws into the same place");
    same(code.errors, [], "a missing picture raises no error");
  } finally { await code.close(); }
  const dial = await open(DIAL, { edits, lose: /\/first\// });
  try {
    await dial.page.waitForFunction(() => !document.querySelector(".cell").classList.contains("has-first"), null, { timeout: 8000 });
    same([await idle(dial.page), await dial.page.locator(".stage__figs > *").count(), (await words(dial.page)).trim()], ["Python starts in this page.", 0, ""], "a lesson with sliders whose picture is gone is the lesson it was before");
    await dial.page.locator(".cell__run").click(); await settled(dial.page);
    ok((await paths(dial.page)).at(-1) === "M0 0L1 1", "and Launch starts it");
    same(dial.errors, [], "missing pictures raise no error");
  } finally { await dial.close(); }
  const half = await open(DIAL, { edits, lose: /\/first\/.*\.json$/ });
  try {
    await settled(half.page); await later(half.page); await half.page.waitForTimeout(150);
    const before = await paths(half.page);
    await drag(half.page, 0, 0.95);
    same([await paths(half.page), await idle(half.page)], [before, "Python is loading."], "without the pictures along the sliders the first one stays, and is not called the nearest");
    await half.page.evaluate(() => window.__go()); await half.page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-live"));
    same(half.errors, [], "half a first result raises no error");
  } finally { await half.close(); }
}

async function thrifty(edits) {
  const { page, close } = await open(DIAL, { edits, saver: true });
  try {
    await settled(page); await page.waitForTimeout(150);
    await drag(page, 0, 0.95); await page.waitForTimeout(150);
    same([await page.evaluate(() => window.__asks), await idle(page)], [0, "Nearest stored picture. Launch makes it live."], "where the reader saves data a drag does not fetch Python");
    await page.locator(".cell__run").click(); await page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-live"));
    ok(true, "but Launch does");
  } finally { await close(); }
}

async function aside(edits) {
  const stage = { ...WORDS.stage }, text = "alpha 1.5\nbeta 2.5\ngamma 3.5\ndelta 4.5\nepsilon 5.5", name = `${DATA}${WORDS.course}/${WORDS.module}.json`, payload = JSON.parse(read(name)), k = payload.module.stages.findIndex((one) => one.id === stage.id);
  payload.module.stages[k].first = { text: "0123456789ab", rows: 5 };
  const { page, errors, go, close } = await open(WORDS, { edits, hold: /\.txt$/, mocks: { [name]: payload, [`${DATA}${WORDS.course}/first/0123456789ab.txt`]: text } });
  try {
    const tall = () => page.evaluate(() => document.querySelector(".cell__stream").getBoundingClientRect().height), before = await tall();
    go(); await page.waitForFunction(() => /epsilon/.test(document.querySelector(".cell__stream").textContent), null, { timeout: 8000 });
    const after = await tall();
    ok(before > 60 && Math.abs(before - after) < 1.5, `words that come later have their place: ${before} then ${after} px`);
    same(errors, [], "words that come later raise no error");
  } finally { await close(); }
  const bare = await open(WORDS, { edits, mocks: { [name]: payload } });
  try {
    await bare.page.waitForFunction(() => !document.querySelector(".cell__first"), null, { timeout: 8000 });
    same((await words(bare.page)).trim(), "", "words that never come are not announced");
  } finally { await bare.close(); }
  const plain = await open(WORDS, { edits });
  try {
    same([digits(await words(plain.page)).slice(0, 4), plain.asked.filter((one) => /\/first\//.test(one)), await plain.page.locator(".stage__figs .plot").count()], [digits(WORDS.stage.first.out).slice(0, 4), [], 0], "a lesson that only prints has its words with it and fetches nothing");
  } finally { await plain.close(); }
}

async function fits() {
  const wrong = [];
  for (const [width, height] of [[320, 640], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 900], [2560, 1440]]) for (const lesson of [CODE, DIAL, WORDS]) {
    const { page, errors, close } = await open(lesson, { width, height });
    try {
      if (lesson !== WORDS) await settled(page);
      if (lesson === DIAL) { await later(page); await page.waitForTimeout(120); await drag(page, 0, 0.94); await drag(page, 1, 0.94); }
      const seen = await page.evaluate((touch) => {
        const box = (node) => node.getBoundingClientRect(), shown = (node) => node && node.getClientRects().length && getComputedStyle(node).visibility !== "hidden", out = [];
        if (document.documentElement.scrollWidth > Math.round(document.body.getBoundingClientRect().width)) out.push("the page scrolls sideways");
        for (const node of document.querySelectorAll(".cell__run, .cell__reset, .control__range")) if (shown(node) && (box(node).height < (touch ? 44 : 24) || box(node).width < (touch ? 44 : 24))) out.push(`${node.className} is ${Math.round(box(node).width)} by ${Math.round(box(node).height)}`);
        for (const node of document.querySelectorAll(".cell__idle, .cell__first, .control__at, .plot__title")) if (shown(node) && node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).display !== "inline") out.push(`${node.className} is cut`);
        const line = document.querySelector(".has-first .cell__idle"), run = document.querySelector(".has-first .cell__run");
        if (line && box(line).right > box(run).left + 0.5) out.push("the line runs into the button");
        for (const row of document.querySelectorAll(".control")) { const at = row.querySelector(".control__at"), next = row.nextElementSibling; if (at && at.textContent && next && box(at).bottom > box(next.querySelector(".control__label")).top + 1) out.push("the place of a picture runs into the next slider"); }
        const plot = document.querySelector(".stage__figs .plot__svg"); if (plot && box(plot).height > innerHeight - 40) out.push(`the figure is ${Math.round(box(plot).height)} high in a window of ${innerHeight}`);
        return out;
      }, width < 900);
      if (seen.length || errors.length) wrong.push(`${lesson.stage.type} at ${width}: ${[...seen, ...errors].join("; ")}`);
    } finally { await close(); }
  }
  same(wrong, [], "at every size: no sideways scroll, no small target, no line cut or run into another, no figure higher than the window");
}

const FIXTURE = JSON.parse(read("tests/fixtures-first.json").toString("utf8")).made;
async function looks(maker) {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } }), wrong = [];
  try {
    await page.route("**/*", (route) => { const url = new URL(route.request().url()), name = url.pathname.slice(1); return url.origin === HOST && existsSync(new URL(name, ROOT)) && name ? route.fulfill({ status: 200, contentType: TYPES[extname(name)], body: read(name) }) : route.fulfill({ status: url.origin === HOST ? 200 : 404, contentType: "text/html", body: '<!doctype html><link rel="stylesheet" href="/assets/css/site.css"><link rel="stylesheet" href="/assets/css/site-course.css"><body style="margin:0"><div id="a"></div><script src="/assets/js/lab-core.js"></script>' }); });
    await page.goto(`${HOST}/none`); await page.evaluate(() => document.fonts.ready);
    for (const [name, list] of Object.entries(FIXTURE)) for (const figure of list) {
      const shots = [];
      for (const svg of [figure.svg, maker.slim(figure.svg)]) {
        await page.evaluate(([item, w]) => { const host = document.querySelector("#a"); host.style.width = w + "px"; window.Lab.renderFigs(host, [item], { still: true }); }, [JSON.stringify({ ...figure, title: "", keys: [], svg }), figure.w]);
        shots.push((await page.locator("#a svg").screenshot()).toString("base64"));
      }
      const apart = await page.evaluate(async (list) => {
        const [a, b] = await Promise.all(list.map(async (text) => { const img = new Image(); img.src = "data:image/png;base64," + text; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }));
        if (a.length !== b.length) return { far: 1, mean: 255, ink: 0 };
        let far = 0, ink = 0, sum = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); sum += d; if (d > 64) far++; if (Math.max(a[i], a[i + 1], a[i + 2]) > 60) ink++; }
        return { far: far / ink, mean: sum / ink, ink };
      }, shots);
      if (!(apart.far < 0.002) || !(apart.mean < 6.5) || !(apart.ink > 400)) wrong.push(`${name} at ${figure.w}: ${(100 * apart.far).toFixed(2)}% of ${apart.ink} lit pixels differ by more than a quarter of the scale, ${apart.mean.toFixed(1)} of 255 on average`);
    }
  } finally { await page.close(); }
  return wrong;
}

const PARTS = { stands, runs, waits, slides, hand, presses, lost, gone, thrifty, aside }, only = process.env.LAB_ONLY;
for (const [name, part] of Object.entries(PARTS)) if (!only || only === name) await part({});
if (!only || only === "fits") await fits();
if (!only || only === "looks") same(await looks(P), [], "a stored picture and the one Python draws are the same to the eye");

const COURSE = "assets/js/lab-course.js", CORE = "assets/js/lab-core.js", CSS = "assets/css/site-course.css";
const PLANTED = [
  ["the place has no size until the picture comes", "stands", { [CORE]: [["figs.dataset.first = at; seat(sheet);", "figs.dataset.first = at; figs.replaceChildren();"]] }],
  ["the picture for a wide screen goes to the phone", "stands", { [CORE]: [["(cost(sheet) < cost(best) ? sheet : best)", "(cost(sheet) > cost(best) ? sheet : best)"]] }],
  ["a low window gets the high picture", "stands", { [CORE]: [["above = fills ? ", "above = !innerWidth ? "]] }],
  ["a tall window gets the flat picture", "stands", { [CORE]: [[" - flat(sheet) / 2 + ", " + "]] }],
  ["the figure beside the code does not say what it is", "stands", { [CSS]: [['[data-first]::after { content: "Worked out before you came."; }', '[data-first]::after { content: ""; }']] }],
  ["Python starts when the lesson opens", "stands", { [COURSE]: [["      if (first.out) window.Lab.tell(out, first.out);\n      standing", "      if (first.out) window.Lab.tell(out, first.out); exec(true);\n      standing"]] }],
  ["nobody says it was worked out before", "stands", { [CORE]: [['out.replaceChildren(says("The result, worked out before you came. Run makes it yours."), stream);', "out.replaceChildren(stream);"]] }],
  ["on a phone the figure stands under the code", "stands", { [CSS]: [["  .stage__split .stage__figs.is-seated { order: 1; margin-top: var(--s-24); }\n", ""]] }],
  ["the result goes when Run is pressed", "runs", { [CORE]: [["held = els.keep || els.stands", "held = els.keep"]] }],
  ["a run draws on a sheet of its own", "runs", { [CORE]: [["...els.sheet, warm:", "warm:"]] }],
  ["the result is there before the answer", "waits", { [CORE]: [["if (first && !waits) later(before);", "if (first) later(before);"]] }],
  ["who presses Run waits for Python", "waits", { [CORE]: [["      if (submitted === initial) look();\n", ""]] }],
  ["changed code is shown the result of the lesson's", "waits", { [CORE]: [["if (submitted === initial) look();", "look();"]] }],
  ["who comes back is asked again", "waits", { [COURSE]: [[" || looked.has(st.id)", ""]] }],
  ["Reset leaves the place empty after a run", "waits", { [CORE]: [["        known = true;\n", ""]] }],
  ["the place does not say what it waits for", "waits", { [CSS]: [['content: "The figure waits for your guess."', 'content: ""']] }],
  ["a drag waits for Python", "slides", { [COURSE]: [["if (drawn && !launched) nearest(j); ", ""]] }],
  ["the numbers stay those of the first picture", "slides", { [COURSE]: [['window.Lab.tell(out, got.out || ""); }', "}"]] }],
  ["the picture farthest from the finger", "slides", { [CORE]: [["(Math.abs(one - value) < Math.abs(list[best] - value) ? i : best)", "(Math.abs(one - value) > Math.abs(list[best] - value) ? i : best)"]] }],
  ["nobody says where a picture was drawn", "slides", { [COURSE]: [['"picture at " + said(v)', '""']] }],
  ["a drag does not start Python", "slides", { [COURSE]: [["if (running) pending = true; else exec(true); return; }", "return; }"]] }],
  ["Python takes over at the first values", "slides", { [COURSE]: [["(_, k) => params[k])", "(_, k) => (launched ? params[k] : st.params.find((p) => p.name === k).value))"]] }],
  ["without Python the result is wiped", "lost", { [CORE]: [["if (els.lost) { els.lost(); return false; } return fail(", "return fail("]] }],
  ["a drag asks for a Python that is gone again", "lost", { [COURSE]: [["if (!drawn || gone || saver) return;", "if (!drawn || saver) return;"]] }],
  ["a picture that is gone leaves a hole", "gone", { [COURSE]: [['cell.classList.remove("has-first"); figs.replaceChildren(); out.replaceChildren();', ""]] }],
  ["a drag fetches Python where data is saved", "thrifty", { [COURSE]: [["if (!drawn || gone || saver) return;", "if (!drawn || gone) return;"]] }],
  ["words that come later push the page", "aside", { [CORE]: [['"display:block;min-height:" + first.rows + "lh"', '""']] }],
  ["one picture melts into the other where the reader wants no motion", "hand", { "assets/js/lab-fx.js": [["    if (!reduce()) flow(before, box);", "    flow(before, box);"]] }],
];
if (!only || only === "planted") {
  const passes = [], chosen = (list) => list.filter(([name]) => !process.env.LAB_PLANT || name.includes(process.env.LAB_PLANT));
  for (const [name, part, edits] of chosen(PLANTED)) {
    let failed = false;
    try { await PARTS[part](edits); } catch (error) { if ((error.code !== "ERR_ASSERTION" && error.name !== "TimeoutError") || /no longer applies/.test(error.message)) throw error; failed = true; }
    if (failed) caught++; else passes.push(name);
  }
  for (const [name, edits] of chosen([["a stored figure loses its glow", [['if (base[name] === v) continue;', 'if (base[name] === v || name === "opacity") continue;']]], ["a stored figure loses its turned labels", [["const where = x === undefined ? `transform=\"${moved(node.at.transform || \"\", places)}\"`", "const where = x === undefined ? `x=\"-900\" y=\"0\"`"]]]])) {
    if ((await looks(await planted("figure.mjs", edits))).length) caught++; else passes.push(name);
  }
  same(passes, [], "every planted build is caught");
}
await browser.close();
console.log(`lab-first-render: ${checks} checks at three sizes on ${CODE.stage.id}, ${DIAL.stage.id} and ${WORDS.stage.id}, ${caught} planted builds failed as they must, in ${Math.round((performance.now() - from) / 1000)} s`);
