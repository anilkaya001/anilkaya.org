import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startWorker, SESSION_SECRET } from "./worker-server.mjs";
import { signSession } from "../shared/session.js";
import { COURSE_STAGE_POINTS } from "../shared/course-points.js";
import { COURSE_TOPICS } from "../shared/course-seo.js";
import { SKILL_BY_ID } from "../shared/skill-manifest.js";
import { pageLab } from "../scripts/lab/python.mjs";
import { readFileSync } from "node:fs";

const server = await startWorker();
const BASE = server.baseURL;
let browser;
const LESSONS = Object.fromEntries(COURSE_TOPICS.map(({ id }) => [id, JSON.parse(readFileSync(new URL(`../assets/data/courses/${id}.json`, import.meta.url), "utf8")).modules.flatMap((module) => module.stages)]));
const TOPICS = Object.fromEntries(Object.entries(LESSONS).map(([id, stages]) => [id, stages.length]));
const TOTAL = Object.values(TOPICS).reduce((sum, count) => sum + count, 0);
const SLUGS = Object.fromEntries(COURSE_TOPICS.map(({ id, slug }) => [id, slug]));
const at = (topic, place) => `${place} / ${TOPICS[topic]}`;
const worth = (topic, index) => COURSE_STAGE_POINTS[topic][index];
const packages = (code) => [...pageLab().packagesFor(code)];
const courseRoute = (topic) => `/lab/${SLUGS[topic]}/`;
const PAGES = ["/", "/lab/", "/lab/placement/", "/lab/review/", "/lab/challenge/", courseRoute("ols"), courseRoute("foundations"),
  "/lab/projects/macro-forecasting-desk/", "/lab/projects/fx-volatility-risk/", "/lab/projects/factor-pricing-lab/", "/articles/"];
const stageRoute = (topic, index, nonce = index) => `${courseRoute(topic)}?test=${nonce}#s${index}`;

const LAZY = new Set(["light", "skill-notes", "quiz-art", "review-catalog", "course-catalog", "skill-catalog", "lab-sky"].map((name) => `/assets/js/${name}.js`).concat("/assets/css/film.css"));

function watch(page, ignored = () => false) {
  const errors = [], cut = [];
  const issued = new WeakMap();
  let turns = 0, commits = 0, going = false;
  page.on("request", (request) => { if (request.isNavigationRequest()) { turns++; going = true; } issued.set(request, { turn: turns, url: page.url(), going, commits }); });
  page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) { commits++; going = false; } });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !ignored(message.text())) errors.push("console: " + message.text());
  });
  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText || "unknown";
    const target = new URL(request.url());
    const navigationAborted = reason === "net::ERR_ABORTED" && request.method() === "GET" && target.origin === new URL(BASE).origin &&
      (target.pathname.startsWith("/assets/data/") || target.pathname.startsWith("/assets/fonts/") || target.pathname.startsWith("/api/"));
    const mayBeLeft = (reason === "net::ERR_ABORTED" || reason === "net::ERR_BLOCKED_BY_RESPONSE") && request.method() === "GET" &&
      target.origin === new URL(BASE).origin && (LAZY.has(target.pathname) || target.pathname.startsWith("/assets/js/films/")) &&
      issued.has(request);
    const detail = `request failed: ${request.url()} (${reason})`;
    if (navigationAborted || ignored(detail)) return;
    if (mayBeLeft) cut.push({ detail, from: issued.get(request) }); else errors.push(detail);
  });
  return () => {
    const stayed = cut.filter(({ from }) => from.turn === turns && from.url === page.url() && !(from.going && commits > from.commits)).map(({ detail }) => detail);
    assert.deepEqual([...new Set([...errors, ...stayed])], [], "unexpected browser errors");
  };
}

const contrast = (a, b) => {
  const luminance = (color) => {
    const values = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16) / 255)
      .map((value) => value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));
    return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

async function points(page) {
  return page.evaluate(() => window.Gamify.get().points);
}

async function downloadText(download) {
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

async function settleFrames(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function waitForAcademy(page) {
  await page.waitForFunction(() => window.Auth && window.Auth.status() !== "checking" &&
    document.querySelector("#academyDashboard")?.getAttribute("aria-busy") === "false");
  await settleFrames(page);
}

async function settledBox(locator) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const box = await locator.boundingBox({ timeout: 2000 }).catch(() => null);
    if (box) return box;
    await settleFrames(locator.page());
  }
  return null;
}

async function waitForCourse(page, position) {
  await page.waitForFunction((expected) => {
    const current = document.querySelector("#cPos")?.textContent.trim();
    return !!current && (!expected || current === expected);
  }, position || null);
}

async function mockSignedInAPI(page, { deleteStatus = 200, deleteGate = null } = {}) {
  const calls = [];
  let generation = 0;
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    calls.push({
      path: url.pathname,
      method,
      owner: request.headers()["x-iewt-owner"] || null,
      generation: request.headers()["x-iewt-generation"] || null,
    });
    const reply = (body, status = 200) => route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
    if (url.pathname === "/api/v2/bootstrap") return reply({
      user: { id: "g_browser", name: "Browser Learner", email: "" },
      progress: { ols: { done: [0, 1] } },
      stats: { points: 15, streak: 2, last: "2026-07-13" },
      mastery: {},
      stableProgress: { ols: { done: ["ols-line-01", "ols-line-02"] } },
      skillMastery: {},
      preferences: { activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 },
      projects: {},
      placement: null,
      generation,
    });
    if (url.pathname === "/api/me") return reply({ user: { id: "g_browser", name: "Browser Learner", email: "" } });
    if (url.pathname === "/api/progress" && method === "GET") return reply({ progress: { ols: { done: [0, 1] } }, generation });
    if (url.pathname === "/api/stats" && method === "GET") return reply({ stats: { points: 15, streak: 2, last: "2026-07-13" }, generation });
    if (url.pathname === "/api/mastery" && method === "GET") return reply({ mastery: {}, generation });
    if (url.pathname === "/api/progress" && method === "DELETE") {
      if (deleteGate) await deleteGate;
      if (deleteStatus === 200) generation++;
      return deleteStatus === 200
        ? reply({ ok: true, progress: {}, stats: { points: 0, streak: 0, last: null }, mastery: {}, stableProgress: {}, skillMastery: {}, projects: {}, placement: null, generation })
        : reply({ error: { code: "temporary" } }, deleteStatus);
    }
    if (url.pathname === "/api/v2/preferences" && method === "PUT") {
      return reply({ ok: true, preferences: JSON.parse(request.postData() || "{}"), generation });
    }
    if (url.pathname === "/api/progress" && method === "PUT") return reply({ ok: true, generation });
    if (url.pathname === "/api/stats" && method === "PUT") return reply({ stats: { points: 15, streak: 2, last: "2026-07-13" }, generation });
    return reply({ error: { code: "not_found" } }, 404);
  });
  return calls;
}

async function solve(route, answer, expectedPoints, repeat) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const clean = watch(page);
  await page.goto(BASE + route, { waitUntil: "load" });
  await waitForCourse(page);
  await answer(page);
  await page.click(".quiz__check");
  await page.waitForSelector(".quiz__feedback.ok");
  assert.equal(await points(page), expectedPoints, `${route}: wrong award`);
  assert(await page.locator(".quiz__check").isHidden(), `${route}: a question that is solved still offers its check`);
  await page.evaluate(() => document.querySelector(".quiz__check").click());
  assert.equal(await points(page), expectedPoints, `${route}: double-submit awarded twice`);
  if (repeat) {
    await page.evaluate(() => document.fonts && document.fonts.ready);
    await page.reload({ waitUntil: "load" });
    await waitForCourse(page);
    await answer(page);
    await page.click(".quiz__check");
    await page.waitForSelector(".quiz__feedback.ok");
    assert.equal(await points(page), expectedPoints, `${route}: completed stage awarded after reload`);
  }
  await page.evaluate(() => document.fonts && document.fonts.ready);
  clean();
  await context.close();
}

try {
  {
    const failure = (reason, target, method = "GET") => {
      const handlers = {};
      const clean = watch({ on: (event, handler) => { handlers[event] = handler; } });
      handlers.requestfailed({ url: () => target, method: () => method, failure: () => ({ errorText: reason }) });
      try { clean(); return false; } catch { return true; }
    };
    const aborted = "net::ERR_ABORTED";
    for (const path of ["/assets/data/challenge-bank.json?v=1", "/assets/data/courses/ols/ols-math.json", "/assets/data/a-file-added-next-year.json",
      "/api/me", "/api/v2/bootstrap", "/api/markets", "/api/flows/universe?cols=t,sec"]) {
      assert.equal(failure(aborted, BASE + path), false, `${path}: a GET aborted by navigation is not a browser error`);
      for (const reason of ["net::ERR_CONNECTION_REFUSED", "net::ERR_FAILED", "net::ERR_CONNECTION_RESET", "unknown"]) {
        assert.equal(failure(reason, BASE + path), true, `${path}: ${reason} is still reported`);
      }
    }
    for (const method of ["POST", "PUT", "DELETE"]) {
      assert.equal(failure(aborted, BASE + "/api/progress", method), true, `an aborted ${method} is still reported: the write may not have happened`);
    }
    for (const path of ["/", "/lab/", "/assets/js/lab-core.js?v=1", "/assets/css/base.css", "/assets/data", "/assets/database.json", "/apis/me", "/api"]) {
      assert.equal(failure(aborted, BASE + path), true, `${path}: only data files and the API are forgiven`);
    }
    for (const foreign of ["http://127.0.0.1:1/api/me", "https://example.com/assets/data/placement-bank.json", "https://cdn.jsdelivr.net/api/me"]) {
      assert.equal(failure(aborted, foreign), true, `${foreign}: another origin is not ours to forgive`);
    }
    const left = (reason, moved, target = BASE + "/assets/js/light.js?v=1", late = false) => {
      const handlers = {};
      let at = BASE + "/lab/ordinary-least-squares/?test=1#s1";
      const clean = watch({ on: (event, handler) => { handlers[event] = handler; }, url: () => at });
      const request = { url: () => target, method: () => "GET", isNavigationRequest: () => false, failure: () => ({ errorText: reason }) };
      handlers.request({ isNavigationRequest: () => true });
      if (moved && late) handlers.request({ isNavigationRequest: () => true });
      handlers.request(request);
      if (moved && !late) handlers.request({ isNavigationRequest: () => true });
      handlers.requestfailed(request);
      if (moved && late) at = BASE + "/lab/ordinary-least-squares/?test=2#s2";
      try { clean(); return false; } catch { return true; }
    };
    for (const reason of [aborted, "net::ERR_BLOCKED_BY_RESPONSE"]) {
      assert.equal(left(reason, true), false, `the films' engine, which the front page asks for late, cut off by the next page (${reason}) is not a browser error`);
      assert.equal(left(reason, true, undefined, true), false, `nor is one that was asked for while the next page was already on its way (${reason})`);
      assert.equal(left(reason, false), true, `the same failure on a page the test has not left (${reason}) is still reported`);
      assert.equal(left(reason, true, BASE + "/assets/js/films/ols.js?v=1"), false, `a lesson's film cut off by the next page (${reason}) is not a browser error`);
      assert.equal(left(reason, false, BASE + "/assets/js/films/ols.js?v=1"), true, `a film that fails on a page the test has not left (${reason}) is still reported`);
      assert.equal(left(reason, true, BASE + "/assets/js/skill-notes.js?v=1"), false, `the notes of a skill, which the Lab asks for when a star is opened, cut off by the next page (${reason}) are not a browser error`);
      assert.equal(left(reason, false, BASE + "/assets/js/skill-notes.js?v=1"), true, `notes that fail on a page the test has not left (${reason}) are still reported`);
      for (const name of ["quiz-art", "review-catalog", "course-catalog", "skill-catalog", "lab-sky"]) {
        assert.equal(left(reason, true, `${BASE}/assets/js/${name}.js?v=1`), false, `${name}.js, which a page asks for only when it needs it, cut off by the next page (${reason}) is not a browser error`);
        assert.equal(left(reason, false, `${BASE}/assets/js/${name}.js?v=1`), true, `${name}.js failing on a page the test has not left (${reason}) is still reported`);
      }
      assert.equal(left(reason, true, BASE + "/assets/js/flows-glass.js?v=1"), true, `the old ground's script, which no page outside Flows loads any more, is forgiven nothing (${reason})`);
      assert.equal(left(reason, true, BASE + "/assets/js/lab-core.js?v=1"), true, `another script cut off by the next page (${reason}) is still reported`);
    }
    for (const reason of ["net::ERR_CONNECTION_REFUSED", "net::ERR_FAILED", "unknown"]) {
      assert.equal(left(reason, true), true, `the ground's worker script failing with ${reason} is still reported after a navigation`);
    }
    const reloading = (steps) => {
      const handlers = {};
      const clean = watch({ on: (event, handler) => { handlers[event] = handler; }, url: () => BASE + "/lab/", mainFrame: () => "main" });
      const notes = { url: () => BASE + "/assets/js/skill-notes.js?v=1", method: () => "GET", isNavigationRequest: () => false, failure: () => ({ errorText: aborted }) };
      const act = { go: () => handlers.request({ isNavigationRequest: () => true }), ask: () => handlers.request(notes), fail: () => handlers.requestfailed(notes), arrive: () => handlers.framenavigated?.("main") };
      for (const step of steps) act[step]();
      try { clean(); return false; } catch { return true; }
    };
    assert.equal(reloading(["go", "ask", "fail", "arrive"]), false, "the notes a page asks for while its own reload is on the way, cut off by the new page, are not a browser error");
    assert.equal(reloading(["go", "arrive", "ask", "fail"]), true, "notes that fail on the reloaded page are still reported");
    assert.equal(reloading(["go", "ask", "fail"]), true, "a reload that never arrives forgives nothing");
  }

  browser = await chromium.launch();

  for (const [width, height, mobile] of [[320, 720, true], [390, 844, true], [481, 900, true], [640, 900, true], [768, 1024, true], [1024, 768, true], [1280, 720, false], [1440, 900, false], [2048, 1152, false]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
    const page = await context.newPage();
    const clean = watch(page);
    for (const route of PAGES) {
      await page.goto(BASE + route, { waitUntil: "load" });
      if (route === courseRoute("ols")) await waitForCourse(page, at("ols", 1));
      if (route === courseRoute("foundations")) await waitForCourse(page, at("foundations", 1));
      if (route === "/lab/") await waitForAcademy(page);
      if (route === "/lab/review/") await page.locator("#reviewApp[aria-busy='false']").waitFor();
      if (route === "/lab/challenge/") await page.locator(".review-form").waitFor();
      if (route.startsWith("/lab/projects/")) await page.locator("#projectTasks input").first().waitFor();
      await page.evaluate(() => document.fonts && document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(overflow <= 1, `[${width}px] horizontal overflow on ${route}: ${overflow}px`);

      const nav = await page.evaluate(() => {
        const pill = document.querySelector(".pill");
        if (!pill) return null;
        const social = document.querySelector(".topbar__social");
        const brand = document.querySelector(".topbar__brand");
        const boxes = [pill, social, brand].filter(Boolean).map((n) => n.getBoundingClientRect());
        return {
          right: Math.max(...boxes.map((b) => b.right)),
          left: Math.min(...boxes.map((b) => b.left)),
          vw: window.innerWidth,
          tabs: [...pill.querySelectorAll("a")].map((a) => ({
            label: a.textContent.trim().slice(0, 20),
            right: a.getBoundingClientRect().right,
            left: a.getBoundingClientRect().left,
          })),
        };
      });
      if (nav) {
        assert(nav.right <= nav.vw + 1,
          `[${width}px] topbar clipped on ${route}: right edge at ${Math.round(nav.right)} in a ${nav.vw}px viewport`);
        assert(nav.left >= -1,
          `[${width}px] topbar overflows left on ${route}: left edge at ${Math.round(nav.left)}`);
        const offscreen = nav.tabs.filter((t) => t.right > nav.vw + 1 || t.left < -1);
        assert(offscreen.length === 0,
          `[${width}px] nav tab off-screen on ${route}: ${offscreen.map((t) => `${t.label}@${Math.round(t.right)}`).join(", ")}`);
      }
      if (route === "/lab/") {
        const heroAction = await settledBox(page.locator("#heroPrimaryCta"));
        const summary = await settledBox(page.locator("#dashboardSummary"));
        const session = await settledBox(page.locator(".session-control"));
        const library = await settledBox(page.locator("#courseLibrary"));

        const firstCourseEl = page.locator("#labGrid .model-card").first();
        await firstCourseEl.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
        const firstCourse = await firstCourseEl.boundingBox();
        assert(heroAction && heroAction.height >= 44, `[${width}px] hero action is not a 44px touch target`);
        assert(session && session.height >= 44, `[${width}px] session planner is not a 44px touch target`);
        assert(summary && summary.y + summary.height <= height && heroAction.y + heroAction.height <= height,
          `[${width}px] the next step falls below the initial viewport`);
        if ([390, 1024, 1280, 1440, 2048].includes(width)) {

          assert(firstCourse,
            `[${width}px] no course card was laid out in #labGrid within 10s — the grid ` +
            "is filled asynchronously, so this is an absent element, not a misplaced one");
          assert(library && library.y <= height,
            `[${width}px] the ideas begin too late at ${Math.round(library?.y || 0)}px, below the sky's one screen`);
        }
      }
      if (route === courseRoute("foundations") && width === 1280) {
        const stage = await page.locator(".stage").boundingBox();
        assert(stage && stage.y <= 280, `[1280px] course content begins too late at ${Math.round(stage?.y || 0)}px`);
      }
    }
    clean();
    await context.close();

  }

  {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    assert.equal(new URL(await page.locator("#heroPrimaryCta").getAttribute("href"), BASE).pathname, courseRoute("foundations"));
    assert.match(await page.locator("#heroPrimaryCta").textContent(), /^Start Foundations · lesson 1$/);
    assert.equal(new URL(await page.locator(".lab-hero__diagnostic").getAttribute("href"), BASE).pathname, "/lab/placement/");
    assert.equal(await page.locator("#labGrid .model-card").count(), COURSE_TOPICS.length, "no-JS course catalogue disappeared");
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await context.addInitScript(() => {
      window.__pythonLoads = Number(sessionStorage.getItem("academy:test-python-loads") || 0);
      window.__pythonBoots = []; window.__pythonPackageLoads = []; window.__pythonRuns = [];
      window.loadPyodide = async (config = {}) => {
        window.__pythonLoads++;
        sessionStorage.setItem("academy:test-python-loads", String(window.__pythonLoads));
        const loadedPackages = {};
        for (const name of config.packages || []) loadedPackages[name] = "default channel";
        window.__pythonBoots.push(Array.from(config.packages || []));
        return {
          loadedPackages,
          loadPackage: async (names) => { const list = Array.from([].concat(names)); window.__pythonPackageLoads.push(list); for (const name of list) loadedPackages[name] = "default channel"; },
          setStdout: () => {}, setStderr: () => {},
          runPythonAsync: async (code) => { window.__pythonRuns.push(code); return code === "_grab_figs()" ? { toJs: () => [], destroy: () => {} } : undefined; },
        };
      };
    });
    const page = await context.newPage();
    const requested = [];
    page.on("request", (request) => requested.push(request.url()));
    const clean = watch(page);
    await page.goto(BASE + stageRoute("foundations", 1, "native-formats"), { waitUntil: "load" });
    await waitForCourse(page, at("foundations", 2));

    assert(await page.locator(".cell--interactive .control__range").count() >= 1, "interactive lab has no sliders");
    const labSlider = page.locator(".cell--interactive .control__range").first();
    assert(await labSlider.evaluate((el) => !!(el.closest("label") && el.closest("label").textContent.trim())), "interactive lab slider has no accessible label");
    assert.equal(await page.locator(".cell--interactive .cell__run").count(), 1, "interactive lab has no run button");
    assert.equal(await page.evaluate(() => window.__pythonLoads), 0, "interactive lab eagerly loaded Python");

    await page.goto(BASE + stageRoute("foundations", 3, "native-code"));
    await waitForCourse(page, at("foundations", 4));
    assert.equal(await page.evaluate(() => window.__pythonLoads), 0, "code challenge loaded Python before Run");
    await page.getByRole("button", { name: "Reveal hint 1" }).click();
    assert(await page.locator(".quiz__feedback.hint").isVisible());
    await page.locator(".cell__run").click();
    await page.locator(".quiz__feedback.ok").waitFor();
    assert.equal(await page.evaluate(() => window.__pythonLoads), 1, "code challenge did not use one lazy Python runtime");
    const challenge = LESSONS.foundations[3], lab = LESSONS.foundations[1], first = packages(`${challenge.starter}\n${challenge.tests}`), later = packages(lab.template).filter((name) => !first.includes(name));
    assert.deepEqual(first, ["numpy"], "foundations-probability-challenge stays a challenge in NumPy alone: this suite proves the small boot with it");
    assert(later.includes("matplotlib"), "foundations-probability-lab stays a lab that draws: this suite proves the second round with it");
    assert.deepEqual(await page.evaluate(() => window.__pythonBoots), [first], "a NumPy-only challenge did not boot Python with NumPy alone");
    assert.deepEqual(await page.evaluate(() => window.__pythonPackageLoads), [], "a NumPy-only challenge loaded packages in a second round");
    assert(!(await page.evaluate(() => window.__pythonRuns.some((code) => code.includes("matplotlib") || code.includes("pandas") || code === "_grab_figs()"))), "a NumPy-only challenge set up Matplotlib or pandas");
    await page.locator("#cPrev").click();
    await waitForCourse(page, at("foundations", 3));
    await page.locator("#cPrev").click();
    await waitForCourse(page, at("foundations", 2));
    await page.locator(".cell--interactive .cell__run").click();
    await page.waitForFunction(() => document.querySelector(".cell--interactive .cell__run")?.textContent.includes("Re-run"));
    assert.equal(await page.evaluate(() => window.__pythonLoads), 1, "the second stage booted another Python runtime");
    assert.deepEqual(await page.evaluate(() => window.__pythonPackageLoads), [later], "the interactive lab did not load its missing packages in one call");
    const labRuns = await page.evaluate(() => window.__pythonRuns);
    const setupAt = labRuns.findIndex((code) => code.includes('matplotlib.use("AGG")'));
    const templateAt = labRuns.findIndex((code) => code.includes(lab.template.split(/\{\{\w+\}\}/)[0]));
    assert(setupAt >= 0 && templateAt > setupAt, "the Matplotlib theme was not applied before the lab ran");
    assert.equal(labRuns.filter((code) => code.includes('matplotlib.use("AGG")')).length, 1, "the Matplotlib theme was applied more than once");
    assert.equal(labRuns.at(-1), "_grab_figs()", "figures were not captured once Matplotlib was loaded");

    await page.goto(BASE + stageRoute("foundations", 4, "native-case"));
    await waitForCourse(page, at("foundations", 5));
    const steps = LESSONS.foundations[4].steps, press = (answer) => page.locator(`.case-study__choice[data-answer="${answer}"]`);
    await press(steps[0].answer).click();
    assert.equal(await press(steps[0].answer).isDisabled(), true, "a decision that is settled can be pressed a second time");
    for (const [i, step] of steps.entries()) {
      if (!i) continue;
      const wrong = step.answer ? 0 : 1;
      await page.locator(".case-study__step", { hasText: `Decision ${i + 1} of ${steps.length}` }).waitFor();
      await press(wrong).click();
      assert(await page.locator(".quiz__feedback.err").isVisible(), "a wrong later decision was taken for a right one");
      assert.equal(await page.locator(".case-study__complete").count(), 0, "a wrong later decision closed the case");
      await press(step.answer).click();
    }
    await page.locator(".case-study__complete").waitFor();

    await page.goto(BASE + stageRoute("foundations", 5, "native-match"));
    await waitForCourse(page, at("foundations", 6));
    for (const pair of LESSONS.foundations[5].pairs) await page.locator(".match-lab__rows label", { hasText: pair.left }).locator("select").selectOption({ label: pair.right });
    await page.getByRole("button", { name: "Check map" }).click();
    await page.locator(".match-lab .quiz__feedback.ok").waitFor();
    assert.equal(await page.evaluate(() => window.__pythonLoads), 1, "non-code interactions loaded Python");
    assert(requested.some((url) => url.includes("/assets/data/courses/foundations/manifest.json")), "course manifest did not load");
    assert(requested.some((url) => url.includes("/assets/data/courses/foundations/probability.json")), "active module payload did not load");
    assert(!requested.some((url) => /cdn\.jsdelivr\.net\/pyodide/.test(url)), "fake lazy runtime was bypassed by a CDN request");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + "/lab/projects/macro-forecasting-desk/", { waitUntil: "load" });
    await page.locator("#projectTasks input").first().waitFor();
    assert.equal(await page.locator("#projectTasks input").count(), 6);
    await page.getByRole("button", { name: "Unguided" }).click();
    assert.equal(await page.locator("#projectTasks small").count(), 0, "unguided mode exposed guided instructions");
    await page.locator("#projectTasks input").first().check();
    assert.deepEqual(await page.evaluate(() => window.IEWTStorage.projects()["macro-forecasting-desk"]), {
      mode: "unguided", done: ["inspect-vintage"],
    });
    const notebookEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export .ipynb" }).click();
    const notebookDownload = await notebookEvent;
    assert.equal(notebookDownload.suggestedFilename(), "macro-forecasting-desk.ipynb");
    const notebook = JSON.parse(await downloadText(notebookDownload));
    assert.equal(notebook.nbformat, 4);
    assert.equal(notebook.metadata.academyProject, "macro-forecasting-desk");
    assert.equal(notebook.cells.some((cell) => cell.cell_type === "code"), true);
    const reportEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export HTML report" }).click();
    const reportDownload = await reportEvent;
    assert.equal(reportDownload.suggestedFilename(), "macro-forecasting-desk-report.html");
    const report = await downloadText(reportDownload);
    assert.match(report, /^<!doctype html>/i);
    assert.match(report, /Dataset SHA-256:/);
    assert.match(report, /no code or output was stored in D1/i);
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + "/lab/challenge/", { waitUntil: "load" });
    for (let index = 0; index < 6; index++) {
      await page.locator('.review-form input[name="answer"]').first().check();
      await page.locator('.review-form button[type="submit"]').click();
      await page.locator("#challengeFeedback:not([hidden])").waitFor();
      await page.locator('.review-form button[type="submit"]').click();
    }
    await page.getByRole("heading", { name: /^\d of 6 correct$/ }).waitFor();
    const mastery = await page.evaluate(() => window.IEWTStorage.skillMastery());
    assert.equal(Object.keys(mastery).length, 3, "weak-skill challenge did not target exactly three skills");
    assert(Object.values(mastery).every((record) => record.attempts === 2), "weak-skill challenge did not use two variants per skill");
    clean();
    await context.close();

    const courseContext = await browser.newContext();
    const coursePage = await courseContext.newPage();
    await coursePage.goto(BASE + "/lab/challenge/?course=ols", { waitUntil: "load" });

    const olsItems = await coursePage.evaluate(async () => {
      const bank = async (part) => (await fetch(`/assets/data/challenge-bank${part}.json?v=${document.documentElement.dataset.assetVersion}`)).json(), whole = await bank(""), read = (html) => { const box = document.createElement("template"); box.innerHTML = html; return box.content.textContent; };
      return (whole.items || (await bank("/ols")).items).filter((item) => item.courseId === "ols").map((item) => ({ prompt: item.promptHtml ? read(item.promptHtml) : item.prompt, answer: item.answer }));
    });
    await coursePage.locator("#challengePosition").waitFor();
    const asks = Number(/of (\d+)$/.exec(await coursePage.locator("#challengePosition").textContent())[1]);
    assert.equal(asks, Math.min(12, Object.values(SKILL_BY_ID).filter((skill) => skill.courseId === "ols").length), "a course's challenge asks one question a skill, twelve at most");

    let previousPrompt = null;
    for (let index = 0; index < asks; index++) {
      const handle = await coursePage.waitForFunction(({ items, previous }) => {
        const prompt = document.querySelector(".review-question__prompt")?.textContent;
        if (!prompt || prompt === previous) return null;
        const hit = items.find((item) => item.prompt === prompt);
        return Number.isInteger(hit?.answer) ? { prompt, answer: hit.answer } : null;
      }, { items: olsItems, previous: previousPrompt });
      const matched = await handle.jsonValue();
      assert(matched && Number.isInteger(matched.answer), "course challenge answer fixture could not match the rendered prompt");
      previousPrompt = matched.prompt;
      await coursePage.locator(`.review-form input[name="answer"][value="${matched.answer}"]`).check();
      await coursePage.locator('.review-form button[type="submit"]').click();
      await coursePage.locator("#challengeFeedback.is-correct").waitFor();
      await coursePage.locator('.review-form button[type="submit"]').click();
    }
    await coursePage.getByRole("heading", { name: `${asks} of ${asks} correct`, exact: true }).waitFor();
    assert.match(await coursePage.locator(".review-empty").textContent(), /Course challenge badge earned/);
    await courseContext.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const violations = [];
    await page.exposeFunction("__cspViolation", (detail) => { violations.push(detail); });
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (event) => window.__cspViolation(`${event.violatedDirective} ${event.blockedURI} ${event.sample}`));
    });
    let bankRequests = 0;
    await page.route("**/assets/data/challenge-bank.json*", (route) => { bankRequests++; return route.fulfill({ status: 500, contentType: "application/json", body: "{}" }); });
    const clean = watch(page, (text) => /status of 500/.test(text));
    const response = await page.goto(BASE + "/lab/challenge/", { waitUntil: "load" });
    assert.match(response.headers()["content-security-policy"] || "", /script-src 'self'/, "the challenge page was served without its CSP");
    const retry = page.getByRole("button", { name: "Try again" });
    await retry.waitFor();
    assert.equal(await page.getByRole("heading", { name: "The challenge could not load." }).count(), 1);
    assert.equal(await retry.getAttribute("onclick"), null, "the retry button still carries an inline handler");
    assert.equal(bankRequests, 1);
    const reloaded = page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame(), timeout: 5000 });
    await retry.click();
    await reloaded;
    await page.waitForLoadState("load");
    await page.getByRole("button", { name: "Try again" }).waitFor();
    assert.equal(await page.evaluate(() => performance.getEntriesByType("navigation")[0].type), "reload", "Try again did not reload the challenge page");
    assert.equal(bankRequests, 2, "the reload did not fetch the challenge bank again");
    assert.deepEqual(violations, [], "the challenge page raised a securitypolicyviolation");
    clean();
    await context.close();
  }

  {
    const page = await browser.newPage();
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    const [faint, ground] = await page.evaluate(() => {
      const held = getComputedStyle(document.documentElement), g = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const over = (name, base) => { g.clearRect(0, 0, 1, 1); if (base) { g.fillStyle = base; g.fillRect(0, 0, 1, 1); } g.fillStyle = held.getPropertyValue(name).trim(); g.fillRect(0, 0, 1, 1); return "#" + [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join(""); };
      const ground = over("--lx-void");
      return [over("--label-3", ground), ground];
    });
    assert(contrast(faint, ground) >= 4.5, `--label-3 contrast is ${contrast(faint, ground).toFixed(2)}`);
    await page.close();
  }

  {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      localStorage.setItem("iewt:progress", JSON.stringify({ ols: { done: [0, 1] } }));
      localStorage.setItem("iewt:gamify", JSON.stringify({ points: 15, streak: 1, last: "2026-07-13" }));
    });
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await waitForAcademy(page);

    assert.equal(await page.locator("#learningPaths .path-card").count(), 5, "learning paths did not render");
    assert.equal(await page.locator("#labGrid .model-card").count(), COURSE_TOPICS.length, "course catalogue did not render");
    const third = LESSONS.ols[2];
    assert.equal((await page.locator("#skySay").textContent()).trim(), "Next, lesson\u00a03.");
    assert.equal((await page.locator("#dashboardSummary").textContent()).trim(), `${third.estimatedMinutes} minutes. A right answer without a hint lights a star.`);
    assert.equal(await page.locator("#figLessons").textContent(), `2 of ${TOTAL}`);
    assert((await page.locator('#labGrid [data-course="ols"] .lb-meta').textContent()).includes(`2 of ${TOPICS.ols} lessons`), "the course's card did not count its lessons");
    assert((await page.locator('#labGrid [data-course="ols"] .model-card').getAttribute("href")).endsWith("#s2"), "the course's card did not target the first unfinished lesson");
    assert.match(await page.locator("#heroPrimaryCta").textContent(), /Continue OLS · lesson 3/);
    assert((await page.locator("#heroPrimaryCta").getAttribute("href")).endsWith("#s2"), "hero action did not personalize to the next lesson");
    assert.equal(await page.locator("#dashboardFocus li").count(), 3, "focus plan did not render three steps");
    assert.deepEqual(await page.locator("#dashboardFocus li a").evaluateAll((links) => links.map((link) => link.hash)), ["#s2", "#s3", "#s4"]);
    assert.match(await page.locator("#dailyReviewCount").textContent(), /Start your mastery map/);
    assert.equal(new URL(await page.locator("#dailyReviewCta").getAttribute("href"), BASE).pathname, "/lab/challenge/");
    assert(await page.evaluate(() => {
      const dashboard = document.querySelector("#academyDashboard");
      const account = document.querySelector("#account");
      const library = document.querySelector("#courseLibrary");
      const paths = document.querySelector("#learningPaths").closest("section");
      return !!(dashboard.compareDocumentPosition(account) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        !!(library.compareDocumentPosition(paths) & Node.DOCUMENT_POSITION_FOLLOWING);
    }), "learning-first DOM order drifted");

    await page.fill("#courseSearch", "binary outcomes");
    await page.waitForFunction(() => document.querySelector("#courseResults")?.textContent === "1 course");
    assert.equal((await page.locator("#labGrid .model-card h3").textContent()).trim(), "Logit and probit");

    await page.fill("#courseSearch", "");
    await page.selectOption("#levelFilter", "Advanced");
    const advanced = await page.evaluate(() => window.TOPIC_META.filter((topic) => topic.level === "Advanced").length);
    assert(advanced > 1, "the catalogue has no advanced courses");
    await page.waitForFunction((count) => document.querySelector("#courseResults")?.textContent === `${count} courses`, advanced);
    assert.equal(await page.locator('#labGrid .model-card [class="model-card__badge"]', { hasText: "Advanced" }).count(), advanced);

    await page.selectOption("#levelFilter", "all");
    await page.selectOption("#statusFilter", "in-progress");
    await page.waitForFunction(() => document.querySelector("#courseResults")?.textContent === "1 course");
    assert.equal(await page.locator('#labGrid .model-card[data-status="in-progress"] h3').textContent(), "Ordinary least squares");

    await page.fill("#courseSearch", "no-such-econometrics-method");
    await page.waitForFunction(() => document.querySelector("#courseResults")?.textContent === "0 courses");
    assert(await page.locator("#courseEmptyState").isVisible(), "empty search result was not announced visibly");
    const queuedItem = await page.evaluate(() => {
      const skill = window.SKILL_CATALOG[0];
      window.IEWTStorage.setSkillMastery({ [skill.id]: {
        level: 1, dueDay: "2026-07-15", attempts: 1, correct: 1,
        lastResult: true, lastAttemptId: "browser-due", updatedAt: Date.now(),
      } });
      document.dispatchEvent(new Event("iewt:synced"));
      return skill.id;
    });
    assert(queuedItem, "skill catalogue did not expose a deterministic first item");
    await page.waitForFunction(() => document.querySelector("#dailyReviewCta")?.dataset.due === "1");
    assert.equal((await page.locator("#dailyReviewCount").textContent()).trim(), "1 skill due now");
    clean();
    await context.close();
  }

  {
    const topBefore = async (route, width, script, selector) => {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      const page = await context.newPage();
      if (script) await page.route(`**/assets/js/${script}*`, (request) => request.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
      await page.goto(BASE + route, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const top = await page.evaluate((target) => document.querySelector(target).getBoundingClientRect().top, selector);
      await context.close();
      return top;
    };
    const topAfter = async (route, width, ready, selector) => {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      const page = await context.newPage();
      const clean = watch(page);
      await page.goto(BASE + route, { waitUntil: "load" });
      await page.waitForFunction(ready);
      await page.evaluate(() => document.fonts.ready);
      const top = await page.evaluate((target) => document.querySelector(target).getBoundingClientRect().top, selector);
      clean();
      await context.close();
      return top;
    };
    const academyReady = () => document.querySelector("#academyDashboard")?.getAttribute("aria-busy") === "false";
    for (const width of [320, 390, 1440]) {
      for (const place of ["#heroPrimaryCta", "#courseLibrary"]) {
        const held = await topBefore("/lab/", width, "lab-ui.js", place);
        const rendered = await topAfter("/lab/", width, academyReady, place);
        assert(Math.abs(rendered - held) <= 4, `the Lab's sky moved ${place} ${Math.round(rendered - held)} px when it rendered at ${width} px`);
      }
    }
    const reviewReady = () => document.querySelector("#reviewApp")?.getAttribute("aria-busy") === "false" && !document.querySelector("#reviewLive")?.hidden;
    const heldReview = await topBefore("/lab/review/", 390, "lab-review.js", "#reviewApp");
    const revealedReview = await topAfter("/lab/review/", 390, reviewReady, "#reviewApp");
    assert(Math.abs(revealedReview - heldReview) <= 4, `the Daily Review moved ${Math.round(revealedReview - heldReview)} px when it revealed at 390 px`);
    const challenge = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const challengePage = await challenge.newPage();
    await challengePage.goto(BASE + "/lab/challenge/", { waitUntil: "load" });
    await challengePage.locator(".review-form").waitFor();
    assert(await challengePage.locator(".q-live .review-question__course").isVisible(), "the challenge does not name the skill it asks about on a phone");
    assert((await challengePage.locator(".review-form .q-pic").boundingBox()).height >= 120, "the challenge lost its picture on a phone");
    assert(await challengePage.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, "the challenge overflows at 390px");
    await challenge.close();
  }

  {
    const reviewItems = [
      {
        id: "ols:review-test-01", courseId: "ols", courseTitle: "Ordinary Least Squares",
        courseSlug: "ordinary-least-squares", stageIndex: 0, type: "quiz",
        title: "Coefficient interpretation", prompt: "Which answer is correct?",
        choices: ["The first answer", "The second answer"], answer: 1,
        hint: "Look at the second answer.", explain: "A coefficient is interpreted holding included regressors fixed.",
      },
      {
        id: "ols:review-test-02", courseId: "ols", courseTitle: "Ordinary Least Squares",
        courseSlug: "ordinary-least-squares", stageIndex: 1, type: "truefalse",
        title: "Exogeneity", prompt: "Zero conditional mean is an exogeneity condition.", answer: true,
        explain: "It restricts the conditional expectation of the disturbance.",
      },
      {
        id: "ols:review-test-03", courseId: "ols", courseTitle: "Ordinary Least Squares",
        courseSlug: "ordinary-least-squares", stageIndex: 2, type: "multi",
        title: "Select the assumptions", prompt: "Select both requested conditions.",
        choices: ["Linearity", "Perfect collinearity", "Finite variance"], answers: [0, 2],
        explain: "Linearity and finite variance are compatible with the classical setup.",
      },
      {
        id: "ols:review-test-04", courseId: "ols", courseTitle: "Ordinary Least Squares",
        courseSlug: "ordinary-least-squares", stageIndex: 3, type: "numeric",
        title: "Compute the estimate", prompt: "Enter the value.", answer: 2.5, tol: 0.01,
        explain: "The requested estimate is 2.5.",
      },
      {
        id: "ols:review-test-05", courseId: "ols", courseTitle: "Ordinary Least Squares",
        courseSlug: "ordinary-least-squares", stageIndex: 4, type: "fillblank",
        title: "Complete the statement", prompt: "A mean-reverting series is often called ___.",
        accept: ["stationary"], explain: "Stationarity formalizes stable distributional behavior over time.",
      },
    ];
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await context.addInitScript(() => {
      localStorage.setItem("iewt:progress", JSON.stringify({ ols: { done: [0, 1, 2, 3, 4] } }));
      localStorage.setItem("iewt:gamify", JSON.stringify({ points: 80, streak: 0, last: null }));
    });
    const page = await context.newPage();
    const requested = [];
    page.on("request", (request) => requested.push(new URL(request.url()).pathname));
    await page.route("**/assets/data/review-bank.json*", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ schemaVersion: 2, items: reviewItems }),
    }));
    const clean = watch(page);
    await page.goto(BASE + "/lab/review/", { waitUntil: "load" });
    await page.waitForFunction(() => document.querySelector("#reviewQuestionTitle")?.textContent === "Coefficient interpretation");
    const pointsBeforeReview = await points(page);
    assert.equal(await page.locator("#reviewApp").getAttribute("aria-busy"), "false");
    assert.equal(await page.locator("#reviewProgress").getAttribute("max"), "5");
    assert(!requested.some((pathname) => pathname.includes("pyodide") || pathname.startsWith("/assets/data/courses/")), "daily review loaded the Python runtime or a course payload");

    await page.click("button:has-text('Hint')");
    await page.check("input[name='review-answer'][value='1']");
    await page.click("button:has-text('Check')");
    await page.waitForSelector(".review-feedback.is-correct");
    await page.click("button:has-text('Next question')");

    await page.check("input[name='review-answer'][value='true']");
    await page.click("button:has-text('Check')");
    await page.waitForSelector(".review-feedback.is-correct");
    await page.click("button:has-text('Next question')");

    await page.check("input[name='review-answer'][value='0']");
    await page.check("input[name='review-answer'][value='2']");
    await page.click("button:has-text('Check')");
    await page.waitForSelector(".review-feedback.is-correct");
    await page.click("button:has-text('Next question')");

    await page.fill("input[name='review-answer']", "2.5");
    await page.click("button:has-text('Check')");
    await page.waitForSelector(".review-feedback.is-correct");
    await page.click("button:has-text('Next question')");

    await page.fill("input[name='review-answer']", "stationary");
    await page.click("button:has-text('Check')");
    await page.waitForSelector(".review-feedback.is-correct");
    await page.click("button:has-text('See session summary')");
    await page.waitForSelector("#reviewSummaryTitle");

    const result = await page.evaluate(() => ({
      masteryCount: Object.keys(window.IEWTStorage.mastery()).length,
      outboxCount: window.IEWTStorage.masteryOutbox().length,
      gamify: window.Gamify.get(),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    assert.equal(result.masteryCount, 5);
    assert.equal(result.outboxCount, 5, "signed-out review attempts must remain queued for a later account sync");
    assert.equal(result.gamify.points, pointsBeforeReview, "daily review must not award course points");
    assert.equal(result.gamify.streak, 1, "a complete five-question session must count as daily activity");
    assert(result.overflow <= 1, `daily review overflowed the 390px viewport by ${result.overflow}px`);
    assert.match(await page.locator(".review-summary__stats").textContent(), /5\s*Concepts reviewed[\s\S]*4\s*First-try recall[\s\S]*1\s*Hints opened/);
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await waitForAcademy(page);
    await page.evaluate(() => {
      window.IEWTStorage.setProgress({ ols: { done: [0, 1, 2] } });
      window.IEWTStorage.setGamify({ points: 25, streak: 2, last: "2026-07-13" });
      window.IEWTStorage.setGuideWidth(61.4);
      document.dispatchEvent(new Event("iewt:synced"));
    });
    await page.waitForFunction((total) => document.querySelector("#figLessons")?.textContent === `3 of ${total}`, TOTAL);
    await page.click("#resetProgressBtn");
    assert(await page.locator("#resetDialog").evaluate((dialog) => dialog.open), "reset confirmation did not open");
    assert.match(await page.locator("#resetScope").textContent(), /Only progress on this device/);
    assert(await page.locator(".reset-cancel").evaluate((button) => button === document.activeElement), "safe cancel action did not receive initial focus");
    await page.click("#resetConfirm");
    await page.waitForFunction(() => !document.querySelector("#resetDialog").open);
    const state = await page.evaluate(() => ({
      progress: window.IEWTStorage.progress(),
      gamify: window.Gamify.get(),
      guideWidth: window.IEWTStorage.guideWidth(),
      owner: window.IEWTStorage.owner(),
      dashboardFocused: document.activeElement === document.querySelector("#academyTitle"),
    }));
    assert.deepEqual(state, {
      progress: {},
      gamify: { points: 0, streak: 0, last: null },
      guideWidth: 61.4,
      owner: null,
      dashboardFocused: true,
    });
    assert.match(await page.locator("#dashboardSummary").textContent(), /Begin with Foundations, lesson\s1/);
    assert.equal(await page.locator("#figLessons").textContent(), `0 of ${TOTAL}`);
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      localStorage.setItem("iewt:placement:v2:anonymous", JSON.stringify({
        version: 2,
        owner: "anonymous",
        value: {
          band: "applied", score: 9, total: 15,
          completedDay: "2026-07-15", recommendedTopic: "did",
        },
      }));
    });
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await waitForAcademy(page);
    assert.match(await page.locator("#heroPrimaryCta").textContent(), /Start DiD · lesson 1/);
    assert.equal(new URL(await page.locator("#heroPrimaryCta").getAttribute("href"), BASE).pathname, courseRoute("did"));
    assert.equal(await page.locator("#skyPlay").getAttribute("data-play"), "did");
    assert.match(await page.locator("#dashboardSummary").textContent(), /applied diagnostic result recommends DiD first/i);
    assert.equal((await page.locator(".lab-hero__diagnostic").textContent()).trim(), "Retake diagnostic");
    assert.deepEqual(await page.evaluate(() => window.IEWTStorage.progress()), {}, "placement seeded course completion");

    await page.reload({ waitUntil: "load" });
    await waitForAcademy(page);
    assert.match(await page.locator("#heroPrimaryCta").textContent(), /Start DiD · lesson 1/, "placement route did not survive reload");
    await page.click("#resetProgressBtn");
    assert.match(await page.locator("#resetDescription").textContent(), /placement/);
    await page.click("#resetConfirm");
    await page.waitForFunction(() => window.IEWTStorage.placement() === null && !document.querySelector("#resetDialog").open);
    assert.match(await page.locator("#heroPrimaryCta").textContent(), /Start Foundations · lesson 1/);
    assert.equal((await page.locator(".lab-hero__diagnostic").textContent()).trim(), "Find your level");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const calls = await mockSignedInAPI(page);
    const clean = watch(page);
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await page.waitForFunction(() => window.Auth?.status() === "ready" && window.Auth?.isSignedIn() && window.IEWTStorage.progress().ols?.done?.length === 2);
    assert.deepEqual(
      calls.filter((call) => call.method === "GET").map((call) => call.path),
      ["/api/v2/bootstrap"],
      "signed-in hydration must use one read request without the legacy waterfall",
    );
    await page.click("#resetProgressBtn");
    assert.match(await page.locator("#resetScope").textContent(), /synced account record and this device/);
    await page.click("#resetConfirm");
    await page.waitForFunction(() => !document.querySelector("#resetDialog").open && Object.keys(window.IEWTStorage.progress()).length === 0);
    const deletes = calls.filter((call) => call.path === "/api/progress" && call.method === "DELETE");
    assert.deepEqual(deletes, [{ path: "/api/progress", method: "DELETE", owner: "g_browser", generation: null }]);
    assert.equal(await page.evaluate(() => window.IEWTStorage.syncGeneration()), 1);
    assert.deepEqual(await page.evaluate(() => window.Gamify.get()), { points: 0, streak: 0, last: null });
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    let releaseDelete;
    const deleteGate = new Promise((resolve) => { releaseDelete = resolve; });
    const calls = await mockSignedInAPI(page, { deleteStatus: 503, deleteGate });
    const clean = watch(page, (value) => value.includes("503 (Service Unavailable)"));
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await page.waitForFunction(() => window.Auth?.status() === "ready" && window.IEWTStorage.progress().ols?.done?.length === 2);
    await page.click("#resetProgressBtn");
    await page.click("#resetConfirm");
    await page.waitForFunction(() => document.querySelector("#resetDialog")?.dataset.resetBusy === "true");
    assert.equal(await page.locator("#resetDialog").getAttribute("aria-busy"), "true");
    await page.keyboard.press("Escape");
    assert(await page.locator("#resetDialog").evaluate((dialog) => dialog.open), "Escape dismissed a reset while DELETE was pending");
    releaseDelete();
    await page.waitForFunction(() => document.querySelector("#resetStatus")?.classList.contains("reset-dialog__status--error"));
    assert(await page.locator("#resetDialog").evaluate((dialog) => dialog.open), "failed reset closed its confirmation dialog");
    assert.match(await page.locator("#resetStatus").textContent(), /Nothing was removed from this device/);
    assert.deepEqual(await page.evaluate(() => ({ progress: window.IEWTStorage.progress(), gamify: window.Gamify.get() })), {
      progress: { ols: { done: [0, 1] } },
      gamify: { points: 15, streak: 2, last: "2026-07-13" },
    });
    assert(await page.locator("#resetConfirm").isEnabled());
    assert(await page.locator(".reset-cancel").evaluate((button) => button === document.activeElement));
    assert.equal(await page.locator("#resetDialog").getAttribute("aria-busy"), "false");
    assert.equal(calls.filter((call) => call.path === "/api/progress" && call.method === "DELETE" && call.owner === "g_browser").length, 1);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#resetDialog").open);
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const calls = [];
    let generation = 0;
    let serverProgress = { ols: { done: [0, 1] } };
    let serverStats = { points: 15, streak: 2, last: "2026-07-13" };
    let releaseDelete, markDeleteStarted;
    const deleteGate = new Promise((resolve) => { releaseDelete = resolve; });
    const deleteStarted = new Promise((resolve) => { markDeleteStarted = resolve; });
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const method = request.method();
      calls.push({ path, method, generation: request.headers()["x-iewt-generation"] || null });
      const reply = (body, status = 200) => route.fulfill({
        status, contentType: "application/json", body: JSON.stringify(body),
      });
      if (path === "/api/v2/bootstrap") return reply({
        user: { id: "g_switch", name: "Switching Learner", email: "" },
        progress: serverProgress,
        stats: serverStats,
        mastery: {},
        stableProgress: generation === 0 ? { ols: { done: ["ols-line-01", "ols-line-02"] } } : {}, skillMastery: {},
        preferences: { activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 },
        projects: {},
        placement: null,
        generation,
      });
      if (path === "/api/me") return reply({ user: { id: "g_switch", name: "Switching Learner", email: "" } });
      if (path === "/api/progress" && method === "GET") return reply({ progress: serverProgress, generation });
      if (path === "/api/stats" && method === "GET") return reply({ stats: serverStats, generation });
      if (path === "/api/mastery" && method === "GET") return reply({ mastery: {}, generation });
      if (path === "/api/progress" && method === "DELETE") {
        markDeleteStarted();
        await deleteGate;
        generation = 1;
        serverProgress = {};
        serverStats = { points: 0, streak: 0, last: null };
        return reply({ ok: true, progress: serverProgress, stats: serverStats, mastery: {}, stableProgress: {}, skillMastery: {}, projects: {}, placement: null, generation });
      }
      if (path === "/api/v2/preferences" && method === "PUT") return reply({ ok: true, preferences: JSON.parse(request.postData() || "{}"), generation });
      if (method === "PUT") return reply({ ok: true, stats: serverStats, generation });
      return reply({ error: { code: "not_found" } }, 404);
    });
    const clean = watch(page);
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await page.waitForFunction(() => window.Auth?.status() === "ready" && window.IEWTStorage.progress().ols?.done?.length === 2);
    const initialPutCount = calls.filter((call) => call.method === "PUT").length;
    await page.click("#resetProgressBtn");
    await page.click("#resetConfirm");
    await deleteStarted;
    await page.evaluate(() => {
      const marker = window.IEWTStorage.KEYS.activeOwner;
      localStorage.setItem(marker, "user:g_other");
      window.dispatchEvent(new StorageEvent("storage", { key: marker, newValue: "user:g_other" }));
      window.IEWTStorage.setProgress({ ols: { done: [3] } });
      window.IEWTStorage.setGamify({ points: 15, streak: 1, last: "2026-07-14" });
    });
    await page.waitForFunction(() => window.Auth?.status() === "account-changed" && window.IEWTStorage.owner() === null);
    releaseDelete();
    await page.waitForFunction(() => !document.querySelector("#resetDialog").open);
    const switched = await page.evaluate(() => {
      const account = "user:g_switch";
      const suffix = encodeURIComponent(account);
      return {
        activeProgress: window.IEWTStorage.progress(),
        activeGamify: window.IEWTStorage.gamify(),
        capturedProgress: JSON.parse(localStorage.getItem(`iewt:progress:v2:${suffix}`)).value,
        capturedGamify: JSON.parse(localStorage.getItem(`iewt:gamify:v2:${suffix}`)).value,
        capturedGeneration: JSON.parse(localStorage.getItem(`iewt:sync:v2:${suffix}`)).generation,
        status: window.Auth.status(),
      };
    });
    assert.deepEqual(switched, {
      activeProgress: { ols: { done: [3] } },
      activeGamify: { points: 15, streak: 1, last: "2026-07-14" },
      capturedProgress: {},
      capturedGamify: { points: 0, streak: 0, last: null },
      capturedGeneration: 1,
      status: "account-changed",
    });

    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => window.Auth?.status() === "ready" && window.Auth?.user()?.id === "g_switch" &&
      window.IEWTStorage.syncGeneration() === 1 && Object.keys(window.IEWTStorage.progress()).length === 0);
    assert.deepEqual(calls.filter((call) => call.method === "PUT").slice(initialPutCount), [], "pre-reset state was reuploaded after returning sign-in");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    let signedIn = true;
    const logoutCalls = [];
    await page.route("**/api/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const signedInUser = signedIn ? { id: "g_signout", name: "Sign-out Learner", email: "" } : null;
      const body = path === "/api/v2/bootstrap" ? (signedInUser ? {
        user: signedInUser,
        progress: {},
        stats: { points: 0, streak: 0, last: null },
        mastery: {},
        stableProgress: {}, skillMastery: {},
        preferences: { activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 },
        projects: {},
        placement: null,
        generation: 0,
      } : { user: null })
        : path === "/api/me" ? { user: signedInUser }
        : path === "/api/progress" ? { progress: {}, generation: 0 }
          : path === "/api/stats" ? { stats: { points: 0, streak: 0, last: null }, generation: 0 }
            : path === "/api/mastery" ? { mastery: {}, generation: 0 }
              : path === "/api/placement" ? { placement: null, generation: 0 }
                : path === "/api/v2/preferences" ? { ok: true, preferences: JSON.parse(request.postData() || "{}"), generation: 0 }
                  : { error: { code: "not_found" } };
      return route.fulfill({ status: path.startsWith("/api/") ? 200 : 404, contentType: "application/json", body: JSON.stringify(body) });
    });
    await page.route("**/auth/logout", (route) => {
      const request = route.request();
      logoutCalls.push({ method: request.method(), owner: request.headers()["x-iewt-owner"] || null });
      signedIn = false;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    });
    const clean = watch(page);
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await page.waitForFunction(() => window.Auth?.status() === "ready" && window.Auth?.user()?.id === "g_signout");
    const navigated = page.waitForNavigation({ waitUntil: "load" });
    await page.click("#authBtn");
    await navigated;
    await page.waitForFunction(() => window.Auth?.status() === "ready" && !window.Auth?.isSignedIn() && window.IEWTStorage.owner() === null);
    assert.deepEqual(logoutCalls, [{ method: "POST", owner: "g_signout" }]);
    assert.equal(new URL(page.url()).pathname, "/lab/");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const requested = [];
    let releasePayload;
    const payloadGate = new Promise((resolve) => { releasePayload = resolve; });
    page.on("request", (request) => requested.push(new URL(request.url()).pathname));
    await page.route("**/assets/data/courses/ols/manifest.json*", async (route) => {
      await payloadGate;
      await route.continue();
    });
    const clean = watch(page);
    await page.goto(BASE + courseRoute("ols"), { waitUntil: "domcontentloaded" });
    await page.locator(".course-loading").waitFor();
    assert.equal(await page.locator("#course").getAttribute("aria-busy"), "true");
    releasePayload();
    await page.waitForFunction((said) => document.querySelector("#cPos")?.textContent.trim() === said, at("ols", 1));
    assert.equal(await page.locator("#course").getAttribute("aria-busy"), "false");
    assert.equal(requested.filter((path) => path === "/assets/data/courses/ols/manifest.json").length, 1, "course manifest was not fetched exactly once");
    assert.equal(requested.filter((path) => path === "/assets/data/courses/ols/ols-line.json").length, 1, "selected module payload was not fetched exactly once");
    assert(!requested.includes("/assets/data/courses/ols.json"), "course aggregate loaded despite a valid module manifest");
    assert(!requested.some((path) => /^\/(?:courses|scripts)\/|\/(?:maths|proof)\.json$/.test(path)), "course downloaded a file of the lessons' source");
    assert(!requested.some((path) => /^\/assets\/data\/courses\/(?!ols\/)/.test(path)), "course downloaded another topic payload");
    assert(!requested.some((path) => /^\/assets\/data\/courses\/ols\/(?!manifest\.json$|ols-line\.json$)/.test(path)), "course downloaded an unrelated module payload");
    const firstModule = await page.evaluate(() => ({
      version: document.documentElement.dataset.assetVersion,
      entries: performance.getEntriesByType("resource")
        .filter((entry) => new URL(entry.name).pathname === "/assets/data/courses/ols/ols-line.json")
        .map((entry) => ({ initiator: entry.initiatorType, search: new URL(entry.name).search })),
    }));
    assert.deepEqual(firstModule.entries, [{ initiator: "link", search: "?v=" + firstModule.version }], "first module was not served by the head preload");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    let releaseModule;
    const moduleGate = new Promise((resolve) => { releaseModule = resolve; });
    await page.route("**/assets/data/courses/ols/ols-line.json*", async (route) => {
      await moduleGate;
      await route.continue();
    });
    const clean = watch(page);
    await page.goto(BASE + courseRoute("ols"), { waitUntil: "domcontentloaded" });
    await page.locator("#cStage").waitFor({ state: "attached" });
    const skeleton = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        stage: document.querySelectorAll("#cStage > :not(.course-loading)").length,
        modules: document.querySelectorAll("#cNav .course-nav__mod").length,
        current: document.querySelector('#cNav .course-nav__mod[aria-current="step"]')?.dataset.mi ?? null,
        top: Math.round(document.querySelector(".course-main").getBoundingClientRect().top),
      };
    });
    releaseModule();
    await waitForCourse(page, at("ols", 1));
    const top = await page.evaluate(() => Math.round(document.querySelector(".course-main").getBoundingClientRect().top));
    assert.deepEqual(skeleton, { stage: 0, modules: COURSE_TOPICS.find(({ id }) => id === "ols").modules.length, current: "0", top }, "the module nav filled after the skeleton painted and pushed the first stage down");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    let releaseModule;
    const moduleGate = new Promise((resolve) => { releaseModule = resolve; });
    await page.route("**/assets/data/courses/ols/ols-math.json*", async (route) => {
      await moduleGate;
      await route.continue();
    });
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 4, "module-crossing"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 5));
    const crossing = await page.evaluate(() => new Promise((resolve) => {
      const stage = document.querySelector("#cStage");
      const left = stage.querySelector(".stage__kicker").textContent;
      const frames = [];
      const started = performance.now();
      document.querySelector("#cNext").click();
      const tick = () => {
        const elapsed = performance.now() - started;
        frames.push({ elapsed, old: stage.querySelector(".stage__kicker")?.textContent === left, opacity: Number(getComputedStyle(stage).opacity), status: document.querySelector("#cTurn")?.textContent });
        if (elapsed < 900) requestAnimationFrame(tick);
        else resolve({
          left,
          pos: document.querySelector("#cPos").textContent.trim(),
          reshown: Math.max(0, ...frames.filter((frame) => frame.old && frame.elapsed > 450).map((frame) => frame.opacity)),
          early: frames.filter((frame) => frame.elapsed < 600 && frame.status).length,
        });
      };
      requestAnimationFrame(tick);
    }));
    assert.equal(crossing.pos, at("ols", 5), "the next module resolved while it was held");
    assert(crossing.reshown < 0.05, `the stage just left faded back in to opacity ${crossing.reshown} while the next module loaded`);
    assert.equal(crossing.early, 0, "the loading status showed before the crossing had waited");
    await page.waitForFunction(() => document.querySelector("#cTurn")?.textContent === "Loading module…");
    const held = await page.evaluate(() => {
      const stage = document.querySelector("#cStage");
      const button = stage.querySelector("button");
      button.scrollIntoView({ block: "center", behavior: "instant" });
      const box = button.getBoundingClientRect();
      return {
        inert: stage.inert,
        busy: stage.getAttribute("aria-busy"),
        role: document.querySelector("#cTurn")?.getAttribute("role"),
        hittable: button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)),
      };
    });
    assert.deepEqual(held, { inert: true, busy: "true", role: "status", hittable: false }, "the stage just left stayed interactive and unannounced while the next module loaded");
    releaseModule();
    await waitForCourse(page, at("ols", 6));
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#cStage")).opacity === "1");
    assert.notEqual(await page.locator("#cStage .stage__kicker").textContent(), crossing.left);
    assert.deepEqual(await page.evaluate(() => ({
      inert: document.querySelector("#cStage").inert,
      busy: document.querySelector("#cStage").getAttribute("aria-busy"),
      status: document.querySelector("#cTurn")?.textContent,
    })), { inert: false, busy: null, status: "" }, "the stage stayed busy after the next module arrived");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    let releaseModule;
    const moduleGate = new Promise((resolve) => { releaseModule = resolve; });
    await page.route("**/assets/data/courses/ols/ols-math.json*", async (route) => {
      await moduleGate;
      await route.continue();
    });
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 4, "module-crossing-back"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 5));
    const left = await page.locator("#cStage .stage__kicker").textContent();
    await page.click("#cNext");
    await page.waitForTimeout(400);
    await page.click("#cPrev");
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#cStage")).opacity === "1");
    const reading = await page.evaluate(() => {
      const control = [...document.querySelectorAll("#cStage button, #cStage input, #cStage textarea, #cStage select")].find((node) => !node.disabled);
      control.dataset.reading = "1";
      control.focus();
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      return { focused: document.activeElement === control, y: Math.round(scrollY) };
    });
    assert(reading.focused && reading.y > 0, "the returned-to stage had no control to focus below the fold");
    await page.evaluate(() => {
      window.__stageOpacity = [];
      const stage = document.querySelector("#cStage");
      const tick = () => { window.__stageOpacity.push(Number(getComputedStyle(stage).opacity)); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const arrived = page.waitForResponse((response) => new URL(response.url()).pathname === "/assets/data/courses/ols/ols-math.json");
    releaseModule();
    await (await arrived).finished();
    await page.waitForTimeout(600);
    assert.deepEqual({
      pos: (await page.locator("#cPos").textContent()).trim(),
      kicker: await page.locator("#cStage .stage__kicker").textContent(),
      hash: new URL(page.url()).hash,
      dimmed: await page.evaluate(() => Math.min(...window.__stageOpacity) < 0.99),
      focused: await page.evaluate(() => document.activeElement?.dataset.reading === "1"),
      y: await page.evaluate(() => Math.round(scrollY)),
    }, { pos: at("ols", 5), kicker: left, hash: "#s4", dimmed: false, focused: true, y: reading.y }, "a module that arrived after the reader turned back replaced, re-faded, refocused or scrolled the stage they returned to");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.route("**/assets/data/courses/ols/ols-math.json*", (route) => route.abort());
    const clean = watch(page, (text) => text.includes("/assets/data/courses/ols/ols-math.json") || text === "Failed to load resource: net::ERR_FAILED");
    await page.goto(BASE + stageRoute("ols", 4, "module-crossing-failed"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 5));
    await page.click("#cNext");
    await page.waitForFunction(() => document.querySelector("#cStage").style.opacity === "1" && getComputedStyle(document.querySelector("#cStage")).opacity === "1");
    assert.equal((await page.locator("#cPos").textContent()).trim(), at("ols", 5), "a failed module crossing moved the reader");
    assert.equal(await page.locator("#cStage .stage__guide").count(), 1, "a failed module crossing left the stage empty");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    let releaseModule;
    const moduleGate = new Promise((resolve) => { releaseModule = resolve; });
    await page.route("**/assets/data/courses/ols/ols-math.json*", async (route) => {
      await moduleGate;
      await route.continue();
    });
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 4, "module-crossing-held-input"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 5));
    await page.click("#cNext");
    await page.waitForFunction(() => document.querySelector("#cTurn")?.textContent === "Loading module…");
    assert.equal(await page.evaluate(() => {
      document.dispatchEvent(new Event("iewt:synced"));
      return document.querySelector('#cNav .course-nav__mod[aria-current="step"]')?.dataset.mi ?? null;
    }), "0", "a synchronisation during a pending module crossing highlighted the module the reader had not reached");
    await page.click("#cNext");
    await page.keyboard.press("Alt+ArrowRight");
    await page.waitForTimeout(300);
    releaseModule();
    await page.waitForFunction((said) => {
      const stage = document.querySelector("#cStage");
      return !stage.inert && getComputedStyle(stage).opacity === "1" && document.querySelector("#cPos").textContent.trim() !== said;
    }, at("ols", 5));
    assert.deepEqual(await page.evaluate(() => ({
      pos: document.querySelector("#cPos").textContent.trim(),
      hash: location.hash,
      progress: window.IEWTStorage.progress(),
    })), { pos: at("ols", 6), hash: "#s5", progress: {} }, "Next or Alt+ArrowRight during a pending module crossing skipped or completed the stage the reader had not seen");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    let fail = true;
    await page.route("**/assets/data/courses/ols/ols-math.json*", (route) => fail ? route.abort() : route.continue());
    const clean = watch(page, (text) => text.includes("/assets/data/courses/ols/ols-math.json") || text === "Failed to load resource: net::ERR_FAILED");
    await page.goto(BASE + stageRoute("ols", 4, "module-crossing-retry"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 5));
    const next = (await page.locator("#cNext").textContent()).trim();
    await page.evaluate(() => {
      const control = document.querySelector("#cStage button:not([disabled])");
      control.dataset.reading = "1";
      control.focus();
    });
    await page.keyboard.press("Alt+ArrowRight");
    await page.waitForFunction(() => document.querySelector(".toast")?.textContent.includes("could not load"));
    await page.waitForFunction(() => !document.querySelector("#cStage").inert && getComputedStyle(document.querySelector("#cStage")).opacity === "1");
    assert.deepEqual(await page.evaluate(() => ({
      pos: document.querySelector("#cPos").textContent.trim(),
      hash: location.hash,
      next: document.querySelector("#cNext").textContent.trim(),
      focused: document.activeElement?.dataset.reading === "1",
    })), { pos: at("ols", 5), hash: "#s4", next, focused: true }, "a failed module crossing left the URL on the stage that never showed or dropped the reader's focus");
    fail = false;
    await page.click("#cNext");
    await page.waitForFunction((said) => {
      const stage = document.querySelector("#cStage");
      return !stage.inert && getComputedStyle(stage).opacity === "1" && document.querySelector("#cPos").textContent.trim() !== said;
    }, at("ols", 5));
    assert.deepEqual(await page.evaluate(() => ({
      pos: document.querySelector("#cPos").textContent.trim(),
      hash: location.hash,
      progress: window.IEWTStorage.progress(),
    })), { pos: at("ols", 6), hash: "#s5", progress: {} }, "retrying after a failed module crossing landed past the stage that never showed");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    let releaseModule;
    const moduleGate = new Promise((resolve) => { releaseModule = resolve; });
    await page.route("**/assets/data/courses/ols/ols-line.json*", async (route) => {
      await moduleGate;
      await route.continue();
    });
    const clean = watch(page);
    await page.goto(BASE + courseRoute("ols"), { waitUntil: "domcontentloaded" });
    await page.locator("#cNav .course-nav__mod").nth(2).waitFor();
    await page.click("#cNext");
    await page.locator("#cNav .course-nav__mod").nth(2).click();
    await page.keyboard.press("Alt+ArrowRight");
    await page.waitForTimeout(400);
    releaseModule();
    await waitForCourse(page);
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#cStage")).opacity === "1");
    await page.waitForTimeout(400);
    assert.deepEqual(await page.evaluate(() => ({
      pos: document.querySelector("#cPos").textContent.trim(),
      hash: location.hash,
      progress: window.IEWTStorage.progress(),
    })), { pos: at("ols", 1), hash: "", progress: {} }, "a control pressed before the first stage painted moved or completed the course");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const clean = watch(page);
    const prefetched = page.waitForResponse((response) => new URL(response.url()).pathname === "/assets/data/courses/ols/ols-math.json");
    await page.goto(BASE + stageRoute("ols", 4, "module-rapid-next"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 5));
    await (await prefetched).finished();
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      const next = document.querySelector("#cNext");
      next.click();
      next.click();
    });
    await page.waitForFunction((said) => {
      const stage = document.querySelector("#cStage");
      return !stage.inert && getComputedStyle(stage).opacity === "1" && document.querySelector("#cPos").textContent.trim() === said;
    }, at("ols", 7));
    assert.deepEqual(await page.evaluate(() => window.IEWTStorage.progress()), {}, "a rapid second Next completed a reading the reader never saw");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => {
      window.__shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__shift += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const page = await context.newPage();
    let releaseModule;
    const moduleGate = new Promise((resolve) => { releaseModule = resolve; });
    await page.route("**/assets/data/courses/ols/manifest.json*", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.continue();
    });
    await page.route("**/assets/data/courses/ols/ols-line.json*", async (route) => {
      await moduleGate;
      await route.continue();
    });
    const clean = watch(page);
    await page.goto(BASE + courseRoute("ols"), { waitUntil: "domcontentloaded" });
    await page.locator("#cNav .course-nav__mod").nth(3).waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    releaseModule();
    await waitForCourse(page, at("ols", 1));
    await page.waitForTimeout(600);
    const shift = await page.evaluate(() => window.__shift);
    assert(shift < 0.05, `the course page shifted ${shift.toFixed(3)} while the first stage loaded on a 390 px viewport`);
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.clock.install();
    let releaseModule;
    const moduleGate = new Promise((resolve) => { releaseModule = resolve; });
    await page.route("**/assets/data/courses/ols/ols-math.json*", async (route) => {
      await moduleGate;
      await route.continue().catch(() => {});
    });
    const clean = watch(page, (text) => text.includes("/assets/data/courses/ols/ols-math.json"));
    await page.goto(BASE + stageRoute("ols", 4, "module-crossing-stalled"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 5));
    const left = await page.locator("#cStage .stage__kicker").textContent();
    await page.click("#cNext");
    await page.waitForFunction(() => document.querySelector("#cTurn")?.textContent === "Loading module…");
    await page.clock.fastForward(15000);
    await page.waitForFunction(() => !document.querySelector("#cStage").inert && getComputedStyle(document.querySelector("#cStage")).opacity === "1");
    assert.deepEqual(await page.evaluate(() => ({
      pos: document.querySelector("#cPos").textContent.trim(),
      kicker: document.querySelector("#cStage .stage__kicker").textContent,
      busy: document.querySelector("#cStage").getAttribute("aria-busy"),
      status: document.querySelector("#cTurn")?.textContent,
      toast: document.querySelector(".toast")?.textContent,
    })), { pos: at("ols", 5), kicker: left, busy: null, status: "", toast: "This module could not load. Your progress is safe." }, "a stalled module request never gave the reader their stage back");
    releaseModule();
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    await context.addInitScript(() => { delete AbortSignal.timeout; });
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 4, "module-no-timeout"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 5));
    await page.click("#cNext");
    await waitForCourse(page, at("ols", 6));
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.route("**/assets/data/courses/ols/ols-line.json*", (route) => route.abort());
    const clean = watch(page, (text) => text.includes("/assets/data/courses/ols/ols-line.json") || text === "Failed to load resource: net::ERR_FAILED");
    await page.goto(BASE + courseRoute("ols"), { waitUntil: "load" });
    await page.locator("#courseRetry").waitFor();
    assert.equal(await page.locator("#course h1").textContent(), "The course could not load");
    assert.equal(await page.locator("#course").getAttribute("aria-busy"), "false");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const requested = [];
    page.on("request", (request) => requested.push(new URL(request.url()).pathname));
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 3, "module-prefetch"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 4));
    await page.waitForTimeout(1600);
    assert(!requested.includes("/assets/data/courses/ols/ols-math.json"), "a stage inside a module prefetched the next module");
    const prefetch = page.waitForRequest((request) => new URL(request.url()).pathname === "/assets/data/courses/ols/ols-math.json", { timeout: 5000 });
    await page.click("#cNext");
    await waitForCourse(page, at("ols", 5));
    await (await prefetch).response();
    await page.click("#cNext");
    await waitForCourse(page, at("ols", 6));
    assert.equal(requested.filter((path) => path === "/assets/data/courses/ols/ols-math.json").length, 1, "the module crossing refetched the prefetched module");
    assert(!requested.some((path) => /^\/assets\/data\/courses\/ols\/ols-(inference|assumptions)\.json$/.test(path)), "the last stage of a module prefetched more than the next module");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 0, "read-completion"), { waitUntil: "load" });
    await page.waitForFunction((said) => document.querySelector("#cPos")?.textContent.trim() === said, at("ols", 1));
    assert.deepEqual(await page.evaluate(() => window.IEWTStorage.progress()), {}, "displaying a reading auto-completed it");
    assert.match((await page.locator("#cNext").textContent()).trim(), /^Complete & next/);

    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(80);
    assert.equal((await page.locator("#cPos").textContent()).trim(), at("ols", 1), "bare ArrowRight navigated stages");
    await page.keyboard.press("Alt+ArrowRight");
    await page.waitForFunction((said) => document.querySelector("#cPos")?.textContent.trim() === said, at("ols", 2));
    assert.deepEqual(await page.evaluate(() => window.IEWTStorage.progress()), {}, "keyboard navigation completed a reading");
    await page.keyboard.press("Alt+ArrowLeft");
    await page.waitForFunction((said) => document.querySelector("#cPos")?.textContent.trim() === said, at("ols", 1));

    await page.click("#cNext");
    await page.waitForFunction((said) => document.querySelector("#cPos")?.textContent.trim() === said, at("ols", 2));
    assert.deepEqual(await page.evaluate(() => window.IEWTStorage.progress()), { ols: { done: [0] } });
    assert.deepEqual(await page.locator("#cProgress").evaluate((node) => ({
      role: node.getAttribute("role"),
      min: node.getAttribute("aria-valuemin"),
      max: node.getAttribute("aria-valuemax"),
      now: node.getAttribute("aria-valuenow"),
      label: node.getAttribute("aria-label"),
    })), { role: "progressbar", min: "0", max: "100", now: String(Math.round(100 / TOPICS.ols)), label: "Course completion" });
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 4, "quiz-semantics"), { waitUntil: "load" });
    await page.locator(".quiz__fieldset").waitFor();
    assert.equal(await page.locator(".quiz__fieldset").count(), 1);
    assert((await page.locator(".quiz__fieldset legend").textContent()).trim().length > 0, "quiz answer group has no legend");
    assert.equal(await page.locator('.quiz__fieldset input[type="radio"]').count(), 2);
    assert.equal(await page.locator('.quiz__fieldset input[type="radio"]').first().getAttribute("name"), await page.locator('.quiz__fieldset input[type="radio"]').last().getAttribute("name"));
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const rooms = await page.evaluate(() => [...document.querySelectorAll(".pill a")].map((link) => [link.textContent.trim(), link.getAttribute("aria-current"), link.getBoundingClientRect().height >= 32]));
    assert.deepEqual(rooms, [["Home", null, true], ["Lab", "page", true], ["Flows", null, true], ["Articles", null, true]], `rooms of the bar: ${JSON.stringify(rooms)}`);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await page.goto(BASE + stageRoute("ols", 1, "touch-code"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 2));
    const editor = await page.evaluate(() => {
      const input = getComputedStyle(document.querySelector(".cell__editor"));
      const overlay = getComputedStyle(document.querySelector(".cell__hl"));
      return { font: parseFloat(input.fontSize), match: input.fontSize === overlay.fontSize && input.lineHeight === overlay.lineHeight, wrap: input.whiteSpace };
    });
    assert(editor.font >= 16 && editor.match && editor.wrap === "pre-wrap", `mobile editor: ${JSON.stringify(editor)}`);

    for (const selector of ["#cPrev", "#cNext", ".course-nav__mod", ".cell__run", ".cell__reset"]) {
      const box = await page.locator(selector).first().boundingBox();
      assert(box && box.width >= 44 && box.height >= 44, `${selector} is ${box?.width}×${box?.height}`);
    }
    await page.goto(BASE + stageRoute("ols", 2, "touch-range"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 3));
    const range = await page.locator(".control__range").first().boundingBox();
    assert(range && range.width >= 44 && range.height >= 44, `range input is ${range?.width}×${range?.height}`);
    await page.goto(BASE + stageRoute("ols", 4, "touch-choice"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 5));
    const choice = await page.locator(".quiz__choice").first().boundingBox();
    assert(choice && choice.width >= 44 && choice.height >= 44, `quiz choice is ${choice?.width}×${choice?.height}`);
    await page.goto(BASE + stageRoute("ols", 13, "touch-numeric"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 14));
    const numeric = await page.locator(".q-num").boundingBox();
    assert(numeric && numeric.width >= 44 && numeric.height >= 44, `numeric input is ${numeric?.width}×${numeric?.height}`);
    await page.goto(BASE + stageRoute("iv2sls", 20, "touch-blank"), { waitUntil: "load" });
    await waitForCourse(page, at("iv2sls", 21));
    const blank = await page.locator(".q-blank").boundingBox();
    assert(blank && blank.width >= 44 && blank.height >= 44, `blank input is ${blank?.width}×${blank?.height}`);
    await context.close();

    const wideTouch = await browser.newContext({ viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const widePage = await wideTouch.newPage();
    await widePage.goto(BASE + stageRoute("ols", 1, "touch-splitter"), { waitUntil: "load" });
    await waitForCourse(widePage, at("ols", 2));
    const splitter = await widePage.locator(".stage__handle").boundingBox();
    assert(splitter && splitter.width >= 44 && splitter.height >= 44, `splitter is ${splitter?.width}×${splitter?.height}`);
    await wideTouch.close();
  }

  {
    const page = await browser.newPage();
    await page.goto(BASE + courseRoute("ols"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 1));
    assert.equal((await page.locator("#cPos").textContent()).trim(), at("ols", 1));
    assert.equal(await page.locator('.course-nav__mod[aria-current="step"]').count(), 1);
    await page.click("#cNext"); await page.click("#cNext"); await page.click("#cNext");
    await page.waitForFunction((said) => document.querySelector("#cPos").textContent.trim() === said, at("ols", 4));
    assert.equal(await page.locator('.course-nav__mod[aria-current="step"]').count(), 1);
    await page.locator(".course-nav__mod").nth(1).click();
    await page.waitForFunction(() => document.querySelectorAll(".course-nav__mod")[1]?.getAttribute("aria-current") === "step");
    assert.equal(await page.locator('.course-nav__mod[aria-current="step"]').count(), 1);
    assert(await page.locator('.course-nav__mod[aria-current="step"]').evaluate((node) => node === document.querySelectorAll(".course-nav__mod")[1]));
    await page.close();
  }

  {
    const course = JSON.parse(readFileSync(new URL("../assets/data/courses/ols.json", import.meta.url), "utf8"));
    const stage = course.modules.flatMap((module) => module.stages)[3];
    const skillId = stage.skillIds[0];
    assert.equal(stage.id, "ols-line-04");
    assert.equal(stage.variantId, "ols-line-04-core");
    const signedIn = async (id) => {
      const context = await browser.newContext();
      await context.addCookies([{ name: "session", value: await signSession({ sub: id, email: id + "@example.com", name: id, exp: Date.now() + 3600 * 1000 }, SESSION_SECRET), url: BASE }]);
      return context;
    };
    const skillState = (page) => page.evaluate((id) => ({ record: window.IEWTStorage.skillMastery()[id] || null, outbox: window.IEWTStorage.skillOutbox().length }), skillId);

    const context = await signedIn("g_skill_e2e");
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 3), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 4));
    await page.waitForFunction(() => window.Auth.status() === "ready" && !!window.Auth.user());
    await page.check(`input[value="${stage.answer}"]`);
    await page.click(".quiz__check");
    await page.waitForSelector(".quiz__feedback.ok");
    await page.waitForFunction(() => window.IEWTStorage.skillOutbox().length === 0);
    const dump = await server.d1("SELECT item_id, skill_id FROM skill_attempts WHERE user_id = 'g_skill_e2e'");
    assert(dump.includes("ols:ols-line-04") && !dump.includes("ols-line-04-core"), "a graded course answer reached D1 under its course:stage id");
    await page.reload({ waitUntil: "load" });
    await waitForCourse(page, at("ols", 4));
    await page.waitForFunction(() => window.Auth.status() === "ready" && !!window.Auth.user());
    const stored = await server.d1("SELECT skill_id || '=' || attempts || '/' || correct AS kv FROM skill_mastery WHERE user_id = 'g_skill_e2e'");
    assert(stored.includes(skillId + "=1/1"), "the server holds the skill record the answer made");
    await page.waitForFunction((id) => !!window.IEWTStorage.skillMastery()[id], skillId);
    const after = await skillState(page);
    assert(after.record && after.record.correct >= 1 && after.record.lastResult === true, `the skill record survives the reload: ${JSON.stringify(after)}`);
    assert.equal(after.outbox, 0, "and the outbox is empty");
    clean();
    await context.close();

    const seeded = await signedIn("g_skill_seed");
    const owner = encodeURIComponent("user:g_skill_seed");
    await seeded.addInitScript(({ owner, skillId }) => {
      if (localStorage.getItem("seeded")) return;
      localStorage.setItem("seeded", "1");
      localStorage.setItem("iewt:skill-outbox:v3:" + owner, JSON.stringify({ version: 3, owner: "user:g_skill_seed", value: [
        { attemptId: "queued-variant-1", skillId, itemId: "ols-line-04-core", correct: true, hinted: false, day: "2026-10-09" },
      ] }));
    }, { owner, skillId });
    const seedPage = await seeded.newPage();
    const seedClean = watch(seedPage);
    await seedPage.goto(BASE + "/lab/", { waitUntil: "load" });
    await seedPage.waitForFunction(() => window.Auth.status() === "ready" && !!window.Auth.user());
    await seedPage.waitForFunction(() => window.IEWTStorage.skillOutbox().length === 0, null, { timeout: 15000 });
    const seededDump = await server.d1("SELECT item_id FROM skill_attempts WHERE attempt_id = 'queued-variant-1'");
    assert(seededDump.includes("ols:ols-line-04"), "a queued event that carries a variant id is flushed and accepted, stored as its course:stage id");
    seedClean();
    await seeded.close();
  }

  {
    const page = await browser.newPage();
    await page.goto(BASE + stageRoute("ols", 13), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 14));
    await page.fill(".q-num", "36");
    const state = await page.evaluate(() => {
      const input = document.querySelector(".q-num");
      window.IEWTStorage.setProgress({ ols: { done: [0] } });
      document.dispatchEvent(new Event("iewt:synced"));
      return {
        sameInput: input === document.querySelector(".q-num"),
        answer: document.querySelector(".q-num").value,
        progress: document.querySelector("#cBar").style.width,
      };
    });
    assert.deepEqual(state, { sameInput: true, answer: "36", progress: `${Math.round(100 / TOPICS.ols)}%` });
    await page.close();
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const clean = watch(page);
    for (const [topic, count] of Object.entries(TOPICS)) {
      for (let index = 0; index < count; index++) {
        await page.goto(BASE + stageRoute(topic, index), { waitUntil: "load" });
        await waitForCourse(page, `${index + 1} / ${count}`);
        await page.evaluate(() => document.fonts && document.fonts.ready);
        const levels = await page.evaluate(() => [...document.querySelectorAll("h1,h2,h3,h4")].map((heading) => Number(heading.tagName[1])));
        assert(levels.length >= 2, `${topic}#s${index}: missing headings`);
        for (let i = 1; i < levels.length; i++) assert(levels[i] - levels[i - 1] <= 1, `${topic}#s${index}: heading skip ${levels.join("→")}`);
      }
    }
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(() => localStorage.setItem("iewt:splitW", "61.4"));
    const page = await context.newPage();
    await page.goto(BASE + stageRoute("ols", 1), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 2));
    const migrated = await page.evaluate(() => ({
      width: document.querySelector(".stage__split").style.getPropertyValue("--guideW"),
      current: localStorage.getItem("iewt:guideW"), legacy: localStorage.getItem("iewt:splitW"),
      role: document.querySelector(".stage__handle").getAttribute("role"),
    }));
    assert.deepEqual(migrated, { width: "61.4%", current: "61.4", legacy: null, role: "separator" });
    const position = (await page.locator("#cPos").textContent()).trim();
    await page.locator(".stage__handle").focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.locator(".stage__handle").getAttribute("aria-valuenow"), "64");
    await page.keyboard.press("End");
    assert.equal(await page.locator(".stage__handle").getAttribute("aria-valuenow"), "72");
    assert.equal((await page.locator("#cPos").textContent()).trim(), position);
    await page.reload({ waitUntil: "load" });
    await waitForCourse(page, at("ols", 2));
    assert.equal(await page.locator(".stage__handle").getAttribute("aria-valuenow"), "72");
    await context.close();
  }

  {
    const blocked = await browser.newContext();
    await blocked.addInitScript(() => {
      Storage.prototype.getItem = () => { throw new DOMException("blocked", "SecurityError"); };
      Storage.prototype.setItem = () => { throw new DOMException("blocked", "SecurityError"); };
      Storage.prototype.removeItem = () => { throw new DOMException("blocked", "SecurityError"); };
    });
    const page = await blocked.newPage();
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 1), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 2));
    assert.equal((await page.locator("#cPos").textContent()).trim(), at("ols", 2));
    assert(await page.locator(".cell__editor").isVisible());
    clean();
    await blocked.close();

    const malformed = await browser.newContext();
    await malformed.addInitScript(() => {
      localStorage.setItem("iewt:progress", "5");
      localStorage.setItem("iewt:gamify", "5");
    });
    const malformedPage = await malformed.newPage();
    await malformedPage.goto(BASE + courseRoute("ols"), { waitUntil: "load" });
    await waitForCourse(malformedPage, at("ols", 1));
    const repaired = await malformedPage.evaluate(() => ({ progress: JSON.parse(localStorage.getItem("iewt:progress")), gamify: JSON.parse(localStorage.getItem("iewt:gamify")) }));
    assert.equal(typeof repaired.progress, "object");
    assert.deepEqual(Object.keys(repaired.gamify).sort(), ["last", "points", "streak"]);
    await malformed.close();

    const quota = await browser.newContext();
    await quota.addInitScript(() => {
      localStorage.setItem("iewt:progress", JSON.stringify({ ols: { done: [] } }));
      localStorage.setItem("iewt:gamify", JSON.stringify({ points: 0, streak: 0, last: null }));
      Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    });
    const quotaPage = await quota.newPage();
    await quotaPage.goto(BASE + stageRoute("ols", 4), { waitUntil: "load" });
    await waitForCourse(quotaPage, at("ols", 5));
    await quotaPage.check(`input[value="${LESSONS.ols[4].answer}"]`);
    await quotaPage.click(".quiz__check");
    const quotaState = await quotaPage.evaluate(() => ({
      done: window.IEWTStorage.progress().ols.done,
      points: window.Gamify.get().points,
      persisted: JSON.parse(localStorage.getItem("iewt:progress")).ols.done,
    }));
    assert.deepEqual(quotaState, { done: [4], points: 10, persisted: [] }, "write-only storage failure restored stale state");
    await quota.close();

    const legacyScore = await browser.newContext();
    await legacyScore.addInitScript(() => {
      localStorage.setItem("iewt:progress", JSON.stringify({ ols: { done: [13] } }));
      localStorage.setItem("iewt:gamify", JSON.stringify({ points: 5, streak: 0, last: null }));
    });
    const scorePage = await legacyScore.newPage();
    await scorePage.goto(BASE + "/lab/", { waitUntil: "load" });
    assert.equal(await points(scorePage), 20, "legacy under-count was not reconciled from progress");
    const correctedHigh = await scorePage.evaluate(() => {
      window.IEWTStorage.setGamify({ points: 9999, streak: 0, last: null });
      return window.Gamify.get().points;
    });
    assert.equal(correctedHigh, 20, "stale high local points were not reconciled from progress");
    await legacyScore.close();
  }

  {
    const context = await browser.newContext();
    await context.addInitScript(() => { window.loadPyodide = () => new Promise(() => {}); });
    const page = await context.newPage();
    const clean = watch(page, (value) => value.includes("cdn.jsdelivr.net"));
    await page.goto(BASE + stageRoute("ols", 1), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 2));
    await page.click(".cell__run");
    const boot = page.locator("#labBoot.show");
    await boot.waitFor();
    assert.equal(await boot.getAttribute("role"), "status");
    assert((await boot.textContent()).trim().length > 0, "boot status text missing");
    assert.equal((await boot.textContent()).trim(), "Loading Python · NumPy · pandas · SciPy · statsmodels · Matplotlib…", "boot status does not name the packages being loaded");
    await page.goto(BASE + stageRoute("ols", 2), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 3));
    const launch = page.locator(".cell--interactive .cell__run");
    await launch.click();
    await page.waitForFunction(() => document.querySelector(".cell--interactive .cell__run")?.textContent === "Running…");
    assert.equal(await launch.getAttribute("aria-busy"), "true", "Launch shows no busy state while Python loads");
    assert(await launch.isDisabled(), "Launch stays clickable while Python loads");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await context.addInitScript(() => {
      window.__pythonBoots = []; window.__pythonPackageLoads = []; window.__pythonRuns = [];
      window.loadPyodide = async (config = {}) => {
        const loadedPackages = {};
        for (const name of config.packages || []) loadedPackages[name] = "default channel";
        window.__pythonBoots.push(Array.from(config.packages || []));
        const ran = (fragment) => window.__pythonRuns.some((code) => code.includes(fragment));
        return {
          loadedPackages,
          loadPackage: async (names) => { const list = Array.from([].concat(names)); window.__pythonPackageLoads.push(list); for (const name of list) loadedPackages[name] = "default channel"; },
          setStdout: () => {}, setStderr: () => {},
          pyimport: (name) => {
            if (name !== "pyodide.code") throw new Error("No module named '" + name + "'");
            return {
              find_imports: (code) => {
                const found = [];
                for (const line of code.replace(/\\\n/g, " ").split("\n")) {
                  const m = line.match(/^\s*import\s+(.+)$/);
                  if (m) for (const part of m[1].split(",")) found.push(part.trim().split(/[\s.]/)[0]);
                }
                return { toJs: () => found, destroy: () => {} };
              },
              destroy: () => {},
            };
          },
          runPythonAsync: async (code) => {
            window.__pythonRuns.push(code);
            if (code === "_grab_figs()") return { toJs: () => [], destroy: () => {} };
            const fail = (text) => { throw new Error("Traceback (most recent call last):\n  File \"<exec>\", line 1, in <module>\n" + text + "\n"); };
            if (code.includes("scipy.stats as st") && !loadedPackages.scipy) fail("ModuleNotFoundError: No module named 'scipy'");
            if (code.includes("statsmodels.api as sm") && !loadedPackages.statsmodels) fail("ModuleNotFoundError: No module named 'statsmodels'");
            if (code.includes("value = pd") && !ran("import pandas as pd")) fail("NameError: name 'pd' is not defined");
            if (code.includes(".plot()") && !loadedPackages.matplotlib) fail('ImportError: matplotlib is required for plotting when the default backend "matplotlib" is selected.');
            if (code.includes("rank_corr()") && !loadedPackages.scipy) fail("ImportError: Missing optional dependency 'scipy'.  Use pip or conda to install scipy.");
            if (code.includes("import sklearn")) fail("ModuleNotFoundError: No module named 'sklearn'");
            if (code.includes("stubborn()")) fail("ModuleNotFoundError: No module named 'patsy'");
            return undefined;
          },
        };
      };
    });
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + stageRoute("ols", 1, "lazy-statsmodels"), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 2));
    await page.locator(".stage__work .cell__run").click();
    await page.waitForFunction(() => { const b = document.querySelector(".stage__work .cell__run"); return !b.disabled && b.textContent.includes("Run") && !b.textContent.includes("Running"); });
    assert.deepEqual(packages(LESSONS.ols[1].code), ["numpy", "pandas", "scipy", "statsmodels", "matplotlib"], "ols-line-02 stays a lesson that estimates with statsmodels and draws: this suite proves the full boot with it");
    assert.deepEqual(await page.evaluate(() => window.__pythonBoots), [["numpy", "pandas", "scipy", "statsmodels", "matplotlib"]], "a statsmodels stage did not resolve its whole package set at boot");
    assert.deepEqual(await page.evaluate(() => window.__pythonPackageLoads), [], "a statsmodels stage loaded packages in a second round");
    assert.equal(await page.evaluate(() => window.__pythonRuns.at(-1)), "_grab_figs()", "the statsmodels stage did not capture its figures");

    await page.goto(BASE + stageRoute("foundations", 2, "lazy-retry"), { waitUntil: "load" });
    await waitForCourse(page, at("foundations", 3));
    const cell = page.locator(".stage__work .cell");
    const runEdited = async (code) => {
      await cell.locator(".cell__editor").fill(code);
      const before = await page.evaluate(() => window.__pythonRuns.length);
      await cell.locator(".cell__run").click();
      await page.waitForFunction(() => { const b = document.querySelector(".stage__work .cell__run"); return !b.disabled && !b.textContent.includes("Running"); });
      return {
        runs: await page.evaluate((from) => window.__pythonRuns.slice(from), before),
        error: await page.locator(".cell__out .err").count() ? await page.locator(".cell__out .err").textContent() : null,
      };
    };
    const count = (runs, code) => runs.filter((ran) => ran === code).length;

    let result = await runEdited("value = pd");
    assert.deepEqual(await page.evaluate(() => window.__pythonBoots), [["numpy"]], "a run without imports booted more than NumPy");
    assert.equal(result.error, null, "a bare pd reference was not retried after loading pandas");
    assert.equal(count(result.runs, "value = pd"), 2, "a NameError for a PREAMBLE global did not retry exactly once");
    assert.deepEqual(await page.evaluate(() => window.__pythonPackageLoads), [["pandas"]], "pandas was not loaded for the retry");

    result = await runEdited("s = pd.Series([1.0, 2.0])\ns.plot()");
    assert.equal(result.error, null, "an indirect Matplotlib use was not retried");
    assert.equal(count(result.runs, "s = pd.Series([1.0, 2.0])\ns.plot()"), 2, "the plotting retry did not run exactly twice");
    assert(result.runs.findIndex((code) => code.includes('matplotlib.use("AGG")')) > 0, "the Matplotlib theme was not applied before the retry");
    assert.equal(result.runs.at(-1), "_grab_figs()", "the retried plot was not captured");

    result = await runEdited("rank_corr()");
    assert.equal(result.error, null, "a missing optional dependency was not loaded and retried");
    assert.equal(count(result.runs, "rank_corr()"), 2);

    result = await runEdited("import sklearn");
    assert.match(result.error || "", /No module named 'sklearn'/, "an unknown module error was hidden");
    assert.equal(count(result.runs, "import sklearn"), 1, "an unknown module was retried");

    result = await runEdited("stubborn()");
    assert.match(result.error || "", /No module named 'patsy'/, "a failed retry did not surface its error");
    assert.equal(count(result.runs, "stubborn()"), 2, "a failing retry looped");
    assert.deepEqual(await page.evaluate(() => window.__pythonPackageLoads), [["pandas"], ["matplotlib"], ["scipy"], ["patsy"]], "each retry must load exactly the one missing package");
    assert.equal((await page.locator("#labBoot .boot__txt").textContent()).trim().length > 0, true, "boot status text emptied");

    await page.goto(BASE + stageRoute("foundations", 2, "lazy-semicolon"), { waitUntil: "load" });
    await waitForCourse(page, at("foundations", 3));
    result = await runEdited("import numpy as np; import scipy.stats as st\nprint('ok')");
    assert.equal(result.error, null, "a second import after a semicolon failed");
    assert.deepEqual(await page.evaluate(() => window.__pythonBoots), [["numpy", "scipy"]], "an import after a semicolon was not part of the boot set");
    assert.equal(count(result.runs, "import numpy as np; import scipy.stats as st\nprint('ok')"), 1, "an import after a semicolon needed a retry");

    await page.goto(BASE + stageRoute("foundations", 2, "lazy-continuation"), { waitUntil: "load" });
    await waitForCourse(page, at("foundations", 3));
    const spread = "import numpy as np, \\\n    scipy.stats as st, \\\n    statsmodels.api as sm\nprint('ok')";
    result = await runEdited(spread);
    assert.equal(result.error, null, "two packages the scan missed were not both recovered by the one retry");
    assert.deepEqual(await page.evaluate(() => window.__pythonBoots), [["numpy"]], "the scan should have missed the continued imports");
    assert.equal(count(result.runs, spread), 2, "the retry for two missing packages did not run exactly twice");
    assert.deepEqual(await page.evaluate(() => window.__pythonPackageLoads), [["pandas", "scipy", "statsmodels"]], "the retry did not load every package the code imports in one call");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await context.addInitScript(() => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      window.__status = () => {
        const b = document.getElementById("labBoot");
        return !b ? "(none)" : b.classList.contains("show") ? b.querySelector(".boot__txt").textContent.trim() : "(hidden)";
      };
      window.__loadStatus = []; window.__runStatus = [];
      window.loadPyodide = async (config = {}) => {
        await wait(300);
        const loadedPackages = {};
        for (const name of config.packages || []) loadedPackages[name] = "default channel";
        return {
          loadedPackages,
          loadPackage: async (names) => {
            const list = Array.from([].concat(names));
            window.__loadStatus.push([list.join("+"), "start", window.__status()]);
            await wait(500);
            window.__loadStatus.push([list.join("+"), "end", window.__status()]);
            for (const name of list) loadedPackages[name] = "default channel";
          },
          setStdout: () => {}, setStderr: () => {},
          runPythonAsync: async (code) => {
            window.__runStatus.push([code, window.__status()]);
            if (code.includes("slow()")) await wait(600);
            return code === "_grab_figs()" ? { toJs: () => [], destroy: () => {} } : undefined;
          },
        };
      };
    });
    const page = await context.newPage();
    const clean = watch(page);
    await page.goto(BASE + stageRoute("foundations", 2, "overlap"), { waitUntil: "load" });
    await waitForCourse(page, at("foundations", 3));

    const first = await page.evaluate(async () => {
      const cell = () => ({ out: document.createElement("div") });
      const early = window.Lab.run("print(1)", cell());
      await new Promise((resolve) => setTimeout(resolve, 50));
      const late = window.Lab.run("import scipy.stats as st", cell());
      const okEarly = await early;
      const whileLateLoads = window.__status();
      const okLate = await late;
      return { okEarly, okLate, whileLateLoads, after: window.__status(), loads: window.__loadStatus };
    });
    assert(first.okEarly && first.okLate, "overlapping runs failed");
    assert.equal(first.whileLateLoads, "Loading SciPy…", "the first run's end replaced or hid the status while the second run was still downloading");
    assert.deepEqual(first.loads, [["scipy", "start", "Loading SciPy…"], ["scipy", "end", "Loading SciPy…"]], "the status changed while SciPy was downloading");
    assert.equal(first.after, "(hidden)", "the status stayed up after every run finished");

    const second = await page.evaluate(async () => {
      const cell = () => ({ out: document.createElement("div") });
      const slow = window.Lab.run("import patsy\nslow()", cell());
      await new Promise((resolve) => setTimeout(resolve, 50));
      const quick = window.Lab.run("import statsmodels.api as sm", cell());
      await quick;
      const whileSlowRuns = window.__status();
      await slow;
      return { whileSlowRuns, after: window.__status(), runs: window.__runStatus.filter(([code]) => code.includes("patsy") || code.includes("statsmodels")) };
    });
    assert.deepEqual(second.runs, [
      ["import patsy\nslow()", "Loading pandas · statsmodels…"],
      ["import statsmodels.api as sm", "Running…"],
    ], "Running… replaced a package download that was still in flight");
    assert.equal(second.whileSlowRuns, "Running…", "a finished run hid the status while another run was still executing");
    assert.equal(second.after, "(hidden)", "the status stayed up after every run finished");

    await page.goto(BASE + stageRoute("foundations", 1, "focus"), { waitUntil: "load" });
    await waitForCourse(page, at("foundations", 2));
    const launchButton = page.locator(".cell--interactive .cell__run");
    await launchButton.focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector(".cell--interactive .cell__run")?.textContent.includes("Re-run"));
    assert.equal(await page.evaluate(() => document.activeElement === document.querySelector(".cell--interactive .cell__run")), true, "keyboard focus was lost when Launch ran");

    await page.goto(BASE + stageRoute("foundations", 2, "focus-cell"), { waitUntil: "load" });
    await waitForCourse(page, at("foundations", 3));
    await page.locator(".stage__work .cell__run").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => { const b = document.querySelector(".stage__work .cell__run"); return !b.disabled && !b.textContent.includes("Running"); });
    assert.equal(await page.evaluate(() => document.activeElement === document.querySelector(".stage__work .cell__run")), true, "keyboard focus was lost when Run finished");
    clean();
    await context.close();
  }

  {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      const nativeFetch = window.fetch.bind(window);
      const reply = (value, status = 200) => new Response(JSON.stringify(value), {
        status, headers: { "Content-Type": "application/json" },
      });
      window.fetch = (input, init = {}) => {
        const path = new URL(typeof input === "string" ? input : input.url, location.href).pathname;
        const method = init.method || "GET";
        if (path === "/api/v2/bootstrap" || path === "/api/bootstrap") return Promise.resolve(reply({ error: { code: "not_found" } }, 404));
        if (path === "/api/me") return Promise.resolve(reply({ user: { id: "g_partial", name: "Partial Sync", email: "" } }));
        if (path === "/api/progress") return Promise.resolve(reply({ error: { code: "temporary" } }, 500));
        if (path === "/api/stats" && method === "GET") return Promise.resolve(reply({ stats: { points: 100, streak: 2, last: "2026-07-12" }, generation: 0 }));
        if (path === "/api/stats" && method === "PUT") return Promise.resolve(reply({ ok: true, stats: { points: 100, streak: 2, last: "2026-07-12" }, generation: 0 }));
        if (path === "/api/mastery" && method === "GET") return Promise.resolve(reply({ mastery: {}, generation: 0 }));
        if (path === "/api/placement" && method === "GET") return Promise.resolve(reply({ placement: null, generation: 0 }));
        return nativeFetch(input, init);
      };
    });
    const page = await context.newPage();
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await page.waitForFunction(() => window.Gamify.get().points === 100 && window.Gamify.get().streak === 2);
    assert.deepEqual(await page.evaluate(() => window.Gamify.get()), { points: 100, streak: 2, last: "2026-07-12" });
    const reconciled = await page.evaluate(() => {
      window.IEWTStorage.setProgress({ ols: { done: [13] } });
      window.Gamify.merge({ points: 20, streak: 2, last: "2026-07-12" }, { progressComplete: true });
      return window.Gamify.get();
    });
    assert.deepEqual(reconciled, { points: 20, streak: 2, last: "2026-07-12" }, "successful progress sync did not clear the temporary remote floor");
    await context.close();
  }

  const pick = (values) => async (page) => { for (const value of values) await page.check(`input[value="${value}"]`); };
  const type = (selector, text) => (page) => page.fill(selector, text);
  const asked = (topic, index, kind) => { const lesson = LESSONS[topic][index]; assert.equal(lesson.type, kind, `${topic} ${index} is a ${kind}`); return lesson; };
  await solve(stageRoute("ols", 4), pick([asked("ols", 4, "truefalse").answer]), worth("ols", 4), true);
  await solve(stageRoute("ols", 3), pick([asked("ols", 3, "quiz").answer]), worth("ols", 3), false);
  await solve(stageRoute("ols", 13), type(".q-num", String(asked("ols", 13, "numeric").answer).replace("-", "−")), worth("ols", 13), false);
  await solve(stageRoute("ols", 19), pick(asked("ols", 19, "multi").answers), worth("ols", 19), false);
  await solve(stageRoute("iv2sls", 20), type(".q-blank", `  THE ${asked("iv2sls", 20, "fillblank").accept[1].replace(/^the /i, "")}. `), worth("iv2sls", 20), false);
  const [below, place] = Object.keys(LESSONS).flatMap((topic) => LESSONS[topic].map((lesson, index) => [topic, index, lesson])).find(([, , lesson]) => lesson.type === "numeric" && lesson.answer < 0) || [];
  assert(below, "some lesson asks for a negative number: a true minus must be understood");
  await solve(stageRoute(below, place), type(".q-num", String(LESSONS[below][place].answer).replace("-", "−")), worth(below, place), false);

  {
    const { answer, tol, rtol } = asked("ols", 13, "numeric"), room = tol ?? rtol * Math.abs(answer);
    const page = await browser.newPage();
    await page.goto(BASE + stageRoute("ols", 13), { waitUntil: "load" });
    await waitForCourse(page, at("ols", 14));
    await page.fill(".q-num", `${answer}abc`); await page.click(".quiz__check");
    assert(await page.locator(".quiz__feedback.err").isVisible());
    assert.equal(await points(page), 0);
    await page.fill(".q-num", String(Number((answer + room * 0.9).toPrecision(8)))); await page.click(".quiz__check");
    assert(await page.locator(".quiz__feedback.ok").isVisible());
    await page.close();
  }

  console.log("✓ browser: academy, reset, payload isolation, layouts, accessibility, navigation, storage, splitter, boot, grading, rewards");
} finally {
  if (browser) await browser.close();
  await server.stop();
}
