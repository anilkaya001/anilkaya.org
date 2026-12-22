import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";

const ROOT = resolve(fileURLToPath(new URL("../", import.meta.url)));
const ORIGIN = "https://example.test";
const PLACEMENT = JSON.parse(readFileSync(resolve(ROOT, "assets/data/placement-bank.json"), "utf8")).questions;
const CHALLENGE = JSON.parse(readFileSync(resolve(ROOT, "assets/data/challenge-bank.json"), "utf8")).items;
const TYPES = { ".css": "text/css", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".png": "image/png" };
const SIGNED_OUT = JSON.stringify({ user: null });
const PHONE = [390, 844], SMALL = [320, 640], TABLET = [1024, 768], DESK = [1440, 900], LARGE = [2560, 1440];
const REVIEW = [
  { type: "quiz", title: "Coefficient interpretation", prompt: "Which answer is correct for y = 2 + 0.5x?", choices: ["The first answer", "The second answer", "The third answer"], answer: 1, hint: "Look at the second answer.", explain: "A coefficient holds the included regressors fixed. The rest follows.", skillIds: ["ols.least-squares-geometry"] },
  { type: "truefalse", title: "Exogeneity", prompt: "Zero conditional mean is an exogeneity condition.", answer: true, explain: "It restricts the conditional expectation of the disturbance.", skillIds: ["ols.least-squares-geometry"] },
  { type: "multi", title: "Select the assumptions", prompt: "Select both requested conditions.", choices: ["Linearity", "Perfect collinearity", "Finite variance"], answers: [0, 2], explain: "Linearity and finite variance go together.", skillIds: ["ols.gauss-markov-conditions"] },
  { type: "numeric", title: "Compute the estimate", prompt: "Enter the value.", answer: 2.5, tol: 0.01, explain: "The requested estimate is 2.5.", skillIds: ["ols.t-inference"] },
  { type: "fillblank", title: "Complete the statement", prompt: "A mean-reverting series is often called ___.", accept: ["stationary"], explain: "Stationarity describes stable behaviour over time.", skillIds: ["ols.robust-standard-errors"] },
].map((q, i) => ({ id: `ols:quiz-render-${i}`, courseId: "ols", courseTitle: "Ordinary Least Squares", courseSlug: "ordinary-least-squares", stageIndex: i, ...q }));

let browser;
async function open(path, { size = DESK, touch = false, motion = false, edits = {}, missing = [], seed, bank } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch, reducedMotion: motion ? "no-preference" : "reduce" });
  if (seed) await context.addInitScript(seed);
  const page = await context.newPage(), asked = [], errors = [];
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => asked.push({ url: request.url(), method: request.method(), body: request.postData() || "", path: new URL(request.url()).pathname }));
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: SIGNED_OUT });
    if (bank && url.pathname === "/assets/data/review-bank.json") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ schemaVersion: 2, items: bank }) });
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

const STEPS = {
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
    assert.equal(Number(await page.locator(".q-pic--sky").getAttribute("data-lit")), Object.values(share).reduce((n, [a, b]) => n + Math.round(7 * a / b), 0), "the sky does not light to the level that was found");
    assert.equal(asked.filter((r) => r.path.endsWith("/lab-sky.js")).length, 1); assert(asked.findIndex((r) => r.path.endsWith("/lab-sky.js")) >= from, "the sky was loaded before it was needed");
    await page.waitForFunction(() => { const c = document.querySelector(".q-pic--sky canvas"); if (!c) return false; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 60) n++; return n > 200; });
    const sent = asked.slice(from); assert(sent.every((r) => r.method === "GET" && !r.body && !/answer|response/i.test(r.url)), "an answer left the page"); const kept = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
    assert(!kept.includes("41") || !/"41"/.test(kept)); assert.deepEqual(await page.evaluate(() => Object.keys(window.IEWTStorage.placement()).sort()), ["band", "completedDay", "recommendedTopic", "score", "total"]); assert(!PLACEMENT.some((q) => kept.includes(q.id)), "an answer was kept");
    await page.getByRole("button", { name: "See the 5 off the line" }).click(); await page.getByRole("heading", { name: "Answer 2", exact: true }).waitFor(); await page.waitForTimeout(250);
    let p = await plate(page); beside(p.spot, p.off, "a wrong answer lies off the line"); assert(Math.hypot(p.off[0] - p.on[0], p.off[1] - p.on[1]) > 8); assert.equal(await page.locator(".q-row.is-right").count(), 1); assert.equal(await page.locator(".q-row.is-miss").count(), 1); assert.match(await page.locator(".q-why").textContent(), /^Off the line/);
    for (let i = 0; i < 4; i++) await page.keyboard.press("Enter"); assert.equal((await film(page)).bars.filter((b) => b === "off").length, 4); await page.keyboard.press("Enter"); await page.getByRole("heading", { name: "Applied practitioner", exact: true }).waitFor();
    await page.locator(".q-shot.is-on").first().click(); await page.getByRole("heading", { name: "Answer 1", exact: true }).waitFor(); await page.waitForTimeout(250); p = await plate(page); beside(p.spot, p.on, "a right answer lies on the line"); assert.match(await page.locator(".q-why").textContent(), /^On the line/);
    assert.deepEqual(errors, []); await close();
  },
  async review(edits) {
    const seed = () => { localStorage.setItem("iewt:progress", JSON.stringify({ ols: { done: [0, 1, 2, 3, 4] } })); };
    const { page, errors, close } = await open("/lab/review/", { size: PHONE, touch: true, seed, bank: REVIEW, edits: { ...edits, "quiz.js": [...(edits["quiz.js"] || []), SHOWN] } }), title = (t) => page.waitForFunction((want) => document.querySelector("#reviewQuestionTitle")?.textContent === want, t);
    await title(REVIEW[0].title); const go = page.locator(".q-acts .btn").first(), seen = () => page.evaluate(() => { const f = document.querySelector(".review-feedback").getBoundingClientRect(), a = document.querySelector(".q-acts").getBoundingClientRect(); return f.top >= 0 && f.bottom <= a.top + 26; });
    await page.locator(".q-row").first().tap(); await go.click(); await page.locator(".review-feedback.is-wrong").waitFor(); assert.equal(await page.locator(".q-row.is-right").count(), 0, "a wrong try shows the answer"); assert.equal(await page.locator(".q-row.is-tried").count(), 1); assert.equal(await page.locator(".q-row:visible").count(), 3); assert.equal((await film(page)).bars[0], "miss"); assert(await seen(), "the reason lies under the bar");
    let p = await plate(page); beside(p.spot, p.slip || p.off, "a wrong try lies off the line"); assert(p.box.h >= 60);
    await page.locator(".q-row").nth(1).tap(); await go.click(); await page.locator(".review-feedback.is-correct").waitFor(); assert.equal(await page.locator(".q-row.is-right").count(), 1); assert.equal(await page.locator(".q-row:visible").count(), 1, "the other rows stay on a phone"); p = await plate(page); beside(p.spot, p.on, "a right answer lies on the line"); assert.equal((await film(page)).bars[0], "off"); assert(await seen(), "the reason lies under the bar");
    const next = page.locator("[data-next]"); await next.click(); await title(REVIEW[1].title); await page.locator(".q-row").first().tap(); await go.click(); await next.click(); await title(REVIEW[2].title); await page.locator(".q-row").nth(0).tap(); await page.locator(".q-row").nth(2).tap(); await go.click(); await next.click(); await title(REVIEW[3].title); await page.locator("input[name='review-answer']").fill("2.5"); await go.click(); await next.click(); await title(REVIEW[4].title); await page.locator("input[name='review-answer']").fill("Stationary"); await go.click(); await next.click();
    await page.locator("#reviewSummaryTitle").waitFor(); assert.equal(await page.locator(".q-back-on li").count(), 5); assert.match(await page.locator(".q-back-on").textContent(), /returns/); await page.locator(".q-pic--sky[data-lit]").waitFor(); assert.equal((await film(page)).wide <= 0, true);
    const order = await page.evaluate(() => [".q-pic--sky", ".q-stats", ".btns", ".q-back-on"].map((q) => document.querySelector(".review-summary " + q).getBoundingClientRect().top)); assert.deepEqual([...order].sort((a, b) => a - b), order, "the sky does not come first on a phone");
    assert.deepEqual(errors, []); await close();
  },
  async challenge(edits) {
    const { page, errors, close } = await open("/lab/challenge/", { edits }); let right = 0;
    for (let i = 0; i < 6; i++) {
      await page.waitForFunction((n) => document.querySelector("#challengePosition")?.textContent === `Question ${n} of 6`, i + 1); const prompt = await page.locator(".review-question__prompt").textContent(), item = CHALLENGE.find((q) => q.prompt === prompt); assert(item, "the challenge changed a question's text");
      const hit = i !== 2, row = hit ? item.answer : (item.answer + 1) % item.choices.length; right += hit ? 1 : 0; await page.keyboard.press(String(row + 1)); await page.keyboard.press("Enter"); await page.locator(`#challengeFeedback.${hit ? "is-correct" : "is-incorrect"}`).waitFor(); assert.equal(await page.locator(".q-row.is-right input").getAttribute("value"), String(item.answer)); assert.equal(await page.locator(".q-row.is-miss").count(), hit ? 0 : 1); assert.equal((await film(page)).bars[i], hit ? "on" : "off");
      await page.waitForFunction(() => !document.querySelector(".review-form button[type='submit']").disabled); await page.keyboard.press("Enter");
    }
    await page.getByRole("heading", { name: "83% correct" }).waitFor(); assert.equal(right, 5); assert.equal(await page.locator(".q-back-on li").count(), 3); assert.match(await page.locator(".q-back-on").textContent(), /level 0 to 2 of 5/); await page.locator(".q-pic--sky canvas").waitFor(); assert.deepEqual(errors, []); await close();
  },
  async layout(edits) {
    for (const size of [SMALL, PHONE, TABLET, DESK, LARGE]) {
      const { page, errors, close } = await open("/lab/placement/", { size, edits }), at = size.join("x"), fits = async (what) => { assert((await film(page)).wide <= 0, `${what} is wider than the page at ${at}`); const cut = await page.evaluate(() => [...document.querySelectorAll(".q-film :is(h1, h2, p, a, button, .q-row, .q-txt, .q-write, .q-pic, .q-bars)")].filter((n) => { const r = n.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (r.right > innerWidth + 1 || r.left < -1) && getComputedStyle(n).clipPath === "none"; }).map((n) => n.className || n.tagName)); assert.deepEqual(cut, [], `${what} runs over the edge at ${at}`); };
      assert.equal(await page.locator("h1").count(), 1); await fits("the cover"); await begin(page);
      for (const i of [0, 2, 3, 4]) {
        while (Number((await page.locator("#placementQuestionTitle").textContent()).replace(/\D/g, "")) - 1 < i) { const n = Number((await page.locator("#placementQuestionTitle").textContent()).replace(/\D/g, "")); await answer(page, PLACEMENT[n - 1], true); await question(page, n + 1); }
        await fits("question " + (i + 1)); const b = await page.evaluate(() => { const r = (q) => { const n = document.querySelector(q); return n && n.getBoundingClientRect(); }, rows = [...document.querySelectorAll(".q-row")].map((n) => n.getBoundingClientRect().height), acts = r(".q-acts .btn:not(.btn--quiet)"); return { pic: r(".q-pic").height, rows, bottom: acts.bottom, tall: acts.height, bar: getComputedStyle(document.querySelector(".topbar")).display, high: innerHeight, cv: r(".q-cv").width }; });
        assert(b.pic >= 120, `the picture has ${Math.round(b.pic)} px at ${at}`); assert(b.rows.every((h) => h >= 44)); assert(b.tall >= 44); assert.equal(b.bar, "none", "the site's bar stays over the story"); assert(b.cv <= size[0] + 1);
        if (size !== LARGE) assert(b.bottom <= b.high + 1, `Continue is ${Math.round(b.bottom - b.high)} px below the screen at ${at}`);
      }
      assert.deepEqual(errors, []); await close();
    }
  },
  async still(edits) {
    const { page, close } = await open("/lab/placement/", { edits }); await begin(page); await page.keyboard.press("1"); await page.waitForTimeout(120);
    assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length), 0, "something moves for a reader who asked for stillness"); assert.equal(await page.evaluate(() => document.querySelector("#quizFrame").frame.reduced()), true); await close();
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
  ["typesetting that loses a letter", "marks", { "quiz.js": [["const i = el(\"i\", r.hat ? \"q-hat\" : null, r.c);", "const i = el(\"i\", r.hat ? \"q-hat\" : null, r.c === \"x\" ? \"\" : r.c);"]] }],
  ["a wrong try shows the answer", "review", { "lab-review.js": [["state.missed.add(item.id);", "state.missed.add(item.id); rightRows(item).forEach((i) => chosen[i] && chosen[i].classList.add(\"is-right\"));"]] }],
  ["a missed question looks like a clean one", "review", { "lab-review.js": [["(state.missed.has(item.id) ? \"off\" : \"on\")", "\"on\""]] }],
  ["a phone keeps every row", "review", { "site-quiz.css": [[".is-marked .q-row:not(.is-right, .is-miss) { display: none; }", ""]] }],
  ["a challenge that marks the chosen row right", "challenge", { "challenge.js": [["row.classList.toggle(\"is-right\", index === item.answer);", "row.classList.toggle(\"is-right\", index === Number(selected.value));"]] }],
  ["a row wider than a phone", "layout", { "site-quiz.css": [[".q-rows { min-width: 0;", ".q-rows { min-width: 460px;"]] }],
  ["a picture that gives way to the words", "layout", { "site-quiz.css": [[".q-pic { flex: 1 1 auto; min-height: 132px;", ".q-pic { flex: 0 1 auto; min-height: 0; max-height: 90px;"]] }],
  ["motion for a reader who asked for none", "still", { "site-quiz.css": [["@media (prefers-reduced-motion: no-preference) {\n  .q-ask.is-new", "@keyframes q-turn { to { rotate: 360deg; } }\n.q-you::after { animation: q-turn 9s linear infinite !important; animation-duration: 9s !important; }\n@media (prefers-reduced-motion: no-preference) {\n  .q-ask.is-new"]] }],
  ["a placement that needs its pictures", "bare", { "placement.js": [["    if (film) film.show(quiz.art.specFor(question));\n    next.classList", "    film.show(quiz.art.specFor(question));\n    next.classList"]] }],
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
console.log(`Quiz render OK: three stories by keys, thumbs and voice of the page, at five sizes, ${caught} planted wrong builds caught.`);
