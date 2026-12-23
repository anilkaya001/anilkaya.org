import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { launch } from "./lib/browser.mjs";
import { FIXTURES, ROOT, courseOf, folder, press } from "./lib/lab-press.mjs";

const HOST = "https://lab.test", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
let checks = 0;
const ok = (value, message) => { checks++; assert.ok(value, message); };
const clean = (list, message) => { checks++; assert.deepEqual(list, [], message); };
const P = await press(), { sources } = P.loadSources();
const dir = path.join(FIXTURES, "exemplar/iv2sls"), { course } = P.readCourse({ ...folder(dir), [path.join(dir, "course.md")]: readFileSync(path.join(ROOT, "courses/iv2sls/course.md"), "utf8") }, dir);
const stands = sources.courses.find((old) => old.id === "iv2sls"), set = P.loadMaths(path.join(dir, "maths.json"));
course.skills = [...stands.skills, ...course.skills.filter((skill) => !stands.skills.some((old) => old.id === skill.id))];
course.maths = { ...set, glyphs: { ...stands.maths.glyphs, ...set.glyphs }, formulas: { ...stands.maths.formulas, ...set.formulas } };
const { files } = P.build({ ...sources, courses: [...sources.courses.map((old) => (old.id === "iv2sls" ? course : old)), courseOf(P)] });
const worldOf = (made) => ({
  id: made.id, maths: made.maths, stages: made.modules.flatMap((module) => module.stages), files: made.modules.map((module) => `assets/data/courses/${made.id}/${module.id}.json`),
  refs: made.modules.flatMap((module) => module.stages.map(() => new Map((JSON.parse(files.get(`assets/data/courses/${made.id}/${module.id}.json`)).module.refs || []).map((ref) => [ref.key, `Reference ${ref.n}: ${P.shortNames(ref.authors)}, ${ref.year}`])))),
});
const EXEMPLAR = worldOf(course), MADEUP = worldOf(courseOf(P));

const tight = (text) => text.replace(/[\s\u00a0\u200b]+/g, "");
function rowsOf({ maths, stages, refs: all }, i) {
  const stage = stages[i], refs = all[i], said = (tex, display) => maths.formulas[P.mathsKey(tex, display)].said;
  const eqs = new Map(), rows = [];
  const number = (list) => { for (const node of list || []) { if (node.t === "math" && node.key) eqs.set(node.key, eqs.size + 1); if (node.t === "box") number(node.body); } };
  for (const list of [stage.body, stage.note, stage.after, stage.prompt]) number(list);
  const words = (list) => told(P.curled(list || [])), told = (list) => (list || []).map((node) => (node.t === "text" || node.t === "code" ? node.v : node.t === "m" ? said(node.tex, false) : node.t === "cite" ? node.keys.map((key) => refs.get(key)).join("") : node.t === "eq" ? `Formula ${eqs.get(node.key)}` : told(node.c))).join("");
  const blocks = (list) => { for (const node of list || []) {
    if (node.t === "p" || node.t === "h") rows.push(words(node.c));
    else if (node.t === "ul" || node.t === "ol") for (const item of node.items) rows.push(words(item));
    else if (node.t === "math") rows.push(said(node.tex, true));
    else if (node.t === "table") for (const row of [node.head, ...node.rows]) rows.push(...row.map(words));
    else if (node.t === "box") { rows.push(words(node.title)); blocks(node.body); }
  } };
  blocks(stage.body); blocks(stage.note); blocks(stage.prompt);
  return { rows: rows.flatMap((row) => tight(row).split("___")).filter(Boolean), choices: ["quiz", "multi"].includes(stage.type) ? stage.choices.map((c) => tight(words(c.c))) : [] };
}

const browser = await launch();
function stillPython() { window.loadPyodide = () => new Promise(() => {}); }
async function open(world, i, { width = 1440, height = 900, touch = false, bend = null, script = null, gone = "" } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1, reducedMotion: "reduce" });
  await context.addInitScript(stillPython);
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== HOST) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' });
    const file = decodeURIComponent(url.pathname).replace(/^\//, "").replace(/\/$/, "/index.html"), type = TYPES[path.extname(file)] || "application/octet-stream";
    if (gone && file.endsWith(gone)) return route.fulfill({ status: 404, contentType: "text/plain", body: "none" });
    if (files.has(file)) return route.fulfill({ status: 200, contentType: type, body: world.files.includes(file) && bend ? bend(files.get(file)) : files.get(file) });
    if (!existsSync(path.join(ROOT, file))) return route.fulfill({ status: 404, contentType: "text/plain", body: "none" });
    return route.fulfill({ status: 200, contentType: type, body: script && file === "assets/js/lab-course.js" ? script(readFileSync(path.join(ROOT, file), "utf8")) : readFileSync(path.join(ROOT, file)) });
  });
  await page.goto(`${HOST}/lab/course.html?m=${world.id}#s${i}`, { waitUntil: "load" });
  await page.waitForFunction((want) => document.querySelector("#cPos")?.textContent.trim() === want && document.querySelector(".stage__h2"), `${i + 1} / ${world.stages.length}`);
  await page.evaluate(() => document.fonts.ready);
  for (const fold of await page.locator("details.bk > summary").all()) await fold.click();
  await page.waitForTimeout(300);
  return { page, errors, close: () => context.close() };
}

async function heard(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Accessibility.enable");
  const { nodes } = await cdp.send("Accessibility.getFullAXTree"), byId = new Map(nodes.map((node) => [node.nodeId, node])), out = [];
  const walk = (id) => {
    const node = byId.get(id), role = node?.role?.value, name = node?.name?.value ?? "";
    if (!node || role === "ListMarker") return;
    if (!node.ignored && ["image", "link", "StaticText"].includes(role)) { out.push({ role, name }); return; }
    if (!node.ignored && ["radio", "checkbox"].includes(role)) out.push({ role: "choice", name });
    for (const child of node.childIds || []) walk(child);
  };
  walk(nodes.find((node) => !node.parentId).nodeId);
  await cdp.detach();
  return out;
}

function measure() {
  const ink = document.createElement("canvas").getContext("2d"), out = { rows: [], wide: document.documentElement.scrollWidth - innerWidth };
  for (const mx of document.querySelectorAll(".mx")) {
    const svg = mx.querySelector("svg"), box = svg.getBoundingClientRect();
    if (!box.width) continue;
    const style = getComputedStyle(mx), em = parseFloat(style.fontSize), display = mx.classList.contains("mx--d"), row = { name: (mx.getAttribute("aria-label") || mx.querySelector("[aria-label]")?.getAttribute("aria-label") || ""), display, em, drawn: svg.querySelectorAll("use").length, missing: [], colour: getComputedStyle(svg).fill === style.color };
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const use of svg.querySelectorAll("use")) {
      const id = use.getAttribute("href").slice(1);
      if (!document.getElementById(id)) { row.missing.push(id); continue; }
      const r = use.getBoundingClientRect();
      left = Math.min(left, r.left); top = Math.min(top, r.top); right = Math.max(right, r.right); bottom = Math.max(bottom, r.bottom);
      if (id === "mI-1D465" && row.letter === undefined) { ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`; row.letter = r.height / ink.measureText("x").actualBoundingBoxAscent; }
    }
    row.out = [box.left - left, box.top - top, right - box.right, bottom - box.bottom].map((v) => Math.round(v / em * 1000) / 1000);
    if (!display) {
      const mark = document.createElement("span"), hold = document.createElement("span");
      hold.style.whiteSpace = "nowrap"; mark.style.cssText = "display:inline-block;width:0;height:0"; mx.before(hold); hold.append(mark, mx);
      row.base = Math.round((svg.getScreenCTM().f - mark.getBoundingClientRect().bottom) * 100) / 100;
      hold.before(mx); hold.remove();
    } else { row.fit = Number(style.getPropertyValue("--fit") || 1); row.over = mx.scrollWidth - mx.clientWidth; row.rolls = /auto|scroll/.test(style.overflowX); }
    out.rows.push(row);
  }
  return out;
}

const worst = { base: 0, letter: [9, 0], fit: 1, formulas: 0, rows: 0 };
async function lesson(world, i, options = {}) {
  const wrong = [], { page, errors, close } = await open(world, i, options), stage = world.stages[i], at = `${stage.id} at ${options.width || 1440}`;
  const drawn = new Map(Object.values(world.maths.formulas).map((f) => [f.said, (f.svg.match(/<use /g) || []).length]));
  try {
    const list = await heard(page), all = tight(list.map((node) => node.name).join("")), { rows, choices } = rowsOf(world, i), names = list.filter((node) => node.role === "choice").map((node) => tight(node.name));
    for (const row of rows) if (!all.includes(row)) wrong.push(`${at}: nobody hears "${row.slice(0, 90)}"`);
    for (const choice of choices) if (!names.some((name) => name.includes(choice))) wrong.push(`${at}: no answer is called "${choice.slice(0, 90)}"`);
    if (/\\[a-z]{2,}|mI-1D|\bformula\d*undefined/i.test(all)) wrong.push(`${at}: a formula is read out as code`);
    const got = await page.evaluate(measure);
    if (got.wide > 0) wrong.push(`${at}: the page is ${got.wide} px wider than the window`);
    for (const row of got.rows) {
      const say = (text) => wrong.push(`${at}: "${row.name.slice(0, 60)}" ${text}`);
      if (!row.name) say("has no words");
      else if (drawn.has(row.name) && drawn.get(row.name) !== row.drawn) say(`is drawn with ${row.drawn} letters of ${drawn.get(row.name)}`);
      if (row.missing.length) { say(`draws with ${row.missing[0]}, which the page does not have`); continue; }
      if (!row.colour) say("has a colour of its own");
      if (row.out.some((v) => v > 0.12)) say(`leaves its box by ${Math.max(...row.out)} em`);
      if (!row.display && Math.max(-row.out[0], -row.out[2]) > 0.3) say(`stands in a box with ${Math.max(-row.out[0], -row.out[2])} em of nothing beside it`);
      if (!row.display && Math.abs(row.base) > 0.6) say(`stands ${row.base} px off the line`);
      if (row.letter !== undefined && (row.letter < 0.86 || row.letter > 1.2)) say(`has an x ${row.letter.toFixed(2)} times the x of the text`);
      if (row.em < 13.9) say(`is set at ${row.em} px: 14 is the least`);
      if (row.display && (row.fit < 0.72 || (row.over > 1 && (row.fit > 0.721 || !row.rolls)))) say(`does not fit: scaled to ${row.fit}, ${row.over} px too wide`);
      if (options.bend) continue;
      if (!row.display) worst.base = Math.max(worst.base, Math.abs(row.base)); else worst.fit = Math.min(worst.fit, row.fit);
      if (row.letter !== undefined) worst.letter = [Math.min(worst.letter[0], row.letter), Math.max(worst.letter[1], row.letter)];
    }
    if (options.width === 390) {
      const told = P.formulaWidths(stage, world.maths, P.mathsKey).advice.map((row) => Number(/is (\d+) px wider/.exec(row.text)[1])), seen = got.rows.filter((row) => row.display && row.over > 1).map((row) => row.over);
      if (told.length !== seen.length || told.some((px, k) => Math.abs(px - seen[k]) > 6)) wrong.push(`${at}: the check says ${told.join(", ") || "none"} px too wide and the page ${seen.join(", ") || "none"}`);
    }
    if (!options.bend) worst.formulas += got.rows.length; if (!options.bend) worst.rows += rows.length + choices.length;
    for (const error of errors) wrong.push(`${at}: ${error}`);
  } finally { await close(); }
  return wrong;
}

const SIZES = [{}, { width: 390, height: 844, touch: true }, { width: 342, height: 700, touch: true }];
for (const [world, size] of [...SIZES.map((size) => [EXEMPLAR, size]), [MADEUP, SIZES[1]]]) { const wrong = []; for (let i = 0; i < world.stages.length; i++) wrong.push(...await lesson(world, i, size)); clean(wrong, `${world.id}: every formula is heard, stands on its line and fits`); }
ok(worst.formulas > 250 && worst.rows > 300, `the module was looked at: ${worst.formulas} formulas, ${worst.rows} rows`);

const once = (text, from, to) => { const next = text.replace(from, to); assert.notEqual(next, text, `the planted build does not apply: ${from}`); return next; };
const WHOLE = { ...SIZES[1], gone: "iv2sls/manifest.json" };
clean(await lesson(EXEMPLAR, 0, WHOLE), "without its manifest the course comes in one file, and its formulas are drawn as well");
ok((await lesson(EXEMPLAR, 0, { ...WHOLE, script: (text) => once(text, "if (!modular) for (const module of topic.modules) ink(module.glyphs);", "") })).some((row) => /which the page does not have/.test(row)), 'the planted build "a course in one file has no outlines" passes');

async function called(script = null) {
  const { page, close } = await open(EXEMPLAR, 0, { ...SIZES[1], script });
  try {
    return await page.evaluate(() => {
      const fold = document.querySelector("details.bk"), link = document.querySelector("a.mx-ref"), line = link.closest("p");
      fold.querySelector("summary").after(document.querySelector(`.mx--d[data-eq="${link.dataset.eq}"]`)); fold.before(line); fold.open = false;
      line.scrollIntoView({ block: "center" }); link.click();
      const shown = document.querySelector(".cite__note .mx--d");
      return Boolean(shown && shown.checkVisibility() && shown.getBoundingClientRect().height > 10);
    });
  } finally { await close(); }
}
ok(await called(), "a formula that stands in a closed proof is shown under the line that names it");
ok(!(await called((text) => once(text, 'folded = box.closest("details:not([open])")', "folded = null"))), 'the planted build "a formula is lit where nobody sees it" passes');

const PLANTED = [
  ["a formula without words", (text) => once(text, /role=\\"img\\" aria-label=\\"[^"]*?\\"/g, 'role=\\"img\\"'), /nobody hears|has no words/],
  ["a formula said as code", (text) => once(text, /role=\\"img\\" aria-label=\\"[^"]*?\\"/g, 'role=\\"img\\" aria-label=\\"\\\\\\\\hat beta\\"'), /nobody hears|read out as code/],
  ["a formula that hangs under its line", (text) => once(text, /vertical-align:(-?[\d.]+)em/g, (all, d) => `vertical-align:${(Number(d) - 0.12).toFixed(3)}em`), /off the line/],
  ["outlines left at home", (text) => { const made = JSON.parse(text); delete made.module.glyphs; return JSON.stringify(made); }, /which the page does not have/],
  ["a letter in a box of one em", (text) => once(text, /style=\\"width:([\d.]+)em;/g, (all, w) => `style=\\"width:${Math.max(1, Number(w))}em;`), /of nothing beside it|times the x|off the line/],
  ["a formula in a colour of its own", (text) => once(text, /<svg viewBox/g, '<svg style=\\"fill:#8fd3ff\\" viewBox'), /a colour of its own/],
  ["an arrow whose frame is crossed", (text) => once(text, /<\/svg><\/g>/g, "</g></svg>"), /is drawn with \d+ letters of/, MADEUP],
  ["a display four times as wide as its letters", (text) => once(text, /--w:([\d.]+)em/g, (all, w) => `--w:${Number(w) * 4}em`), /does not fit|times the x/],
  ["a fold that opens without a look at its formulas", (text) => text, /does not fit: scaled to 1,/, MADEUP, (text) => once(text, /\n *stageEl\.addEventListener\("toggle", fitMaths, true\);/, "")],
];
for (const [what, bend, says, world = EXEMPLAR, script] of PLANTED) {
  const wrong = await lesson(world, world === EXEMPLAR ? 0 : 5, { ...SIZES[1], bend, script });
  ok(wrong.some((row) => says.test(row)), `the planted build "${what}" passes: ${wrong.slice(0, 3).join(" / ") || "nothing said"}`);
}
await browser.close();
console.log(`✓ lab-press-render: ${checks} checks, ${worst.formulas} formulas and ${worst.rows} rows heard at three widths, at most ${worst.base} px off the line, an x of ${worst.letter.map((v) => v.toFixed(2)).join(" to ")} times the text's, displays scaled to ${worst.fit} at the least, ${PLANTED.length} planted wrong builds caught`);
