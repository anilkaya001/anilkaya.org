import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { launch } from "./lib/browser.mjs";
import { SKILL_BY_ID } from "../shared/skill-manifest.js";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

const ROOT = resolve(fileURLToPath(new URL("../", import.meta.url)));
const ORIGIN = "https://example.test";
const data = (name) => JSON.parse(readFileSync(resolve(ROOT, "assets/data/" + name + ".json"), "utf8"));
const bankOf = (name) => { const whole = data(name); return whole.courses ? whole.courses.flatMap((id) => data(name + "/" + id).items) : whole.items; };
const PLACEMENT = data("placement-bank").questions, CHALLENGE = bankOf("challenge-bank"), REVIEWS = bankOf("review-bank");
const PLAIN = Object.freeze({ "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " ", "&amp;": "&" }), wordsOf = (q) => (q.promptHtml ? q.promptHtml.replace(/<[^>]*>/g, "").replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, (sign) => PLAIN[sign]) : q.prompt).replace(/\s+/g, "");
const starsOf = (courseId) => Object.values(SKILL_BY_ID).filter((skill) => skill.courseId === courseId).length;
const split = (items, schemaVersion, name) => { const ids = [...new Set(items.map((i) => i.courseId))]; return { [name]: { schemaVersion, courses: ids }, ...Object.fromEntries(ids.map((id) => [name + "/" + id, { schemaVersion, items: items.filter((i) => i.courseId === id) }])) }; };
const TYPES = { ".css": "text/css", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".png": "image/png" };
const SIGNED_OUT = JSON.stringify({ user: null });
const PHONE = [390, 844], SIDE = [844, 390], SMALL = [320, 640], TABLET = [1024, 768], DESK = [1440, 900], LARGE = [2560, 1440];
const REVIEW = [
  { type: "quiz", title: "Coefficient interpretation", prompt: "Which answer is correct for y = 2 + 0.5x?", choices: ["The first answer", "The second answer", "The third answer"], answer: 1, hint: "Look at the second answer.", explain: "A coefficient holds the included regressors fixed. The rest follows.", skillIds: ["ols.least-squares-geometry"] },
  { type: "truefalse", title: "Exogeneity", prompt: "Zero conditional mean is an exogeneity condition.", answer: true, explain: "It restricts the conditional expectation of the disturbance.", skillIds: ["ols.least-squares-geometry"] },
  { type: "multi", title: "Select the assumptions", prompt: "Select both requested conditions.", choices: ["Linearity", "Perfect collinearity", "Finite variance"], answers: [0, 2], explain: "Linearity and finite variance go together.", skillIds: ["ols.gauss-markov-conditions"] },
  { type: "numeric", title: "Compute the estimate", prompt: "Enter the value.", answer: 2.5, tol: 0.01, explain: "The requested estimate is 2.5.", skillIds: ["ols.t-inference"] },
  { type: "fillblank", title: "Complete the statement", prompt: "A mean-reverting series is often called ___.", accept: ["stationary"], explain: "Stationarity describes stable behaviour over time.", skillIds: ["ols.robust-standard-errors"] },
].map((q, i) => ({ id: `ols:quiz-render-${i}`, courseId: "ols", courseTitle: "Ordinary Least Squares", courseSlug: "ordinary-least-squares", stageIndex: i, ...q }));

const OUTLINES = { "mI-beta": "M0 0H500V700H0Z" }, BETA = '<span class="mx" role="img" aria-label="beta hat" style="width:1.5em;vertical-align:-0.2em;position:fixed;inset:0;background:url(https://elsewhere.test/x)"><svg viewBox="0 -700 1500 900" aria-hidden="true" onload="window.__bad=1"><g transform="scale(1 -1)"><use href="#mI-beta" x="100"/></g></svg></span>';
const RICH = ["endogeneity", "instrument-relevance", "exclusion-restriction", "first-stage", "two-stage-least-squares", "weak-instrument-diagnostics", "overidentification"].map((name, i) => {
  const skillId = "iv2sls." + name, choices = [0, 1, 2, 3].map((k) => `Choice ${k + 1} of ${name}`), why = [0, 1, 2, 3].map((k) => `Because of ${k + 1} in ${name}.`);
  return { id: skillId + ":v1", variantId: "v1", skillId, courseId: "iv2sls", type: "quiz", title: name, prompt: `Case ${i + 1}: what is β̂ here?`, promptHtml: `Case ${i + 1}: <em>what</em> is ${i === 4 ? "(" : ""}${BETA}${i === 3 ? ", then," : i === 4 ? ")" : ""} here<img src="https://elsewhere.test/i.png" onerror="window.__bad=1"><script>window.__bad=1</script><a href="javascript:window.__bad=1" onclick="window.__bad=1">?</a>${i === 2 ? '</p><div class="tablewrap" style="position:fixed"><table><thead><tr><th scope="col">z</th><th scope="col">b</th><th scope="col">F</th></tr></thead><tbody><tr><th scope="row">rain</th><td>1</td><td class="is-right q-you">9</td></tr></tbody></table></div><pre><code>coef 1\nse 2</code></pre><p>' : ""}`, choices, choicesHtml: choices.map((c, k) => (k === 1 ? c.replace("Choice", BETA + "Choice") : c)), ...(i === 4 ? {} : { why, whyHtml: why.map((w) => w.replace("Because", "<strong>Because</strong>")) }), answer: (i + 1) % 4, hint: "Look again.", explain: `The first sentence of ${name}. The second one follows.`, explainHtml: `The <em>first</em> sentence of ${name}. The second one follows.` };
});

let browser;
async function open(path, { size = DESK, touch = false, motion = false, edits = {}, missing = [], seed, banks = {}, api = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch, reducedMotion: motion ? "no-preference" : "reduce" });
  if (seed) await context.addInitScript(seed);
  const page = await context.newPage(), asked = [], errors = [];
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => asked.push({ url: request.url(), method: request.method(), body: request.postData() || "", path: new URL(request.url()).pathname }));
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    if (api[url.pathname]) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(api[url.pathname](route.request())) });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: SIGNED_OUT });
    const bank = banks[(/^\/assets\/data\/(.+)\.json$/.exec(url.pathname) || [])[1]];
    if (bank) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(bank) });
    if (missing.some((name) => url.pathname.endsWith(name))) return route.fulfill({ status: 404, body: "" });
    const file = resolve(ROOT, "." + (url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) return route.fulfill({ status: 404, body: "" });
    const changes = Object.entries(edits).find(([name]) => url.pathname.endsWith(name));
    let body = readFileSync(file);
    if (changes) body = changes[1].reduce((text, [from, to]) => { assert.equal(text.split(from).length, 2, "a planted build no longer applies: " + from.slice(0, 70)); return text.replace(from, () => to); }, body.toString("utf8"));
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] || "application/octet-stream", body });
  });
  await page.goto(ORIGIN + path, { waitUntil: "load" });
  return { page, asked, errors, close: () => context.close() };
}

const film = (page) => page.evaluate(() => {
  const app = document.querySelector(".q-film"), you = app.querySelector(".q-you"), box = app.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(you).transform);
  const at = (n) => { if (!n) return null; const r = n.getBoundingClientRect(); return [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2]; };
  return { light: you.dataset.on ? [m.e, m.f] : null, on: at(app.querySelector(".q-row.is-on .q-at")), bars: [...app.querySelectorAll(".q-bar")].map((n) => n.dataset.on || ""), wide: document.documentElement.scrollWidth - innerWidth, checked: [...app.querySelectorAll(".q-row input:checked")].map((n) => n.value) };
});
const beside = (a, b, what, reach = 2) => assert(a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) <= reach, `${what}: ${JSON.stringify(a)} against ${JSON.stringify(b)}`);
const question = (page, n) => page.getByRole("heading", { name: `Question ${n}`, exact: true }).waitFor();
const begin = async (page) => { await page.locator(".placement-intro__actions .placement-primary").click(); await question(page, 1); };
const rowsOf = (q, right) => { const n = q.type === "boolean" ? 2 : q.choices.length, truth = q.type === "multi" ? q.answers : [q.type === "boolean" ? (q.answer ? 0 : 1) : q.answer]; if (right) return truth; return [[...Array(n).keys()].find((i) => !truth.includes(i))]; };
async function answer(page, q, right) {
  if (q.type === "numeric" || q.type === "fill") await page.locator("input[name='placement-answer']").fill(right ? String(q.type === "fill" ? q.accept[0] : q.answer) : "41");
  else for (const i of rowsOf(q, right)) await page.keyboard.press(String(i + 1));
  await page.keyboard.press("Enter");
}
const swipe = (page, from, to) => page.evaluate(([a, b]) => { const host = document.querySelector(".q-film"), send = (type, x) => host.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "touch", isPrimary: true, clientX: x, clientY: 300 })); send("pointerdown", a); send("pointerup", b); }, [from, to]);
const plate = (page) => page.evaluate(() => { const s = window.__film.state(); return { spot: s.spot, on: s.plate && s.plate.on, off: s.plate && s.plate.off, rest: s.plate && s.plate.rest, slip: s.plate && s.plate.slip && s.plate.slip.off, box: s.box }; });
const SHOWN = ["return api;\n  }", "window.__film = api; return api;\n  }"];

const ASK = {
  "/lab/challenge/": [CHALLENGE, "challenge.js", ["  void init();\n})();", "  window.__ask = (item) => { state = { items: [item], index: 0, correct: 0, marks: [\"\"], before: {} }; bars = quiz.bars(6); film = null; render(); };\n  void init();\n})();"]],
  "/lab/review/": [REVIEWS, "lab-review.js", ["  init();\n})();", "  window.__ask = (item) => { state = { bank: [item], mastery: {}, progress: {}, today: localDay(), items: [item], index: 0, solved: 0, firstTry: 0, totalAttempts: 0, attemptsByItem: new Map(), hintedItems: new Set(), missed: new Set(), before: {}, sessionKey: \"k\" }; film = null; renderSession(); };\n  init();\n})();"]],
  "/lab/placement/": [PLACEMENT, "placement.js", ["document.addEventListener(\"DOMContentLoaded\", init, { once: true });\n  else init();\n})();", "document.addEventListener(\"DOMContentLoaded\", init, { once: true });\n  else init();\n  window.__ask = (item) => { session = { questions: [item, item], responses: [], index: 1, completed: false }; replay = null; bars = quiz.bars(15); film = null; renderQuestion(); };\n})();"]],
};
const LOW = [390, 664], FLAT = [844, 390], TIGHT = [[375, 553], [320, 568]];
async function rooms(path, size, edits) {
  const [items, file, hook] = ASK[path], { page, errors, close } = await open(path, { size, touch: true, motion: true, edits: { ...edits, [file]: [...(edits[file] || []), hook] } });
  await page.waitForFunction(() => window.__ask); await page.evaluate(() => document.fonts.ready);
  const seen = await page.evaluate((list) => list.map((item) => {
    window.__ask(item); document.querySelector(".q-ghost")?.remove(); for (const a of document.getAnimations()) if (a.effect.getComputedTiming().endTime < Infinity) a.finish();
    const form = document.querySelector(".q-live form.q-ask"), rows = [...form.querySelectorAll(".q-row")].map((n) => n.getBoundingClientRect()), last = rows[rows.length - 1] || form.querySelector(".q-write")?.getBoundingClientRect(), bar = form.querySelector(".q-acts").getBoundingClientRect(), pic = form.querySelector(".q-pic").getBoundingClientRect(), line = form.querySelector(".q-line").getBoundingClientRect();
    const beside = last && bar.right <= last.left, edge = beside ? innerHeight : bar.top, cut = rows.find((r) => r.top < edge && r.bottom > edge + 0.5);
    return { id: item.id, step: form.dataset.room || "", over: last ? Math.round(last.bottom - edge) : 0, cut: cut ? (edge - cut.top) / cut.height : null, least: rows.length ? Math.min(...rows.map((r) => r.height)) : 48, pic: Math.round(pic.height), type: parseFloat(getComputedStyle(form.querySelector(".q-line")).fontSize), wide: document.documentElement.scrollWidth - innerWidth, meets: Math.round(line.bottom - (pic.height ? pic.top : rows.length ? rows[0].top : line.bottom)), bar: Math.round(innerHeight - bar.bottom), told: form.querySelector("button[type='submit']").textContent };
  }), items);
  assert.deepEqual(errors, []); await close();
  return seen;
}

const STEPS = {
  async room(edits) {
    const told = [];
    for (const path of Object.keys(ASK).sort((a, b) => (edits[ASK[b][1]] ? 1 : 0) - (edits[ASK[a][1]] ? 1 : 0))) for (const size of [LOW, FLAT, PHONE, ...TIGHT]) {
      const seen = await rooms(path, size, edits), at = `${path} at ${size.join("x")}`, list = (q) => seen.filter(q).map((r) => `${r.id} ${r.over} ${r.step}`).slice(0, 6).join(", "), few = TIGHT.includes(size);
      if (process.env.QUIZ_SAY) told.push(`${at}: ${seen.length} questions, ${["", "tight", "bare", "bare tight"].map((step) => `${seen.filter((r) => r.step === step && r.over <= 0).length} ${step || "whole"}`).join(", ")}, ${seen.filter((r) => r.over > 0).length} over, least picture ${Math.min(...seen.filter((r) => r.pic).map((r) => r.pic))}, worst ${seen.map((r) => [r.over, r.id]).sort((a, b) => b[0] - a[0])[0].join(" ")}`);
      if (!few) assert.equal(list((r) => r.over > 0), "", `${at}: an answer lies under the bar`);
      assert.equal(list((r) => r.over > 0 && !(r.cut > 0.34 && r.cut < 0.66)), "", `${at}: a list goes on and no row is cut to say so`);
      assert.equal(list((r) => r.wide > 0 || r.least < 44 || r.meets > 1 || r.type < 17 || (r.pic && r.pic < 60) || Math.abs(r.bar) > 1), "", `${at}: a question lost its shape`);
      if (!few) assert(seen.filter((r) => size === PHONE ? r.pic < 120 : !r.pic).length <= (size === PHONE ? 0 : Math.ceil(seen.length / 50)), `${at}: ${seen.filter((r) => !r.pic).length} questions of ${seen.length} have lost their picture, ${seen.filter((r) => size === PHONE ? r.pic < 120 : !r.pic).map((r) => `${r.id} ${r.pic}`).join(", ")}`);
      assert.equal(list((r) => !/^(Choose|Enter) an answer$/.test(r.told)), "", `${at}: the button does not say what is missing`);
    }
    if (told.length) console.log(told.join("\n"));
  },
  async keys(edits) {
    const { page, errors, close } = await open("/lab/placement/", { edits });
    await begin(page);
    let s = await film(page); assert.equal(s.light !== null, true, "the reader's light is not in the picture"); assert.equal(s.bars.length, 15); assert.equal(s.bars[0], "now");
    await page.keyboard.press("3"); s = await film(page); assert.deepEqual(s.checked, ["2"], "3 does not choose the third row"); beside(s.light, s.on, "the light sits on the chosen row");
    await page.keyboard.press("ArrowUp"); s = await film(page); assert.deepEqual(s.checked, ["1"], "the arrow does not walk the rows"); beside(s.light, s.on, "the light walks along");
    await page.keyboard.press("Enter"); await question(page, 2); s = await film(page); assert.deepEqual(s.bars.slice(0, 3), ["done", "now", ""]); assert.deepEqual(s.checked, []);
    await page.keyboard.press("Enter"); await page.locator(".placement-question__error:not([hidden])").waitFor(); await page.keyboard.press("2"); assert.equal(await page.locator(".placement-question__error").isHidden(), true, "the reminder stays after an answer");
    await page.keyboard.press("Enter"); await question(page, 3); await page.keyboard.press("Tab"); await page.locator("#placementQuestionTitle").focus(); await page.keyboard.type("6"); assert.equal(await page.locator("input[name='placement-answer']").inputValue(), "6", "a number typed on the page does not reach the answer");
    await page.keyboard.press("Enter"); await question(page, 4); await page.keyboard.press("ArrowLeft"); await question(page, 3); assert.equal(await page.locator("input[name='placement-answer']").inputValue(), "6", "going back forgets the answer");
    assert.deepEqual(errors, []); await close();
  },
  async hands(edits) {
    const { page, errors, close } = await open("/lab/placement/", { size: PHONE, touch: true, edits });
    await begin(page); await swipe(page, 300, 180); await page.locator(".placement-question__error:not([hidden])").waitFor(); await question(page, 1);
    await page.locator(".q-row").nth(1).tap(); beside((await film(page)).light, (await film(page)).on, "a tap brings the light");
    await swipe(page, 200, 160); await question(page, 1); assert.equal(await page.locator("#placementQuestionTitle").textContent(), "Question 1", "a short move turned the page");
    await swipe(page, 300, 180); await question(page, 2); await swipe(page, 100, 230); await question(page, 1); assert.deepEqual((await film(page)).checked, ["1"]);
    assert.deepEqual(errors, []); await close();
  },
  async marks(edits) {
    const { page, asked, errors, close } = await open("/lab/placement/", { edits: { ...edits, "quiz.js": [...(edits["quiz.js"] || []), SHOWN] } }), right = PLACEMENT.map((_, i) => i % 3 !== 1);
    await begin(page); const from = asked.length;
    for (const [i, q] of PLACEMENT.entries()) { assert.equal((await page.locator("#placementQuestionPrompt").textContent()).trim(), q.prompt.replace("___", "").trim(), "typesetting changed a question"); await answer(page, q, right[i]); if (i < 14) await question(page, i + 2); }
    await page.getByRole("heading", { name: "Applied practitioner", exact: true }).waitFor();
    assert.equal(await page.locator(".placement-score").getAttribute("aria-label"), "10 correct out of 15"); assert.equal(await page.locator(".q-shot.is-on").count(), 10); assert.equal(await page.locator(".q-shot.is-off").count(), 5);
    await page.locator(".q-pic--sky[data-lit]").waitFor(); const share = {}; PLACEMENT.forEach((q, i) => { const s = share[q.topic] = share[q.topic] || [0, 0]; s[1]++; if (right[i]) s[0]++; });
    assert.equal(Number(await page.locator(".q-pic--sky").getAttribute("data-lit")), Object.entries(share).reduce((n, [id, [a, b]]) => n + Math.round(starsOf(id) * a / b), 0), "the sky does not light to the level that was found"); await page.waitForFunction(() => window.__film.state().lit === Number(document.querySelector(".q-pic--sky").dataset.lit));
    assert.equal(asked.filter((r) => r.path.endsWith("/lab-sky.js")).length, 1); assert(asked.findIndex((r) => r.path.endsWith("/lab-sky.js")) >= from, "the sky was loaded before it was needed");
    await page.waitForFunction(() => { const c = document.querySelector(".q-pic--sky canvas"); if (!c) return false; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 60) n++; return n > 200; });
    const sent = asked.slice(from); assert(sent.every((r) => r.method === "GET" && !r.body && !/answer|response/i.test(r.url)), "an answer left the page"); const kept = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
    assert(!kept.includes("41") || !/"41"/.test(kept)); assert.deepEqual(await page.evaluate(() => Object.keys(window.IEWTStorage.placement()).sort()), ["band", "completedDay", "recommendedTopic", "score", "total"]); assert(!PLACEMENT.some((q) => kept.includes(q.id)), "an answer was kept");
    await page.getByRole("button", { name: "See the 5 missed" }).click(); await page.getByRole("heading", { name: "Answer 2", exact: true }).waitFor(); await page.waitForTimeout(250);
    let p = await plate(page); beside(p.spot, p.off, "a wrong answer lies off the line"); assert(Math.hypot(p.off[0] - p.on[0], p.off[1] - p.on[1]) > 8); assert.equal(await page.locator(".q-row.is-right").count(), 1); assert.equal(await page.locator(".q-row.is-miss").count(), 1); assert.match(await page.locator(".q-why").textContent(), /^Not quite\./);
    for (let i = 0; i < 4; i++) await page.keyboard.press("Enter"); assert.equal((await film(page)).bars.filter((b) => b === "off").length, 4); await page.keyboard.press("Enter"); await page.getByRole("heading", { name: "Applied practitioner", exact: true }).waitFor();
    await page.locator(".q-shot.is-on").first().click(); await page.getByRole("heading", { name: "Answer 1", exact: true }).waitFor(); await page.waitForTimeout(250); p = await plate(page); beside(p.spot, p.on, "a right answer lies on the line"); assert.match(await page.locator(".q-why").textContent(), /^Correct\./);
    assert.deepEqual(errors, []); await close();
  },
  async review(edits) {
    const seed = () => { localStorage.setItem("iewt:progress", JSON.stringify({ ols: { done: [0, 1, 2, 3, 4] } })); };
    const { page, errors, close } = await open("/lab/review/", { size: PHONE, touch: true, seed, banks: { "review-bank": { schemaVersion: 2, items: REVIEW } }, edits: { ...edits, "quiz.js": [...(edits["quiz.js"] || []), SHOWN] } }), title = (t) => page.waitForFunction((want) => document.querySelector("#reviewQuestionTitle")?.textContent === want, t);
    await title(REVIEW[0].title); const go = page.locator(".q-acts .btn").first(), seen = () => page.evaluate(() => { const f = document.querySelector(".review-feedback").getBoundingClientRect(), a = document.querySelector(".q-acts").getBoundingClientRect(); return f.top >= 0 && f.bottom <= a.top + 26; });
    await page.locator(".q-row").first().tap(); await go.click(); await page.locator(".review-feedback.is-wrong").waitFor(); assert.equal(await page.locator(".q-row.is-right").count(), 0, "a wrong try shows the answer"); assert.equal(await page.locator(".q-row.is-tried").count(), 1); assert.equal(await page.locator(".q-row:visible").count(), 3); assert.equal((await film(page)).bars[0], "miss"); assert(await seen(), "the reason lies under the bar");
    let p = await plate(page); beside(p.spot, p.slip || p.off, "a wrong try lies off the line"); assert(p.box.h >= 60);
    await page.locator(".q-row").nth(1).tap(); await go.click(); await page.locator(".review-feedback.is-correct").waitFor(); assert.equal(await page.locator(".q-row.is-right").count(), 1); assert.equal(await page.locator(".q-row:visible").count(), 1, "the other rows stay on a phone"); p = await plate(page); beside(p.spot, p.on, "a right answer lies on the line"); assert.equal((await film(page)).bars[0], "off"); assert(await seen(), "the reason lies under the bar");
    const next = page.locator("[data-next]"); await next.click(); await title(REVIEW[1].title); await page.locator(".q-row").first().tap(); await go.click(); await next.click(); await title(REVIEW[2].title); await page.locator(".q-row").nth(0).tap(); await page.locator(".q-row").nth(2).tap(); await go.click(); await next.click(); await title(REVIEW[3].title); await page.locator("input[name='review-answer']").fill("2.5"); await go.click(); await next.click(); await title(REVIEW[4].title); await page.locator("input[name='review-answer']").fill("Stationary"); await go.click(); await next.click();
    await page.locator("#reviewSummaryTitle").waitFor(); assert.deepEqual(await page.locator(".q-back-on small").allTextContents(), Array(5).fill("returns tomorrow")); assert.equal(await page.locator(".q-end__line").textContent(), "All 5 return tomorrow.", "the end says what its own list denies"); assert.equal(await page.locator(".q-back-on li").count(), 5); assert.match(await page.locator(".q-back-on").textContent(), /returns/); await page.locator(".q-pic--sky[data-lit]").waitFor(); assert.equal((await film(page)).wide <= 0, true);
    const order = await page.evaluate(() => [".q-pic--sky", ".q-stats", ".btns", ".q-back-on"].map((q) => document.querySelector(".review-summary " + q).getBoundingClientRect().top)); assert.deepEqual([...order].sort((a, b) => a - b), order, "the sky does not come first on a phone");
    assert.deepEqual(errors, []); await close();
  },
  async returns(edits) {
    const seed = () => { localStorage.setItem("iewt:progress", JSON.stringify({ ols: { done: [0, 1, 2, 3, 4] } })); }, { page, errors, close } = await open("/lab/review/", { seed, banks: { "review-bank": { schemaVersion: 2, items: REVIEW } }, edits });
    await page.locator("#reviewQuestionTitle").waitFor(); await page.evaluate((ids) => { const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; window.IEWTStorage.setMastery(Object.fromEntries(ids.map((id, i) => [id, { level: 2, dueDay: today, attempts: 2, correct: 2, lastResult: true, lastAttemptId: "seed-" + i, updatedAt: 1 }]))); document.dispatchEvent(new Event("iewt:progress-reset")); }, REVIEW.map((q) => q.id));
    let retried = -1; for (let n = 1; n <= 5; n++) {
      await page.waitForFunction((want) => document.querySelector("#reviewPosition")?.textContent.startsWith("Question " + want) && !document.querySelector(".q-live [data-next]"), n); const name = await page.locator("#reviewQuestionTitle").textContent(), q = REVIEW.find((item) => item.title === name);
      const say = async (rows) => { if (q.type === "numeric" || q.type === "fillblank") await page.locator("input[name='review-answer']").fill(String(q.accept ? q.accept[0] : q.answer)); else for (const row of rows) await page.keyboard.press(String(row + 1)); await page.keyboard.press("Enter"); };
      if (q.type === "quiz") { retried = n - 1; await say([(q.answer + 1) % 3]); await page.locator(".review-feedback.is-wrong").waitFor(); }
      await say(q.type === "truefalse" ? [q.answer ? 0 : 1] : q.type === "multi" ? q.answers : [q.answer]); await page.locator(".review-feedback.is-correct").waitFor(); await page.locator("[data-next]").waitFor(); await page.keyboard.press("Enter");
    }
    await page.locator("#reviewSummaryTitle").waitFor(); const days = await page.locator(".q-back-on small").allTextContents(), own = days.splice(retried, 1)[0]; assert.equal(new Set(days).size, 1); assert.notEqual(own, days[0]); assert.equal(await page.locator(".q-end__line").textContent(), "What needed another try returns sooner. The rest rests longer.", "the end hides what its own list shows");
    assert.deepEqual(errors, []); await close();
  },
  async challenge(edits) {
    const { page, errors, close } = await open("/lab/challenge/", { edits }); let right = 0;
    for (let i = 0; i < 6; i++) {
      await page.waitForFunction((n) => document.querySelector("#challengePosition")?.textContent === `Question ${n} of 6`, i + 1); const prompt = await page.locator(".review-question__prompt").textContent(), item = CHALLENGE.find((q) => wordsOf(q) === prompt.replace(/\s+/g, "")); assert(item, "the challenge changed a question's text");
      const hit = i !== 2, row = hit ? item.answer : (item.answer + 1) % item.choices.length; right += hit ? 1 : 0; await page.keyboard.press(String(row + 1)); await page.keyboard.press("Enter"); await page.locator(`#challengeFeedback.${hit ? "is-correct" : "is-incorrect"}`).waitFor(); assert.equal(await page.locator(".q-row.is-right input").getAttribute("value"), String(item.answer)); assert.equal(await page.locator(".q-row.is-miss").count(), hit ? 0 : 1); assert.equal((await film(page)).bars[i], hit ? "on" : "off");
      await page.waitForFunction(() => !document.querySelector(".review-form button[type='submit']").disabled); await page.keyboard.press("Enter");
    }
    await page.getByRole("heading", { name: "5 of 6 correct", exact: true }).waitFor(); assert.equal(right, 5); assert.equal(await page.locator(".q-back-on li").count(), 3); assert.match(await page.locator(".q-back-on").textContent(), /level 0 to 2 of 5/); await page.locator(".q-pic--sky .sky-cv").waitFor(); assert.deepEqual(errors, []); await close();
  },
  async turn(edits) {
    const { page, errors, close } = await open("/lab/challenge/", { edits, motion: true }), press = "document.querySelector(\".review-form button[type='submit']\")"; await page.locator("#challengePosition").waitFor();
    await page.keyboard.press("1"); await page.keyboard.press("Enter"); await page.waitForFunction(`document.querySelector("#challengeFeedback:not([hidden])") && !${press}.disabled`);
    const saved = () => page.evaluate(() => { const note = document.querySelector("#challengeFeedback .q-note"), head = document.querySelector(".q-save"), stands = (n) => n.getBoundingClientRect().width > 2; return [note.textContent, stands(note), head.textContent, stands(head)]; });
    assert.deepEqual(await saved(), ["Saved on this device.", false, "Saved on this device", true], "a large screen says twice where an answer was saved"); await page.setViewportSize({ width: PHONE[0], height: PHONE[1] }); assert.deepEqual(await saved(), ["Saved on this device.", true, "Saved on this device", false], "a phone does not say where an answer was saved");
    const now = await page.evaluate(`(() => { ${press}.click(); const old = document.querySelector(".q-ghost"); return { stands: document.querySelector("#challengePosition").textContent, forms: document.querySelectorAll(".review-form").length, taken: document.querySelectorAll(".review-form input:checked").length, clear: Number(getComputedStyle(document.querySelector(".review-form .q-line")).opacity) < 0.1, old: old && [old.inert, old.getAttribute("aria-hidden"), old.querySelectorAll("[id], [name]").length, old.textContent.length > 20] }; })()`);
    assert.deepEqual(now, { stands: "Question 2 of 6", forms: 1, taken: 0, clear: true, old: [true, "true", 0, true] }, "the next question does not stand at once"); await page.waitForFunction(() => !document.querySelector(".q-ghost")); await page.keyboard.press("2"); assert.deepEqual((await film(page)).checked, ["1"]);
    assert.deepEqual(errors, []); await close();
    const account = { user: { id: "g_quiz", name: "Quiz Reader", email: "" }, progress: {}, stats: { points: 0, streak: 0, last: null }, mastery: {}, placement: null, generation: 0, stableProgress: {}, skillMastery: {}, preferences: { activePathId: "balanced", sessionMinutes: 20, weeklyGoalMinutes: 100 }, projects: {} };
    const own = await open("/lab/challenge/", { edits, api: { "/api/v2/bootstrap": () => account, "/api/v2/attempt": (request) => { const sent = JSON.parse(request.postData()); return { ok: true, duplicate: false, generation: 0, record: { level: sent.correct ? 1 : 0, dueDay: sent.day, attempts: 1, correct: sent.correct ? 1 : 0, lastResult: sent.correct, lastAttemptId: sent.attemptId, updatedAt: 1 } }; } } }), head = (want) => own.page.waitForFunction((text) => document.querySelector(".q-live .q-save")?.textContent === text, want);
    await head("Account sync on"); await own.page.keyboard.press("1"); await own.page.keyboard.press("Enter"); await head("Saved to your account"); await own.page.waitForFunction(`!${press}.disabled`); await own.page.keyboard.press("Enter"); await own.page.waitForFunction(() => document.querySelector("#challengePosition").textContent === "Question 2 of 6"); assert.equal(await own.page.locator(".q-live .q-save").textContent(), "Account sync on", "a signed-in reader is told that nothing leaves the device"); assert.deepEqual(own.errors, []); await own.close();
  },
  async reasons(edits) {
    const { page, asked, errors, close } = await open("/lab/challenge/?course=iv2sls", { edits, banks: { "challenge-bank": { schemaVersion: 1, items: RICH, glyphs: OUTLINES } } }), text = (q) => page.locator(q).evaluateAll((all) => all.map((n) => n.textContent)); let held = null;
    for (const [i, item] of RICH.entries()) {
      await page.waitForFunction((want) => document.querySelector("#challengePosition")?.textContent === want, `Question ${i + 1} of ${RICH.length}`);
      const set = await page.evaluate(() => { const own = document.querySelector(".q-line .mx"), use = own.querySelector("use"), r = own.getBoundingClientRect(), line = document.querySelector(".q-line"); return { said: own.getAttribute("aria-label"), role: own.getAttribute("role"), outline: document.querySelector(use.getAttribute("href"))?.getAttribute("d"), em: r.width / parseFloat(getComputedStyle(line).fontSize), place: getComputedStyle(own).position, words: line.textContent, tags: [...document.querySelectorAll(".q-film :is(img, a[href^='javascript'], script, iframe, style)")].length, on: [...document.querySelectorAll(".q-line *")].some((n) => [...n.attributes].some((a) => /^on|^srcset$/.test(a.name))), row: document.querySelectorAll(".q-row .mx").length, end: [...document.querySelectorAll(".q-line .mx-end")].map((n) => n.textContent + getComputedStyle(n).whiteSpace) }; });
      assert.equal(set.said, "beta hat"); assert.equal(set.role, "img"); assert.equal(set.outline, OUTLINES["mI-beta"], "a formula has no outline"); assert(Math.abs(set.em - 1.5) < 0.06, "a formula of another size: " + set.em); assert.equal(set.place, "static", "a question can lay itself over the page"); assert.equal(set.words, item.promptHtml.replace(/<script.*?<\/script>/g, "").replace(/<[^>]*>/g, ""), "the words of a question changed"); assert.equal(set.tags, 0); assert.equal(set.on, false); assert.equal(set.row, 1); assert.deepEqual(set.end, i === 3 ? [",nowrap"] : i === 4 ? ["()nowrap"] : [], "a formula lets go of the comma or the brackets around it");
      if (i === 2) held = await page.evaluate(() => { const t = document.querySelector(".q-line .q-table table"), p = document.querySelector(".q-line pre code"); return [t.rows.length, t.rows[0].cells.length, p.textContent.split("\n").length - 1, t.rows[0].cells[0].scope, t.rows[1].cells[0].scope, t.rows[1].cells[2].className]; });
      const taken = i % 2 ? item.answer : (item.answer + 1) % 4; await page.keyboard.press(String(taken + 1)); await page.keyboard.press("Enter"); await page.locator(`#challengeFeedback.${i % 2 ? "is-correct" : "is-incorrect"}`).waitFor();
      assert.deepEqual(await text(".q-because"), !item.why ? [] : [...(i % 2 ? [] : ["Your answer: " + item.why[taken]]), "The right answer: " + item.why[item.answer]], "the reason of the choice taken comes first, then the right one's"); assert.equal(await page.locator(".q-row:visible").count(), !item.why ? 4 : i % 2 ? 1 : 2);
      const after = await text("#challengeFeedback > p:not(.q-because, .q-note)"); assert.equal(after.join(" "), item.explain, "the explanation lost a word"); assert.equal(after.length, item.why ? 1 : 2, "without reasons its first sentence stands apart");
      await page.waitForFunction(() => !document.querySelector(".review-form button[type='submit']").disabled); await page.keyboard.press("Enter");
    }
    assert.deepEqual(held, [2, 3, 1, "col", "row", "is-right"], "a table or an output lost its shape"); await page.getByRole("heading", { name: "3 of 7 correct", exact: true }).waitFor(); assert.equal(await page.evaluate(() => window.__bad), undefined, "a question ran a script"); assert(asked.every((r) => r.url.startsWith(ORIGIN)), "a question asked another site"); assert.deepEqual(errors, []); await close();
  },
  async nudge(edits) {
    const seed = () => { localStorage.setItem("iewt:progress", JSON.stringify({ iv2sls: { done: [0] } })); }, item = { ...RICH[0], id: "iv2sls:quiz-render-why", stageIndex: 0, skillIds: [RICH[0].skillId] };
    const { page, errors, close } = await open("/lab/review/", { edits, seed, banks: { "review-bank": { schemaVersion: 2, items: [item], glyphs: OUTLINES } } }), text = (q) => page.locator(q).evaluateAll((all) => all.map((n) => n.textContent));
    await page.locator(".q-fig .mx").count().then((n) => assert.equal(n, 0, "a letter is set as the picture of the question")); await page.locator("#reviewQuestionTitle").waitFor(); const wrong = (item.answer + 2) % 4;
    await page.keyboard.press(String(wrong + 1)); await page.keyboard.press("Enter"); await page.locator(".review-feedback.is-wrong").waitFor(); assert.deepEqual(await text(".q-because"), ["Your answer: " + item.why[wrong]], "a wrong try hears the reason of its own choice and no other"); assert(!(await text(".review-feedback")).join(" ").includes(item.why[item.answer])); assert.equal(await page.locator(".q-row:visible").count(), 4);
    await page.keyboard.press(String(item.answer + 1)); await page.keyboard.press("Enter"); await page.locator(".review-feedback.is-correct").waitFor(); assert.deepEqual(await text(".q-because"), ["The right answer: " + item.why[item.answer]]); assert.equal(await page.locator(".q-row:visible").count(), 1);
    assert.deepEqual(errors, []); await close();
  },
  async courses(edits) {
    const parts = (asked, name) => asked.filter((r) => r.path.startsWith("/assets/data/" + name)).map((r) => r.path.slice(("/assets/data/" + name).length).replace(/\.json$/, "")).sort();
    const few = await open("/lab/challenge/?course=did", { edits, banks: split(CHALLENGE, 1, "challenge-bank") }); await few.page.locator("#challengePosition").waitFor(); assert.deepEqual(parts(few.asked, "challenge-bank"), ["", "/did"], "one course asks for one course's questions"); assert.match(await few.page.locator("#challengePosition").textContent(), new RegExp(`of ${Math.min(12, new Set(CHALLENGE.filter((q) => q.courseId === "did").map((q) => q.skillId)).size)}$`)); assert.deepEqual(few.errors, []); await few.close();
    const three = await open("/lab/challenge/", { edits, banks: split(CHALLENGE, 1, "challenge-bank") }); await three.page.locator("#challengePosition").waitFor(); const got = parts(three.asked, "challenge-bank"); assert(got.length >= 2 && got.length <= 4, "three skills ask for at most three courses: " + got); await three.close();
    const seed = () => { localStorage.setItem("iewt:progress", JSON.stringify({ ols: { done: Array.from({ length: 20 }, (_, i) => i) }, gmm: { done: Array.from({ length: 20 }, (_, i) => i) } })); };
    const held = await open("/lab/review/", { edits, seed, banks: split(REVIEWS, 2, "review-bank") }); await held.page.locator("#reviewQuestionTitle").waitFor(); assert.deepEqual(parts(held.asked, "review-bank"), ["", "/gmm", "/ols"], "the review asks for the courses that were begun"); assert.deepEqual(held.errors, []); await held.close();
    const wide = await open("/lab/review/", { edits, seed: new Function(`localStorage.setItem("iewt:progress", ${JSON.stringify(JSON.stringify(Object.fromEntries([...new Set(REVIEWS.map((q) => q.courseId))].map((id) => [id, { done: Array.from({ length: 12 }, (_, i) => i) }]))))});`), banks: split(REVIEWS, 2, "review-bank") }); await wide.page.locator("#reviewQuestionTitle").waitFor();
    const due = await wide.page.evaluate(() => { const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; return window.MasteryScheduler.selectSession(window.REVIEW_ITEMS, {}, window.IEWTStorage.progress(), day, 5).map((item) => ({ id: item.courseId, title: item.title })); });
    assert.deepEqual(parts(wide.asked, "review-bank"), ["", ...new Set(due.map((q) => "/" + q.id))].sort(), "the review asks for the courses of its five questions and no other"); assert.equal(await wide.page.locator("#reviewQuestionTitle").textContent(), due[0].title); assert.equal((await film(wide.page)).bars.length, due.length); assert.deepEqual(wide.errors, []); await wide.close();
    const none = await open("/lab/review/", { edits, banks: split(REVIEWS, 2, "review-bank") }); await none.page.locator("#reviewEmptyTitle").waitFor(); assert.equal(await none.page.locator("#reviewEmptyTitle").textContent(), "Complete an assessment to unlock review."); assert.deepEqual(parts(none.asked, "review-bank"), [""]); assert.deepEqual(none.errors, []); await none.close();
  },
  async layout(edits) {
    for (const size of [SMALL, PHONE, SIDE, TABLET, DESK, LARGE]) {
      const { page, errors, close } = await open("/lab/placement/", { size, edits }), at = size.join("x"), fits = async (what) => { assert((await film(page)).wide <= 0, `${what} is wider than the page at ${at}`); const cut = await page.evaluate(() => [...document.querySelectorAll(".q-film :is(h1, h2, p, a, button, .q-row, .q-txt, .q-write, .q-pic, .q-bars)")].filter((n) => { const r = n.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (r.right > innerWidth + 1 || r.left < -1) && getComputedStyle(n).clipPath === "none"; }).map((n) => n.className || n.tagName)); assert.deepEqual(cut, [], `${what} runs over the edge at ${at}`); };
      assert.equal(await page.locator("h1").count(), 1); await fits("the cover"); await begin(page);
      for (const i of [0, 2, 3, 4]) {
        while (Number((await page.locator("#placementQuestionTitle").textContent()).replace(/\D/g, "")) - 1 < i) { const n = Number((await page.locator("#placementQuestionTitle").textContent()).replace(/\D/g, "")); await answer(page, PLACEMENT[n - 1], true); await question(page, n + 1); }
        await fits("question " + (i + 1)); const b = await page.evaluate(() => { const r = (q) => { const n = document.querySelector(q); return n && n.getBoundingClientRect(); }, rows = [...document.querySelectorAll(".q-row")].map((n) => n.getBoundingClientRect().height), acts = r(".q-acts .btn:not(.btn--quiet)"); return { gone: /bare/.test(document.querySelector(".q-ask").dataset.room || ""), pic: r(".q-pic").height, rows, bottom: acts.bottom, tall: acts.height, bar: getComputedStyle(document.querySelector(".topbar")).display, high: innerHeight, cv: r(".q-cv").width }; });
        assert(size === SMALL || size === SIDE ? b.gone || b.pic >= 60 : b.pic >= 120, `the picture has ${Math.round(b.pic)} px at ${at}`); assert(b.rows.every((h) => h >= 44)); assert(b.tall >= 44); assert.equal(b.bar, "none", "the site's bar stays over the story"); assert(b.cv <= size[0] + 1);
        if (size !== LARGE) assert(b.bottom <= b.high + 1, `Continue is ${Math.round(b.bottom - b.high)} px below the screen at ${at}`);
      }
      assert.deepEqual(errors, []); await close();
    }
  },
  async still(edits) {
    const { page, close } = await open("/lab/placement/", { edits }); await begin(page); await page.keyboard.press("1"); await page.waitForTimeout(120);
    assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length), 0, "something moves for a reader who asked for stillness"); assert.equal(await page.evaluate(() => document.querySelector("#quizFrame").frame.reduced()), true); await close();
  },
  async light(edits) {
    const own = { ...edits, "quiz.js": [...(edits["quiz.js"] || []), SHOWN] }, lit = (page) => page.evaluate(() => { const c = document.querySelector(".q-cv"), g = document.createElement("canvas"); g.width = c.width; g.height = c.height; const k = g.getContext("2d"); k.drawImage(c, 0, 0); const d = k.getImageData(0, 0, g.width, g.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150) n++; return n; });
    const flat = await open("/lab/placement/", { edits: { ...own, "flows-light.js": [["canvas.getContext(\"webgl2\"", "canvas.getContext(\"no-such-context\""]] } }); await begin(flat.page); assert.equal(await flat.page.evaluate(() => window.__film.state().live), false); assert(await lit(flat.page) > 600, "a reader without WebGL2 has no picture"); assert.deepEqual(flat.errors, []); await flat.close();
    const { page, errors, close } = await open("/lab/placement/", { edits: own }); await begin(page); if (await page.evaluate(() => { document.getElementById("quizFrame").frame.accept(true); return window.__film.state().live; })) {
      assert(await lit(page) > 600, "the light draws nothing"); const lost = await page.evaluate(async () => { const c = document.querySelector(".q-cv"), gl = c.getContext("webgl2"); gl.getExtension("WEBGL_lose_context").loseContext(); await new Promise((r) => setTimeout(r, 600)); return { same: c === document.querySelector(".q-cv"), live: window.__film.state().live, marks: window.__film.state().marks }; });
      assert.deepEqual(lost, { same: false, live: true, marks: lost.marks }, "a lost context stays lost"); assert(lost.marks > 50); assert(await lit(page) > 600, "the picture does not come back"); await page.keyboard.press("2"); await page.keyboard.press("Enter"); await question(page, 2);
    }
    assert.deepEqual(errors, []); await close();
  },
  async clean(edits) {
    const audit = async (page, what) => { if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(AXE); const found = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)); assert.deepEqual(found, [], what + " fails the audit"); };
    for (const size of [DESK, PHONE]) {
      const a = await open("/lab/placement/", { size, edits }), at = " at " + size[0]; await audit(a.page, "the cover" + at); await begin(a.page); await audit(a.page, "a question" + at);
      for (const [i, q] of PLACEMENT.entries()) { if (i === 2 || i === 4) await audit(a.page, "question " + (i + 1) + at); await answer(a.page, q, i % 3 !== 1); if (i < 14) await question(a.page, i + 2); } await a.page.getByRole("heading", { name: "Applied practitioner", exact: true }).waitFor(); await a.page.locator(".q-pic--sky[data-lit]").waitFor(); await audit(a.page, "the result" + at); await a.close();
      const b = await open("/lab/challenge/?course=iv2sls", { size, edits, banks: { "challenge-bank": { schemaVersion: 1, items: RICH, glyphs: OUTLINES } } }); await b.page.locator("#challengePosition").waitFor(); await b.page.keyboard.press("1"); await b.page.keyboard.press("Enter"); await b.page.locator("#challengeFeedback.is-incorrect, #challengeFeedback.is-correct").waitFor(); await audit(b.page, "a marked answer" + at); await b.close();
    }
  },
  async bare(edits) {
    for (const missing of [["/quiz-art.js"], ["/quiz.js"], ["/flows-light.js"], ["/lab-sky.js"]]) {
      const { page, close } = await open("/lab/placement/", { missing, edits, size: PHONE }); await begin(page);
      for (const [i, q] of PLACEMENT.entries()) { if (q.type === "numeric" || q.type === "fill") await page.locator("input[name='placement-answer']").fill(String(q.type === "fill" ? q.accept[0] : q.answer)); else for (const v of q.type === "multi" ? q.answers : [q.answer]) await page.locator(`input[name='placement-answer'][value='${v}']`).check(); await page.locator("form.placement-form button[type='submit']").click(); if (i < 14) await question(page, i + 2); }
      await page.getByRole("heading", { name: "Advanced econometrician", exact: true }).waitFor(); await close();
    }
  },
};

const PLANTED = [
  ["the keys count from nought", "keys", { "quiz.js": [["const inputs = [...form.querySelectorAll(\".q-row input:not(:disabled)\")], input = inputs[n];", "const inputs = [...form.querySelectorAll(\".q-row input:not(:disabled)\")], input = inputs[n + 1];"]] }],
  ["the light stays in the picture", "keys", { "quiz.js": [["if (node) { S.seat = node; const [x, y] = centre(node); fly(x, y, { bow: 0.1 }); }", "if (node) { S.seat = node; }"]] }],
  ["going back forgets", "keys", { "placement.js": [["if (draft.answered) session.responses[session.index] = draft.value;\n      session.index -= 1;", "session.responses[session.index - 1] = undefined;\n      session.index -= 1;"]] }],
  ["a swipe runs backwards", "hands", { "quiz.js": [["if (dx < 0) on.go(); else if (on.back) on.back();", "if (dx > 0) on.go(); else if (on.back) on.back();"]] }],
  ["any touch turns the page", "hands", { "quiz.js": [["const SWIPE = 64;", "const SWIPE = 20;"]] }],
  ["right and wrong change places", "marks", { "quiz.js": [["S.where = right ? (p) => p.on : (p) => slip(p).off;", "S.where = !right ? (p) => p.on : (p) => slip(p).off;"]] }],
  ["the answers are sent", "marks", { "placement.js": [["      if (!last) {\n        session.index += 1;", "      void fetch(\"/api/placement\", { method: \"POST\", body: JSON.stringify(session.responses) });\n      if (!last) {\n        session.index += 1;"]] }],
  ["the answers are kept", "marks", { "placement.js": [["      if (!last) {\n        session.index += 1;", "      localStorage.setItem(\"iewt:draft\", JSON.stringify(session.questions.map((q) => q.id)));\n      if (!last) {\n        session.index += 1;"]] }],
  ["a sky that is always full", "marks", { "placement.js": [["Math.round(own.length * stats.correct / stats.total)", "own.length"]] }],
  ["skills that go out again", "marks", { "quiz.js": [["level = held.mastery[id] ? held.mastery[id].level : 0,", "level = 0,"]] }],
  ["typesetting that loses a letter", "marks", { "quiz.js": [["? \"q-mean\" : \"q-hat\") : null, r.c);", "? \"q-mean\" : \"q-hat\") : null, r.c === \"x\" ? \"\" : r.c);"]] }],
  ["a wrong try shows the answer", "review", { "lab-review.js": [["state.missed.add(item.id);", "state.missed.add(item.id); rightRows(item).forEach((i) => chosen[i] && chosen[i].classList.add(\"is-right\"));"]] }],
  ["an end that its own list denies", "review", { "lab-review.js": [["if (again.length && rest.length && again[again.length - 1] < rest[0])", "if (again.length)"]] }],
  ["an end that hides what returns sooner", "returns", { "lab-review.js": [["again[again.length - 1] < rest[0]", "again[again.length - 1] > rest[0]"]] }],
  ["a head that forgets the account", "turn", { "challenge.js": [["window.Auth?.isSignedIn?.() ? \"Account sync on\" : \"Saved on this device\"", "\"Saved on this device\""]] }],
  ["a missed question looks like a clean one", "review", { "lab-review.js": [["(state.missed.has(item.id) ? \"off\" : \"on\")", "\"on\""]] }],
  ["a phone keeps every row", "review", { "site-quiz.css": [[".is-marked .q-row:not(.is-right, .is-miss) { display: none; }", ""]] }],
  ["a challenge that marks the chosen row right", "challenge", { "challenge.js": [["row.classList.toggle(\"is-right\", index === item.answer);", "row.classList.toggle(\"is-right\", index === Number(selected.value));"]] }],
  ["a question that waits for the old one to leave", "turn", { "challenge.js": [["{ state.index++; render(); }", "{ state.index++; setTimeout(render, 120); }"]] }],
  ["two questions on top of each other", "turn", { "site-quiz.css": [[".q-ask.is-new :is(.q-fig, .q-line, .q-lead,", ".q-ask.is-new :is(.q-fig, .q-lead,"]] }],
  ["a picture given away while the rows still rise", "room", { "quiz.js": [["y = new DOMMatrix(getComputedStyle(node).transform).m42;", "y = 0;"]] }],
  ["an answer that lies under the bar", "room", { "placement.js": [["    if (quiz) quiz.room(form);\n", ""]] }],
  ["a low screen that keeps its large picture", "room", { "quiz.js": [["const STEPS = [\"\", \"tight\", \"bare\", \"bare tight\"];", "const STEPS = [\"\"];"]] }],
  ["a list that goes on and does not show it", "room", { "quiz.js": [["    if (cut) form.style.setProperty(\"--peek\", cut.toFixed(1) + \"px\");\n", ""]] }],
  ["a bar that stands where the picture was", "room", { "site-quiz.css": [["  [data-room~=\"bare\"]:not(.is-marked) .q-acts { margin-top: auto; }\n", ""]] }],
  ["a button that asks for a check of nothing", "room", { "challenge.js": [["\"btn btn--soft\", \"Choose an answer\")", "\"btn btn--soft\", \"Check\")"]] }],
  ["an old question that keeps its names", "turn", { "quiz.js": [["for (const name of [\"id\", \"name\", ", "for (const name of ["]] }],
  ["where it was saved, said twice", "turn", { "site-quiz.css": [[".q-why .q-note.is-said { position: absolute;", ".q-why .q-note.is-never { position: absolute;"]] }],
  ["a question written into the page as it comes", "reasons", { "quiz.js": [["    copy(made.content, host);", "    host.innerHTML = html;"]] }],
  ["formulas without their outlines", "reasons", { "challenge.js": [["      if (quiz) parts.forEach((part) => quiz.glyphs(part.glyphs));\n", ""]] }],
  ["the right one's reason first", "reasons", { "quiz.js": [["\"The right answer: \")].filter(Boolean);", "\"The right answer: \")].reverse().filter(Boolean);"]] }],
  ["the reason of the row below", "reasons", { "quiz.js": [["const p = say(el(\"p\", \"q-because is-\" + kind), item, \"why\", at);", "const p = say(el(\"p\", \"q-because is-\" + kind), item, \"why\", (at + 1) % item.why.length);"]] }],
  ["an explanation that ends at its first sentence", "reasons", { "quiz.js": [["      return [lead, more];", "      return [lead];"]] }],
  ["a wrong try that hears why the right one is right", "nudge", { "lab-review.js": [["const nudge = reasons(item, taken, -1);", "const nudge = reasons(item, taken, item.answer);"]] }],
  ["every course for one course", "courses", { "challenge.js": [["whole.courses.filter((id) => wanted.has(id))", "whole.courses"]] }],
  ["a review that fetches all it might ever ask", "courses", { "lab-review.js": [["if (due) met = met.filter((id) => due.has(id));", "void due;"]] }],
  ["a way out without a name", "clean", { "placement.js": [["    out.setAttribute(\"aria-label\", leave[0]);\n", ""]] }],
  ["a comma that falls off its formula", "reasons", { "quiz.js": [["      if (!close && !open) continue;", "      if (close || !close) continue;"]] }],
  ["a bracket left behind at the end of a line", "reasons", { "quiz.js": [["      if (open) { last.data", "      if (open && !open) { last.data"]] }],
  ["no picture without WebGL2", "light", { "quiz.js": [["      if (!S.lamp) return null;", "      if (!S.lamp || !S.lamp.live) return null;"]] }],
  ["a lost light that never returns", "light", { "quiz.js": [["setTimeout(renew, 0); } });", "void renew; } });"]] }],
  ["a row wider than a phone", "layout", { "site-quiz.css": [[".q-rows { min-width: 0;", ".q-rows { min-width: 460px;"]] }],
  ["a picture that gives way to the words", "layout", { "site-quiz.css": [[".q-pic { flex: 1 1 auto; min-height: 132px;", ".q-pic { flex: 0 1 auto; min-height: 0; max-height: 90px;"]] }],
  ["motion for a reader who asked for none", "still", { "site-quiz.css": [["@media (prefers-reduced-motion: no-preference) {\n  .q-you::before", "@keyframes q-turn { to { rotate: 360deg; } }\n.q-you::after { animation: q-turn 9s linear infinite !important; animation-duration: 9s !important; }\n@media (prefers-reduced-motion: no-preference) {\n  .q-you::before"]] }],
  ["a placement that needs its pictures", "bare", { "placement.js": [["if (quiz && app) {", "if (app) {"]] }],
];

const only = process.env.QUIZ_ONLY;
browser = await launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let caught = 0;
try {
  for (const [name, step] of Object.entries(STEPS)) if (!only || name === only) { await step({}); console.log("ok", name); }
  for (const [name, step, edits] of PLANTED) {
    if (only && step !== only && only !== "planted") continue;
    let failed = false;
    try { await STEPS[step](edits); } catch (error) { if (error.code !== "ERR_ASSERTION" && error.name !== "TimeoutError") throw error; assert(!/no longer applies/.test(error.message), error.message); failed = true; }
    assert(failed, "a planted wrong build passed: " + name); caught++;
    for (const context of browser.contexts()) await context.close();
  }
} finally { await browser.close(); }
console.log(`Quiz render OK: three stories by keys, thumbs and voice of the page, at six sizes, ${caught} planted wrong builds caught.`);
