import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { launch } from "./lib/browser.mjs";

const ROOT = new URL("../", import.meta.url), HOST = "https://lab.test";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const read = (path) => readFileSync(new URL(path, ROOT));
let checks = 0;
const ok = (value, message) => { checks++; assert.ok(value, message); };
const same = (a, b, message) => { checks++; assert.deepEqual(a, b, message); };
const course = (id, i) => `/lab/course.html?m=${id}#s${i}`;
const stagesOf = (id) => JSON.parse(read(`assets/data/courses/${id}/manifest.json`)).totalStages, OLS = stagesOf("ols"), IV = stagesOf("iv2sls");
const LESSONS = JSON.parse(read("assets/data/courses/ols.json")).modules.flatMap((module) => module.stages), RIGHT = LESSONS[3].answer, WRONG = RIGHT ? 0 : 1;
const PRINTS = ["foundations", "ols", "iv2sls", "var"].map((id) => [id, JSON.parse(read(`assets/data/courses/${id}.json`)).modules.flatMap((module) => module.stages).findIndex((stage) => stage.type === "code" && !/\bplt\.|\.plot\(/.test(stage.code))]).find(([, i]) => i >= 0);

const browser = await launch();

function python() {
  window.__runs = [];
  window.loadPyodide = async (config = {}) => {
    const loadedPackages = Object.fromEntries((config.packages || []).map((name) => [name, "default channel"]));
    let out = () => {};
    return {
      loadedPackages, loadPackage: async (names) => { for (const name of [].concat(names)) loadedPackages[name] = "default channel"; },
      setStdout: (to) => { out = to ? to.batched : () => {}; }, setStderr: () => {},
      runPythonAsync: async (code) => {
        window.__runs.push(code);
        if (code === "_grab_figs()") return { toJs: () => window.__figs || [], destroy: () => {} };
        if (window.__gate && !/matplotlib\.use/.test(code)) await window.__gate;
        if (/BREAK/.test(code)) throw new Error('Traceback (most recent call last):\n  File "<exec>", line 2, in <module>\nNameError: name \'BREAK\' is not defined');
        for (const [, text] of code.matchAll(/^print\("([^"]*)"\)$/gm)) out(text);
        return undefined;
      },
    };
  };
}

async function open(path, { width = 1440, height = 900, touch = false, motion = false, edits = {}, mocks = {}, api = true } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, reducedMotion: motion ? "no-preference" : "reduce" });
  await context.addInitScript(python);
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== HOST) return route.abort();
    if (url.pathname.startsWith("/api/")) return api ? route.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' }) : route.abort();
    const file = decodeURIComponent(url.pathname).replace(/^\//, "").replace(/\/$/, "/index.html");
    if (mocks[file]) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(mocks[file]) });
    if (!existsSync(new URL(file, ROOT))) return route.fulfill({ status: 404, contentType: "text/plain", body: "none" });
    let body = read(file);
    for (const [from, to] of edits[file] || []) { const text = body.toString("utf8"); assert.equal(text.split(from).length, 2, `the planted build no longer applies exactly once to ${file}: ${from}`); body = Buffer.from(text.replace(from, () => to)); }
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] || "application/octet-stream", body });
  });
  await page.goto(HOST + path, { waitUntil: "load" });
  await page.waitForFunction(() => (document.querySelector("#cPos") ? /\d/.test(document.querySelector("#cPos").textContent) : !document.querySelector("#course") && document.querySelector("#projectTasks input")));
  return { page, errors, close: () => context.close() };
}
const at = (page, position) => page.waitForFunction((want) => document.querySelector("#cPos").textContent.trim() === want, position, { timeout: 5000 });
const done = (page) => page.evaluate(() => window.IEWTStorage.progress());

async function spine(edits) {
  const { page, errors, close } = await open(course("ols", 0), { edits });
  try {
    same(await page.locator(".spine__seg").count(), OLS, "one segment stands for each lesson");
    same(await page.locator('.spine__seg[tabindex="0"]').count(), 1, "the spine is one tab stop");
    await page.locator('.spine__seg[data-i="7"]').hover();
    ok((await page.locator(".spine__say").innerText()).replace(/\s+/g, " ").trim().startsWith(`8 ${LESSONS[7].title}`) && await page.locator(".spine.is-reading").count() === 1, "a segment under the pointer is read out");
    await page.locator('.spine__seg[data-i="7"]').click();
    await at(page, `8 / ${OLS}`);
    same(await page.locator('.spine__seg[aria-current="true"]').getAttribute("data-i"), "7", "the lesson that is open is the one marked");
    await page.locator('.spine__seg[data-i="7"]').focus();
    await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
    same(await page.evaluate(() => document.activeElement.dataset.i), "9", "arrows walk along the spine without turning the page");
    same(await page.locator("#cPos").innerText(), `8 / ${OLS}`, "walking along the spine opens nothing");
    const box = await page.locator("#cNav").boundingBox();
    await page.mouse.move(box.x + 30, box.y + 12); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.5, box.y + 12, { steps: 6 }); await page.mouse.move(box.x + box.width - 4, box.y + 12, { steps: 6 }); await page.mouse.up();
    await at(page, `${OLS} / ${OLS}`);
    same(await done(page), {}, "looking at a lesson completes nothing");
    await page.mouse.move(700, 600); await page.setViewportSize({ width: 390, height: 844 });
    const fits = () => document.documentElement.scrollWidth <= innerWidth;
    await page.waitForFunction(fits, null, { timeout: 3000 }).catch(() => {});
    ok(await page.evaluate(fits), "a window that becomes narrow after the spine was read cannot be pushed sideways");
    same(errors, [], "the spine raises no error");
  } finally { await close(); }
}

async function keys(edits) {
  const { page, errors, close } = await open(course("ols", 3), { edits });
  try {
    await page.keyboard.press(String(RIGHT + 1));
    ok(await page.locator(`.quiz__choice input[value="${RIGHT}"]`).isChecked(), "a digit chooses its answer");
    await page.keyboard.press("Enter");
    ok(await page.locator(".quiz.is-solved").count() === 1 && /^Correct\./.test(await page.locator(".quiz__feedback").innerText()), "Enter checks the answer");
    same(await done(page), { ols: { done: [3] } }, "a right answer completes its lesson and no other");
    ok(await page.locator('.spine__seg[data-i="3"].is-done').count() === 1, "its segment is lit");
    const frames = await page.evaluate((fifth) => new Promise((resolve) => {
      let n = 0;
      const watch = () => { n++; if (document.querySelector("#cPos").textContent.trim() === fifth || n > 60) resolve(n); else requestAnimationFrame(watch); };
      document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); requestAnimationFrame(watch);
    }), `5 / ${OLS}`);
    ok(frames <= 2, `the next lesson stands ${frames} frames after the key, not two`);
    await page.keyboard.press("Alt+ArrowLeft"); await at(page, `4 / ${OLS}`);
    await page.keyboard.press("ArrowRight"); await page.waitForTimeout(60);
    same(await page.locator("#cPos").innerText(), `4 / ${OLS}`, "a bare arrow turns no page");
    await page.keyboard.press("Alt+ArrowRight"); await at(page, `5 / ${OLS}`);
    same(errors, [], "the keys raise no error");
  } finally { await close(); }
}

async function still(edits) {
  const { page, errors, close } = await open(course("iv2sls", 0), { edits });
  try {
    same(await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter), "stable", "a long lesson takes no width for its scroll bar");
    const where = () => page.evaluate(() => [".course-head", "#cNav", ".course-foot", ".stage__kicker"].map((q, k) => { const r = document.querySelector(q).getBoundingClientRect(); return [q, k < 3 ? Math.round(r.left) : 0, Math.round(r.top), Math.round(r.height)]; }));
    const first = await where();
    for (let i = 1; i < IV; i++) {
      await page.keyboard.press("Alt+ArrowRight"); await at(page, `${i + 1} / ${IV}`);
      same(await where(), first, `lesson ${i + 1} stands where the one before it stood: the name, the spine, the first line and the foot`);
    }
    same(errors, [], "a whole course raises no error");
  } finally { await close(); }
}

async function editor(edits) {
  const { page, errors, close } = await open(course("ols", 1), { edits });
  try {
    const area = page.locator(".cell__editor");
    await area.fill("for k in range(3):"); await area.press("End"); await area.press("Enter"); await page.keyboard.type("a = 1"); await area.press("Enter"); await page.keyboard.type("b = 2");
    same(await area.inputValue(), "for k in range(3):\n    a = 1\n    b = 2", "a block is indented for the reader");
    await area.press("Shift+Tab");
    same(await area.inputValue(), "for k in range(3):\n    a = 1\nb = 2", "Shift and Tab step back out of the block");
    same(await page.locator(".cell__hl .ln").count(), 3, "every line has its number");
    await area.press("Escape"); await area.press("Tab");
    ok(await page.evaluate(() => document.activeElement !== document.querySelector(".cell__editor")), "Escape, then Tab, leaves the editor");
    await area.fill('print("one")\nprint("two")');
    await page.evaluate(() => { window.__gate = new Promise((go) => { window.__go = go; }); });
    await page.locator(".cell__run").click();
    await page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-running"));
    ok(await page.locator('.cell__run[aria-busy="true"]').isDisabled(), "a cell that runs says so and cannot be run twice");
    await page.evaluate(() => { window.__go(); window.__gate = null; });
    await page.waitForFunction(() => document.querySelector(".cell").classList.contains("is-ran"));
    same((await page.locator(".cell__stream").textContent()).trim(), "one\ntwo", "each printed line stands on its own line");
    same(await done(page), { ols: { done: [1] } }, "a run that ends completes the lesson");
    await area.fill("a = 1\nBREAK"); await page.locator(".cell__run").click();
    await page.locator(".err").waitFor();
    same(await page.locator(".err").count(), 1, "one error is one message");
    ok(/NameError on line 2/.test(await page.locator(".err__what").innerText()) && /does not know BREAK/.test(await page.locator(".err__say").innerText()), "an error names the reader's line and says what to do");
    ok(await page.locator(".ln").nth(1).evaluate((node) => node.classList.contains("is-bad")), "that line is marked in the editor");
    same(errors, [], "the editor raises no error");
  } finally { await close(); }
}

async function result(edits) {
  const desk = await open(course(...PRINTS), { edits });
  try {
    ok(await desk.page.locator(".stage__guide .stage__out").count() === 1 && await desk.page.locator(".cell .cell__out").count() === 0, "a lesson that only prints has its result on the reader's page, not under the editor");
    await desk.page.locator(".cell__editor").fill('print("one")'); await desk.page.locator(".cell__run").click();
    await desk.page.waitForFunction(() => document.querySelector(".stage__out .cell__stream")?.textContent.trim() === "one");
    ok(await desk.page.evaluate(() => { const r = document.querySelector(".stage__out").getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), "and it is on the screen when the run ends");
    await desk.page.locator(".cell__editor").fill("a = 1"); await desk.page.locator(".cell__run").click();
    await desk.page.waitForFunction(() => /printed nothing/.test(document.querySelector(".stage__out").textContent));
    ok(true, "a run without output says so");
    same(desk.errors, [], "a result raises no error");
  } finally { await desk.close(); }
  const phone = await open(course("ols", 1), { edits, width: 390, height: 844, touch: true });
  try {
    await phone.page.locator(".cell__editor").fill('print("one")\n' + "a = 1\n".repeat(40)); await phone.page.locator(".cell__run").click();
    await phone.page.locator(".cell__way").waitFor();
    await phone.page.locator(".cell__way").click();
    await phone.page.waitForFunction(() => { const r = document.querySelector(".cell__stream").getBoundingClientRect(); return r.top > 40 && r.top < innerHeight - 80; });
    same(await phone.page.locator(".cell__way").count(), 0, "one button leads to a result below the fold, and goes when it is there");
    same(phone.errors, [], "the way to a result raises no error");
  } finally { await phone.close(); }
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 50" onload="window.__bad=1"><script>window.__bad=2</script><defs><path id="dot" d="M0 0L1 1"/><path id="spare" d="M0 0"/></defs><foreignObject><div>x</div></foreignObject><a href="javascript:window.__bad=3"><path d="M0 0L5 5"/></a><path d="M0 0L9 9" style="stroke: #8dbbff; background: url(https://evil.test/x)" onclick="window.__bad=4"/><path d="M1 1L2 2" style="fill: none; stroke: #8dbbff"/><use xlink:href="#dot" x="3" y="4"/><use xlink:href="https://evil.test/a.svg#b"/><image xlink:href="https://evil.test/p.png"/></svg>';
async function figures(edits) {
  const { page, errors, close } = await open(course("ols", 1), { edits });
  try {
    const seen = await page.evaluate((svg) => {
      const item = JSON.stringify({ svg, w: 100, h: 50, title: "<img src=x onerror=window.__bad=5>", keys: [["the line", "line", "#8dbbff"]], x: "hours", y: "score" }), host = document.createElement("div");
      document.body.append(host); window.Lab.renderFigs(host, [item, item]);
      const all = [...host.querySelectorAll("*")], ids = [...host.querySelectorAll("[id]")].map((node) => node.id);
      return { names: [...new Set(all.map((node) => node.localName))].sort(), on: all.flatMap((node) => [...node.attributes]).filter((a) => /^on/i.test(a.name) || /evil|javascript/i.test(a.value)).map((a) => a.name + "=" + a.value), ids, links: [...host.querySelectorAll("use")].map((node) => node.getAttribute("xlink:href")), title: host.querySelector(".plot__title").textContent, label: host.querySelector("svg").getAttribute("aria-label"), stroke: host.querySelectorAll("path[style]")[0].getAttribute("style") };
    }, SVG);
    await page.waitForTimeout(50);
    ok(!seen.names.some((name) => ["script", "foreignobject", "foreignObject", "a", "image", "iframe"].includes(name)) || !seen.on.length && !seen.names.includes("script") && !seen.names.includes("foreignObject"), `only drawing gets through, not ${seen.names}`);
    same(seen.on, [], "no handler and no foreign address gets through");
    same(await page.evaluate(() => window.__bad), undefined, "nothing in a figure runs");
    same(new Set(seen.ids).size, seen.ids.length, "two figures on one page share no id");
    ok(seen.links.filter(Boolean).every((href) => seen.ids.includes(href.slice(1))), "a figure's own links still point into it");
    same(seen.title, "<img src=x onerror=window.__bad=5>", "a title is text");
    ok(/across: hours. up: score. shown: the line/.test(seen.label), "a figure says in words what it shows");
    ok(/var\(--ice/.test(seen.stroke), "a figure takes its colours from the page");
    same(errors, [], "a hostile figure raises no error");
  } finally { await close(); }
}

async function wires(edits) {
  const { page, errors, close } = await open(course("foundations", 5), { edits });
  try {
    const left = (i) => page.locator(".match-lab__left").nth(i), right = (i) => page.locator(".match-lab__right").nth(i);
    const ends = () => page.evaluate(() => [...document.querySelectorAll(".match-lab__wires path.is-on")].map((path) => { const o = path.ownerSVGElement.getBoundingClientRect(), a = path.getPointAtLength(0), b = path.getPointAtLength(path.getTotalLength()), near = (p) => Math.min(...[...document.querySelectorAll(".match-lab__pin")].map((pin) => { const r = pin.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - o.left - p.x, r.top + r.height / 2 - o.top - p.y); })); return [near(a), near(b)]; }));
    await left(0).click(); await right(0).click();
    same(await page.locator("select").nth(0).inputValue(), await right(0).innerText(), "a line drawn is an answer chosen");
    const one = await ends();
    ok(one.length === 1 && one[0].every((gap) => gap < 1), `a line ends on its two points, not ${JSON.stringify(one)} px away`);
    await left(1).click(); await right(0).click();
    same([await page.locator("select").nth(0).inputValue(), (await ends()).length], ["", 1], "one piece of evidence serves one role");
    const from = await left(2).boundingBox(), to = await right(1).boundingBox();
    await page.mouse.move(from.x + 20, from.y + 30); await page.mouse.down(); await page.mouse.move(to.x + 40, to.y + 30, { steps: 8 });
    ok(await page.locator(".match-lab__wires .is-loose[d]").count() === 1, "a line follows the hand while it is drawn");
    await page.mouse.up();
    same(await page.locator("select").nth(2).inputValue(), await right(1).innerText(), "a line can be drawn in one pull");
    await page.locator("select").nth(0).selectOption({ index: 3 });
    same((await ends()).length, 3, "a choice made with the keyboard draws its line too");
    const pairs = await page.evaluate(async () => (await (await fetch("/assets/data/courses/foundations/probability.json")).json()).module.stages[5].pairs.map((pair) => pair.right));
    for (let i = 0; i < pairs.length; i++) await page.locator("select").nth(i).selectOption({ label: pairs[(i + 1) % pairs.length] });
    await page.getByRole("button", { name: "Check map" }).click();
    same([await page.locator(".match-lab__left.is-out").count(), await page.locator(".match-lab__wires .is-out").count()], [pairs.length, pairs.length], "lines in the wrong place are shown to be so");
    same(await done(page), {}, "a wrong map completes nothing");
    for (let i = 0; i < pairs.length; i++) await page.locator("select").nth(i).selectOption({ label: pairs[i] });
    await page.getByRole("button", { name: "Check map" }).click();
    same(await done(page), { foundations: { done: [5] } }, "a right map completes its lesson");
    same(errors, [], "the map raises no error");
  } finally { await close(); }
}

const LONG = () => {
  const payload = JSON.parse(read("assets/data/courses/ols/ols-line.json")), stages = payload.module.stages;
  const inline = (w) => `<span class="mx" role="img" aria-label="y" style="width:${w}em;vertical-align:-0.2em"><svg viewBox="0 -700 ${w * 1000} 900" aria-hidden="true" focusable="false"><g transform="scale(1 -1)"><use href="#mA"/></g></svg></span>`;
  const shown = (w, key) => `<div class="mx mx--d" data-eq="${key}" style="--w:${w}em"><span role="img" aria-label="y"><svg viewBox="0 -700 ${w * 1000} 900" aria-hidden="true" focusable="false"><g transform="scale(1 -1)"><use href="#mA"/></g></svg></span><span class="mx__n">(1)</span></div>`;
  payload.module.glyphs = { mA: "M0 0H3000V700H0Z" };
  payload.module.refs = [{ key: "one", n: 1, authors: "A. Reader", year: 1999, title: "A first reference", where: "A Journal 1(1)", href: "https://doi.org/10.1000/1" }];
  stages[0].figure = "ols/nobody-drew-this";
  stages[0].html = `<p id="line">Write it as ${inline(3)} with care <a class="cite" href="https://doi.org/10.1000/1" data-ref="one">[1]</a> and <a class="mx-ref" id="near" href="#eq-a" data-eq="a">(1)</a>.</p><ul><li>and in a line ${inline(28)}.</li></ul><ol id="claims"><li>a first claim</li><li>a second claim</li></ol>${shown(21, "a")}<div class="tablewrap"><table><thead><tr><th scope="col">F</th><th scope="col">Centre of the estimate</th><th scope="col">Share of the bias left</th><th scope="col">Its interval covers the truth</th></tr></thead><tbody><tr><td>1</td><td>0.80</td><td>all of it</td><td>0 %</td></tr></tbody></table></div><section class="bk bk--statement"><h3 class="bk__t">Claim</h3><p>True.</p></section><details class="bk bk--proof"><summary>Why</summary><p>Because.</p></details>${"<p>Words that go on and on, line after line, until the formula has left the screen for good.</p>".repeat(24)}<p>Read <a class="mx-ref" id="far" href="#eq-a" data-eq="a">(1)</a> again.</p>`;
  stages[1].after = "<p>Now you know why.</p>";
  stages[2] = { ...stages[1], id: stages[2].id, title: "The same, with nothing worked out before" };
  stages[1].first = { out: "slope 0.84" }; delete stages[2].first;
  stages[3].why = stages[3].choices.map((_, k) => "Reason " + k + ".");
  stages[3].hints = ["First.", "Second."];
  return payload;
};
async function long(edits) {
  const { page, errors, close } = await open(course("ols", 0), { edits, width: 390, height: 844, touch: true, mocks: { "assets/data/courses/ols/ols-line.json": LONG() } });
  try {
    const line = await page.evaluate(() => { const p = document.querySelector("#line"), mx = p.querySelector("svg").getBoundingClientRect(), ink = p.querySelector("use").getBoundingClientRect(), r = document.createRange(); r.setStart(p.firstChild, 0); r.setEnd(p.firstChild, 5); const w = r.getBoundingClientRect(); return { off: Math.abs(mx.top + mx.height / 2 - w.top - w.height / 2), ink: Math.min(ink.width, ink.height) }; });
    ok(line.off < 10 && line.ink > 5, `a formula is drawn, and stands in its line: ${JSON.stringify(line)}`);
    const wide = await page.evaluate(() => { const box = document.querySelector(".mx--d"); return { fit: Number(box.style.getPropertyValue("--fit")), page: document.documentElement.scrollWidth - innerWidth, room: box.scrollWidth <= box.clientWidth + 1 }; });
    ok(wide.fit >= 0.72 && wide.fit < 1 && wide.page <= 0 && wide.room, `a formula wider than the phone is scaled to it: ${JSON.stringify(wide)}`);
    const list = await page.evaluate(() => { const claims = [...document.querySelectorAll("#claims > li")], mark = (node) => getComputedStyle(node, "::before"), dot = mark(document.querySelector(".stage__text ul > li")); return { counted: [getComputedStyle(claims[0].parentNode).counterReset, ...claims.map((node) => getComputedStyle(node).counterIncrement), mark(claims[1]).content], wide: parseFloat(mark(claims[1]).width) > 6, dot: [dot.content, dot.width] }; });
    same(list, { counted: ["item 0", "item 1", "item 1", "counter(item)"], wide: true, dot: ['""', "4px"] }, "a numbered list shows its numbers, another its dots");
    ok(await page.locator(".bk--proof p").isHidden(), "a proof is folded until it is asked for");
    await page.locator(".bk--proof summary").click();
    ok(await page.locator(".bk--proof p").isVisible(), "and opens in place");
    await page.locator(".cite").click();
    ok(/A first reference/.test(await page.locator(".cite__note").innerText()) && await page.locator('.cite__note a[href="https://doi.org/10.1000/1"]').count() === 1, "a citation opens its reference where it stands");
    same(page.url().replace(/#.*/, ""), HOST + "/lab/course.html?m=ols", "and does not leave the page");
    await page.locator(".cite").click();
    same(await page.locator(".cite__note").count(), 0, "and closes it again");
    await page.locator("#near").click();
    ok(await page.locator(".mx--d.is-lit").count() === 1 && await page.locator(".cite__note").count() === 0, "a numbered formula in sight lights up");
    await page.locator("#far").click();
    ok(await page.locator(".cite__note .mx--d").count() === 1, "one that has left the screen comes to the reader");
    ok(/#s0$|m=ols$/.test(page.url()), "and the address still names the lesson");
    same(await page.locator(".stage__touch").count(), 0, "a picture nobody has drawn leaves no hole");
    await page.locator("#cNext").click(); await at(page, `2 / ${OLS}`);
    const shown = () => page.evaluate(() => [document.querySelector(".cell__stream")?.textContent || "", document.querySelectorAll(".cell__first").length, document.querySelector(".stage__after").hidden, document.querySelectorAll(".guess").length, window.__runs.length]);
    await page.waitForTimeout(250);
    same(await shown(), ["", 0, true, 1, 0], "a lesson that asks keeps its result and the words about it until the reader has answered");
    await page.getByLabel("Your guess, before you look").fill("about <i>two</i>");
    const press = await page.getByRole("button", { name: "Look", exact: true }).boundingBox();
    ok(press.width >= 44 && press.height >= 44 && press.x + press.width <= 390, `Look is a place for a finger: ${JSON.stringify(press)}`);
    await page.getByRole("button", { name: "Look", exact: true }).click();
    same(await shown(), ["slope 0.84", 1, false, 0, 0], "Look brings both at once, and nothing has run");
    same([await page.locator(".guess__said").innerText().then((text) => text.replace(/[\u201c\u201d"]/g, "")), await page.evaluate(() => document.activeElement.classList.contains("stage__after"))], ["You said: about <i>two</i>", true], "the words begin with what the reader said, and the reader stands at them");
    ok(!((await done(page)).ols?.done || []).includes(1), "a look does not finish a lesson");
    await page.locator("#cNext").click(); await at(page, `3 / ${OLS}`);
    ok(await page.locator(".stage__after").isHidden(), "where nothing stands they wait too");
    await page.getByLabel("Your guess, before you run it").fill("about <b>one</b>");
    await page.locator(".cell__editor").fill('print("x")'); await page.locator(".cell__run").click();
    await page.locator(".stage__after").waitFor();
    ok(/Now you know why/.test(await page.locator(".stage__after").innerText()), "and come once it has ended");
    same([await page.locator(".guess__said").innerText().then((text) => text.replace(/[\u201c\u201d"]/g, "")), await page.locator(".guess").count()], ["You said: about <b>one</b>", 0], "with what the reader expected, as text");
    await page.goto(HOST + course("ols", 3)); await page.reload(); await at(page, `4 / ${OLS}`);
    await page.locator(".quiz__hint").click(); await page.locator(".quiz__hint").click();
    same(await page.locator(".quiz__feedback").innerText(), "Second.", "hints come one by one");
    await page.locator(".quiz__choice").nth(WRONG).click(); await page.locator(".quiz__check").click();
    same((await page.locator(".quiz__feedback").innerText()).trim(), `Reason ${WRONG}.`, "a wrong answer is told its own reason");
    await page.locator(".quiz__choice").nth(RIGHT).click(); await page.locator(".quiz__check").click();
    same(await page.locator(".quiz__why").allInnerTexts(), ["Reason 0.", "Reason 1.", "Reason 2.", "Reason 3."].slice(0, await page.locator(".quiz__choice").count()), "once it is solved every answer says why");
    ok(await page.evaluate(() => { const r = document.querySelector(".quiz__feedback").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), "and the explanation is on the screen");
    same(errors, [], "a long lesson raises no error");
  } finally { await close(); }
}

const TALL = () => { const payload = JSON.parse(read("assets/data/courses/var/var-from-ar1-to-var.json")); payload.module.stages[0].html += "<p>Words that go on and on, line after line.</p>".repeat(40); return payload; };
async function figure(edits) {
  const { page, errors, close } = await open(course("var", 0), { edits, mocks: { "assets/data/courses/var/var-from-ar1-to-var.json": TALL() } });
  try {
    await page.waitForFunction(() => document.querySelector(".stage__touch")?.dataset.film === "on" && document.querySelector(".fm-figline span")?.textContent);
    const stand = () => page.evaluate(() => { const box = (q) => document.querySelector(q).getBoundingClientRect(), f = box(".stage__touch"); return { gap: Math.round(f.top - box(".stage__guide").top), top: Math.round(f.top), free: Math.round(box(".course-foot").top - f.bottom) }; });
    const rest = await stand();
    ok(Math.abs(rest.gap) <= 1 && rest.free >= 0, `the figure begins beside the first line and ends above the foot: ${JSON.stringify(rest)}`);
    await page.evaluate(() => scrollTo(0, 700)); await page.waitForTimeout(80);
    same((await stand()).top, 80, "it stays in sight while the words go by");
    await page.evaluate(() => scrollTo(0, 0));
    const first = await page.evaluate(() => { document.querySelector(".stage__touch").dataset.me = "kept"; return document.querySelector(".fm-figline span").textContent; });
    await page.locator("#cNext").click(); await at(page, `2 / ${stagesOf("var")}`);
    ok(await page.locator('.stage__touch[data-me="kept"]').count() === 1, "between two readings the figure stays and only its picture turns");
    await page.waitForFunction((was) => document.querySelector(".fm-figline span").textContent !== was, first);
    same(await page.locator(".stage__touch").count(), 1, "one reading has one figure");
    same(errors, [], "a figure that stays raises no error");
  } finally { await close(); }
  const lost = TALL(); lost.module.stages[0].figure = "var/nobody-drew-this";
  const back = await open(course("var", 1), { edits, mocks: { "assets/data/courses/var/var-from-ar1-to-var.json": lost } });
  try {
    await back.page.waitForFunction(() => document.querySelector(".stage__touch")?.dataset.film === "on" && document.querySelector(".fm-figline span")?.textContent);
    await back.page.locator("#cPrev").click(); await at(back.page, `1 / ${stagesOf("var")}`);
    await back.page.waitForFunction(() => !document.querySelector(".stage__touch"), null, { timeout: 4000 }).catch(() => {});
    same([await back.page.locator(".stage__touch").count(), back.errors], [0, []], "a picture nobody has drawn is not another one because its film stands already");
  } finally { await back.close(); }
}

async function decisions(edits) {
  const { page, errors, close } = await open(course("foundations", 4), { edits });
  try {
    const steps = await page.evaluate(async () => (await (await fetch("/assets/data/courses/foundations/probability.json")).json()).module.stages[4].steps);
    for (const [k, step] of steps.entries()) {
      same(await page.locator(".case-study__step").innerText(), `Decision ${k + 1} of ${steps.length}`, "a case goes one decision at a time");
      await page.locator(`.case-study__choice[data-answer="${step.answer}"]`).click();
      await page.waitForFunction((n) => document.querySelectorAll(".case-study__past li").length === n, k + 1);
      ok((await page.locator(".case-study__past li").nth(k).innerText()).includes(step.explain), "a decision that is made stays on the page with its reason");
    }
    ok(await page.locator(".case-study__complete").count() === 1, "and the case ends");
    same(await done(page), { foundations: { done: [4] } }, "a case that is decided completes its lesson");
    same(errors, [], "a case raises no error");
  } finally { await close(); }
}

async function flick(edits) {
  const { page, errors, close } = await open(course("ols", 1), { edits, width: 1024, height: 768, touch: true });
  try {
    const cdp = await page.context().newCDPSession(page), send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const r = await page.locator(".stage__handle").boundingBox(), n = await page.locator("#cNext").boundingBox(), x = r.x + r.width / 2;
    await page.evaluate(() => { window.__held = []; addEventListener("touchmove", (e) => window.__held.push(e.defaultPrevented)); });
    await send("touchStart", x, r.y + 140);
    for (let k = 1; k <= 6; k++) await send("touchMove", x + 16 * k, r.y + 140);
    await send("touchEnd");
    same(await page.evaluate(() => [window.__held.length > 0, window.__held.filter((kept) => !kept).length]), [true, 0], "every move of the divider is the divider's own, so the browser makes no fling of it");
    await page.waitForTimeout(90);
    ok((await page.locator(".stage__handle").boundingBox()).x > r.x + 40, "a finger moves the divider");
    await send("touchStart", n.x + n.width / 2, n.y + n.height / 2); await send("touchEnd");
    await at(page, `3 / ${OLS}`);
    ok(true, "and the tap that follows a quick drag counts");
    same(errors, [], "a quick drag raises no error");
  } finally { await close(); }
}

async function phone(edits) {
  const { page, errors, close } = await open("/lab/projects/macro-forecasting-desk/", { edits, width: 390, height: 844, touch: true });
  try {
    await page.waitForFunction(() => /2024/.test(document.querySelector(".fm-figline")?.textContent || ""));
    const stand = () => page.evaluate(() => { const box = (q) => document.querySelector(q).getBoundingClientRect(); return { under: Math.round(box(".project-tasks").top - Math.max(box(".desk__see").bottom, box(".fm-figline span").bottom)), over: Math.round(box(".desk__see").top - box(".project-head").bottom), top: Math.round(box(".desk__see").top), ground: getComputedStyle(document.querySelector(".desk__see"), "::before").opacity }; });
    const rest = await stand();
    ok(rest.under >= 0 && rest.over <= 8 && rest.ground === "0", `on a phone the figure stands between the name and the tasks and covers neither: ${JSON.stringify(rest)}`);
    await page.evaluate(() => scrollTo(0, 420)); await page.waitForFunction(() => getComputedStyle(document.querySelector(".desk__see"), "::before").opacity === "1");
    same((await stand()).top, 48, "and stays while the tasks go by");
    same(errors, [], "a project on a phone raises no error");
  } finally { await close(); }
}

async function project(edits) {
  const { page, errors, close } = await open("/lab/projects/fx-volatility-risk/", { edits });
  try {
    await page.waitForFunction(() => /2025/.test(document.querySelector(".fm-figline")?.textContent || ""));
    same(await page.locator(".task.is-open").getAttribute("data-task"), "build-returns", "the first open task turns the figure");
    await page.locator('[data-task="forecast-var"] .task__open').click();
    await page.waitForFunction(() => /5 of 539/.test(document.querySelector(".fm-figline").textContent));
    const grip = page.locator(".fm-grip"); await grip.focus();
    const before = await page.locator(".fm-figline b").innerText();
    for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowLeft");
    await page.waitForFunction((was) => document.querySelector(".fm-figline b").textContent !== was, before);
    ok(/^\d+ of 539$/.test(await page.locator(".fm-figline b").innerText()), "the line can be moved with the keyboard, and the count follows");
    await page.locator('[data-task="build-returns"] input').check();
    ok(await page.locator('[data-task="build-returns"].is-done').count() === 1 && /1 of 6 done/.test(await page.locator("#projectProgressText").innerText()), "a task that is done is lit and counted");
    same(await page.evaluate(() => window.IEWTStorage.projects()["fx-volatility-risk"]), { mode: "guided", done: ["build-returns"] }, "and kept");
    await page.getByRole("button", { name: "Unguided" }).click();
    same(await page.locator("#projectTasks small").count(), 0, "unguided leaves the names alone");
    same(await page.locator(".task.is-open").getAttribute("data-task"), "forecast-var", "and keeps the task that is open");
    same(errors, [], "the project raises no error");
  } finally { await close(); }
}

async function fits() {
  const wrong = [], checked = [];
  for (const [width, height, touch] of [[320, 640, true], [360, 740, true], [390, 844, true], [768, 1024, true], [1024, 768, true], [1440, 900, false], [2560, 1440, false]]) {
    for (const path of [course("ols", 0), course("ols", 1), course("ols", 2), course("var", 20), course("ols", 14), course("foundations", 4), course("financial", 30), "/lab/projects/factor-pricing-lab/"]) {
      const { page, errors, close } = await open(path, { width, height, touch });
      const seen = await page.evaluate((touch) => {
        const small = [...document.querySelectorAll("main button, main input:not([type=range]), main select, main a.btn")].filter((node) => { const r = node.getBoundingClientRect(), s = getComputedStyle(node), wide = !touch ? 24 : innerWidth < 360 && node.matches(".spine.is-long .course-nav__mod") ? 38 : 44; return r.width && s.visibility !== "hidden" && !node.closest(".visually-hidden, [hidden]") && !node.matches(".spine__seg") && (r.width < wide - 0.5 || r.height < (touch ? 44 : 24) - 0.5) && !(node.closest("label") && node.closest("label").getBoundingClientRect().height >= 44); }).map((node) => (node.className || node.id || node.tagName + " " + node.textContent.trim().slice(0, 24)) + " " + Math.round(node.getBoundingClientRect().width) + "x" + Math.round(node.getBoundingClientRect().height));
        const levels = [...document.querySelectorAll("h1,h2,h3,h4")].filter((node) => node.getClientRects().length).map((node) => Number(node.tagName[1]));
        return { through: /\u2044\u221a/.test(document.body.innerText), over: document.documentElement.scrollWidth - Math.round(document.body.getBoundingClientRect().width), small: [...new Set(small)], h1: levels.filter((n) => n === 1).length, skip: levels.some((n, i) => i && n > levels[i - 1] + 1), running: document.getAnimations().filter((a) => a.playState === "running" && a.effect.getTiming().iterations === Infinity).length };
      }, touch);
      checked.push([path, width]);
      if (JSON.stringify(seen) !== JSON.stringify({ through: false, over: 0, small: [], h1: 1, skip: false, running: 0 }) || errors.length) wrong.push({ path, width, ...seen, errors });
      await close();
    }
  }
  same(wrong, [], "at every size: no sideways scroll, no small target, one h1, no skipped heading, nothing turning at rest, no root drawn through its slash, no error");
  same(checked.length, 56, "eight pages at seven sizes were read");
}

const PARTS = { spine, keys, still, editor, result, figures, wires, long, figure, flick, decisions, project, phone };
const only = process.env.LAB_ONLY;
for (const [name, run] of Object.entries(PARTS)) if (!only || only === name) await run({});
if (!only || only === "fits") await fits();

const COURSE = "assets/js/lab-course.js", CORE = "assets/js/lab-core.js", CSS = "assets/css/site-course.css", DESK = "assets/js/project.js";
const PLANTED = [
  ["the spine opens what it reads", "spine", { [COURSE]: [["seg.tabIndex = -1; next.tabIndex = 0; next.focus();", "seg.tabIndex = -1; next.tabIndex = 0; next.focus(); go(+next.dataset.i);"]] }],
  ["the words of the spine stay where a wide window had them", "spine", { [COURSE]: [['wide = navEl.clientWidth; reading.style.transform = "";', "wide = navEl.clientWidth;"]] }],
  ["every segment is a tab stop", "spine", { [COURSE]: [["seg.tabIndex = i === current ? 0 : -1;", "seg.tabIndex = 0;"]] }],
  ["Enter goes on without a check", "keys", { [COURSE]: [["if (check) check.click(); else nextBtn.click();", "nextBtn.click();"]] }],
  ["a bare arrow turns the page", "keys", { [COURSE]: [["if (e.altKey && !field) {", "if (!field) {"]] }],
  ["the foot goes with the words", "still", { [CSS]: [[".course-foot { position: sticky; bottom: 0;", ".course-foot { position: relative; bottom: 0;"]] }],
  ["printed lines run together", "editor", { [CORE]: [['write(s.endsWith("\\n") ? s : s + "\\n")', "write(s)"]] }],
  ["a printed result stands under the editor", "result", { [COURSE]: [["const outEl = figsEl && !draws && st.type", "const outEl = false && st.type"]] }],
  ["a result below the fold is not announced", "result", { [CORE]: [["      lead([figs, out]);\n", ""]] }],
  ["the editor keeps the keyboard", "editor", { [CORE]: [['if (e.key === "Escape") { free = true; return; }', 'if (e.key === "Escape") return;']] }],
  ["a handler rides in on a figure", "figures", { [CORE]: [["if (/^on/i.test(name)) node.removeAttribute(name);", "if (false) node.removeAttribute(name);"]] }],
  ["figures share their ids", "figures", { [CORE]: [['const mark = "f" + (++drawn) + "-"', 'const mark = "f-"']] }],
  ["evidence serves two roles", "wires", { [COURSE]: [["if (k !== index && rights.indexOf(select.value) === to)", "if (false)"]] }],
  ["lines end beside their points", "wires", { [COURSE]: [["a.left + a.width / 2 - o.left", "a.left - o.left - 9"]] }],
  ["a formula breaks its line", "long", { [CSS]: [[".mx { display: inline-block; white-space: nowrap; }", ".mx { display: block; white-space: nowrap; }"]] }],
  ["the shared outlines are never put on the page", "long", { [COURSE]: [["      ink(payload.module.glyphs);\n", ""]] }],
  ["a numbered formula cannot be called back", "long", { [COURSE]: [["else unfold(link, box.outerHTML);", "else return true;"]] }],
  ["a numbered list without its numbers", "long", { [CSS]: [[".stage__text ol > li::before { content: counter(item);", ".stage__text ol > li::before { content: \"\";"]] }],
  ["the explanation comes before the run", "long", { [COURSE]: [["words.hidden = !(doneSet().has(i) || looked.has(st.id));", "words.hidden = false;"]] }],
  ["a guess is lost", "long", { [COURSE]: [["if (words.told) words.told(); ", ""]] }],
  ["the reasons stay unsaid", "long", { [COURSE]: [["markCorrect(st, q, name); reasons(", "markCorrect(st, q, name); void ("]] }],
  ["every reading builds its figure anew", "figure", { [COURSE]: [["alive.film === film[0] && (alive.ids || [])", "false && (alive.ids || [])"]] }],
  ["a picture nobody drew is another one of its film", "figure", { [COURSE]: [["(alive.ids || []).includes(film[1]) && ", ""]] }],
  ["the film's own sheet lets the figure go", "figure", { [CSS]: [[".bench .stage__touch { position: sticky;", ".stage__touch { position: sticky;"]] }],
  ["a project's figure lies on its tasks", "phone", { [CSS]: [[".bench .desk__see { position: sticky;", ".desk__see { position: sticky;"]] }],
  ["a quick drag eats the next tap", "flick", { [COURSE]: [["    steady(handle, () => dragging);\n", ""]] }],
  ["a formula is scaled with its number", "long", { [COURSE]: [["Math.floor(10000 * (have - rest) / (need - rest)) / 10000", "have / need"]] }],
  ["a decision disappears once it is made", "decisions", { [COURSE]: [["past.append(typeset(", "void (typeset("]] }],
  ["a wide formula pushes the page", "long", { [COURSE]: [['if (have && need > have + 1) box.style.setProperty', 'if (false) box.style.setProperty']] }],
  ["a wide formula in a line pushes the page", "long", { [COURSE]: [["if (fits[i]) mx.style.fontSize", "if (false) mx.style.fontSize"]] }],
  ["a task leaves the figure alone", "project", { [DESK]: [["const picture = desk.shows[taskId];", "const picture = desk.shows[project.tasks[0].id];"]] }],
];
if (!only || only === "planted") for (const [name, part, edits] of PLANTED) {
  let failed = false;
  try { await PARTS[part](edits); } catch (error) { if (error.code !== "ERR_ASSERTION" && error.name !== "TimeoutError") throw error; if (/no longer applies/.test(error.message)) throw error; failed = true; }
  ok(failed, `the planted build "${name}" passes`);
}
await browser.close();
console.log(`lab-bench-render: ${checks} checks, ${PLANTED.length} planted builds failed as they must`);
