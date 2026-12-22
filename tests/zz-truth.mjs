import { launch, walking } from "./lib/browser.mjs";
import { readFileSync } from "node:fs";
import { startWorker, SESSION_SECRET } from "./worker-server.mjs";
import { signSession } from "../shared/session.js";
import { COURSE_TOPICS } from "../shared/course-seo.js";

const part = (process.argv.find((a) => a.startsWith("--part=")) || "--part=pages").slice(7);
const say = (...a) => console.log("ZZ", ...a.map((v) => (typeof v === "string" ? v : JSON.stringify(v))));
const server = await startWorker();
const BASE = server.baseURL;
const text = (name) => readFileSync(new URL("./" + name, import.meta.url), "utf8");
const COURSES = COURSE_TOPICS.map(({ id, slug, path }) => ({ id, slug, path: path || `/lab/${slug}/` }));
const PAGES = ["/", "/lab/", ...COURSES.map((c) => c.path), "/lab/placement/", "/lab/review/", "/lab/challenge/", "/lab/projects/macro-forecasting-desk/", "/lab/projects/fx-volatility-risk/", "/lab/projects/factor-pricing-lab/", "/articles/", "/nothing-here", "/flows/about/", "/flows/"];
const browser = await launch(walking({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }));
const listen = (page, bag) => {
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) bag.push(m.type() + ": " + m.text().slice(0, 400)); });
  page.on("pageerror", (e) => bag.push("pageerror: " + String(e.message).slice(0, 300)));
  page.on("requestfailed", (r) => bag.push("failed: " + r.url().replace(BASE, "") + " " + (r.failure() || {}).errorText));
  page.on("response", (r) => { if (r.status() >= 400) bag.push(r.status() + " " + r.url().replace(BASE, "")); });
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

if (part === "pages") {
  for (const [name, opts] of [["desk", { viewport: { width: 1440, height: 900 } }], ["phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ["noscript", { viewport: { width: 1440, height: 900 }, javaScriptEnabled: false }]]) {
    for (const path of PAGES) {
      const ctx = await browser.newContext(opts), page = await ctx.newPage(), bag = [];
      if (name !== "noscript") await ctx.addInitScript(() => { window.__csp = []; addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + e.blockedURI + " " + (e.sourceFile || "") + ":" + e.lineNumber + " " + (e.sample || ""))); });
      listen(page, bag);
      try {
        const res = await page.goto(BASE + path, { waitUntil: "load", timeout: 30000 });
        await wait(name === "noscript" ? 150 : 1500);
        if (name === "noscript") { const t = await page.locator("body").innerText(); say("NOSCRIPT", path, res.status(), t.length, JSON.stringify(t.replace(/\s+/g, " ").slice(0, 900))); }
        else {
          const csp = await page.evaluate(() => window.__csp);
          say(name.toUpperCase(), path, res.status(), "csp", csp, "bag", [...new Set(bag)]);
          if (path.startsWith("/lab/") && COURSES.some((c) => c.path === path) && name === "desk") {
            const film = await page.evaluate(async () => { if (!window.Light || !Light.play) return "no Light"; const id = (Light.ideas.find((i) => location.pathname.includes(i.slug)) || {}).id; await Light.play(id); await new Promise((r) => setTimeout(r, 1200)); const d = document.querySelector("dialog.fm"); return { id, open: !!(d && d.open), csp: window.__csp.length, text: d ? d.innerText.slice(0, 300) : "" }; }).catch((e) => String(e.message).slice(0, 200));
            say("FILM", path, film, [...new Set(bag)]);
          }
        }
      } catch (e) { say(name, path, "FAIL", String(e.message).slice(0, 200)); }
      await ctx.close();
    }
  }
}

if (part === "addresses") {
  const get = async (path, init) => { const r = await fetch(BASE + path, { redirect: "manual", ...init }); return { status: r.status, to: (r.headers.get("location") || "").replace(BASE, ""), type: r.headers.get("content-type"), body: await r.text(), headers: r.headers }; };
  const old = [...text("zz-old-sitemap.txt").matchAll(/<loc>https:\/\/anilkaya\.org([^<]*)<\/loc>/g)].map((m) => m[1]);
  const now = [...(await get("/sitemap.xml")).body.matchAll(/<loc>https:\/\/anilkaya\.org([^<]*)<\/loc>/g)].map((m) => m[1]);
  say("SITEMAP", old.length, now.length, "gone", old.filter((p) => !now.includes(p)), "new", now.filter((p) => !old.includes(p)));
  const odd = ["/lab", "/articles", "/flows", "/lab/placement", "/lab/review", "/lab/challenge", "/lab/projects/factor-pricing-lab", "/lab/projects/", "/lab/projects", "/lab/course", "/lab/course.html", "/lab/course/", "/lab/lesson", "/lab/lesson.html", "/lab/lesson/", "/lab/course?m=nope", "/lab/lesson?m=nope", "/index.html", "/lab/index.html", "/articles/index.html", "/articles/_template/", "/articles/_template/index.html", "/404", "/404.html", "/robots.txt", "/site.webmanifest", "/courses/", "/courses/ols/", "/internal.md", "/README.md", "/AGENTS.md", "/docs/films.md", "/assets/data/courses/ols.json", "/assets/data/stage-id-map-v2.json", "/assets/css/base.css", "/assets/css/lab.css", "/assets/css/ground.css", "/assets/js/particles.js", "/assets/img/og.png", "/assets/img/og-lab.png", "/favicon.ico", "/schema.sql", "/tests/film-ols.mjs", "/scripts/build-mark.mjs", "/lab/ORDINARY-LEAST-SQUARES/", "/lab/ordinary-least-squares", "/lab/ols/", "/flows/about", "/flows/unusual/", "/flows/glossary/"];
  for (const p of odd) { const r = await get(p); say("ODD", p, r.status, r.to, r.type, r.status === 404 ? strip(r.body).slice(0, 60) : ""); }
  for (const c of COURSES) for (const form of [`/lab/course?m=${c.id}`, `/lab/lesson?m=${c.id}`, `/lab/course.html?m=${c.id}`, `/lab/${c.slug}`]) { const r = await get(form); if (![308, 301, 307].includes(r.status) || r.to !== c.path) say("LEGACY DIFFERS", form, r.status, r.to); }
  say("LEGACY done");
  for (const p of [...now, "/lab/challenge/", "/nothing-here", "/flows/about/"]) {
    const r = await get(p), one = (re) => ((r.body.match(re) || [])[1] || "").replace(/\s+/g, " ").trim();
    const lds = [...r.body.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch (e) { return "BROKEN " + e.message; } });
    say("HEAD", p, r.status, { title: one(/<title>([\s\S]*?)<\/title>/), desc: one(/<meta name="description" content="([^"]*)"/), canon: one(/<link rel="canonical" href="([^"]*)"/), og: one(/property="og:url" content="([^"]*)"/), ogt: one(/property="og:title" content="([^"]*)"/), ogd: one(/property="og:description" content="([^"]*)"/), img: one(/property="og:image" content="([^"]*)"/), robots: one(/<meta name="robots" content="([^"]*)"/), h1: strip(one(/<h1[^>]*>([\s\S]*?)<\/h1>/)), csp: !!r.headers.get("content-security-policy"), spec: r.headers.get("speculation-rules") });
    say("LD", p, lds);
  }
  const course = await get("/lab/ordinary-least-squares/"); say("OLSBODY", strip(course.body).slice(0, 4000));
}

if (part === "learner") {
  const OLD = text("zz-old-catalog.txt") + "\n" + text("zz-old-storage.txt");
  const share = { foundations: 32, ols: 20, iv2sls: 31, did: 14, panel: 10 };
  const seed = async (page, more = {}) => {
    await page.goto(BASE + "/robots.txt", { waitUntil: "load" });
    await page.addScriptTag({ content: OLD }).catch(async () => { await page.evaluate(OLD); });
    return page.evaluate(({ share, more }) => {
      const S = window.IEWTStorage, P = {};
      for (const [id, n] of Object.entries(share)) P[id] = { done: Array.from({ length: n }, (_, i) => i) };
      S.setProgress(P);
      const day = new Date(); const d = (k) => { const q = new Date(day.getTime() - k * 864e5); return `${q.getFullYear()}-${String(q.getMonth() + 1).padStart(2, "0")}-${String(q.getDate()).padStart(2, "0")}`; };
      S.setGamify({ points: 1, streak: 9, last: d(0) });
      if (S.setPlacement) S.setPlacement({ band: "applied", score: 9, total: 15, completedDay: d(20), recommendedTopic: "did" });
      if (S.setMastery) S.setMastery({ "ols:ols-line-04": { level: 3, dueDay: d(2), attempts: 4, correct: 3, lastResult: true, lastAttemptId: "old-1", updatedAt: 5 } });
      return { keys: Object.keys(localStorage).sort(), progress: S.progress(), gamify: S.gamify(), placement: S.placement && S.placement(), mastery: S.mastery && S.mastery() };
    }, { share, more });
  };
  const store = (page) => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  const home = async (page, name) => {
    await page.goto(BASE + "/lab/", { waitUntil: "load" });
    await page.waitForFunction(() => window.Auth && window.Auth.status() !== "checking" && document.querySelector("#academyDashboard")?.getAttribute("aria-busy") === "false", null, { timeout: 20000 });
    await wait(900);
    const seen = await page.evaluate(() => { const t = (q) => { const e = document.querySelector(q); return e && !e.closest("[hidden]") ? e.innerText.replace(/\s+/g, " ").trim() : null; }; const S = window.IEWTStorage; return { status: Auth.status(), user: Auth.user() && Auth.user().id, owner: S.activeOwner && S.activeOwner(), say: t("#skySay"), sub: t("#dashboardSummary"), note: t("#skyNote"), cta: t("#heroPrimaryCta"), aside: t("#skyAside"), lessons: t("#figLessons"), skills: t("#figSkills"), days: t("#figDays"), points: t("#figPoints"), placement: t("#placementRow"), review: t("#reviewRow"), challenge: t("#dailyReviewCta"), account: t("#account"), done: Object.values(S.progress()).reduce((s, v) => s + v.done.length, 0), gam: S.gamify(), place: S.placement() }; });
    say("HOME", name, seen);
    return seen;
  };
  const signed = async (id, opts = {}) => { const ctx = await browser.newContext(opts); await ctx.addCookies([{ name: "session", value: await signSession({ sub: id, email: id + "@example.com", name: "Reader " + id, exp: Date.now() + 36e5 }, SESSION_SECRET), url: BASE }]); return ctx; };
  const cookie = async (id) => ({ name: "session", value: await signSession({ sub: id, email: id + "@example.com", name: "Reader " + id, exp: Date.now() + 36e5 }, SESSION_SECRET), url: BASE });

  { const ctx = await browser.newContext(), page = await ctx.newPage(), bag = []; listen(page, bag);
    say("SEEDED", await seed(page));
    const before = await store(page);
    await home(page, "signed out, old storage");
    for (const path of ["/", "/lab/ordinary-least-squares/", "/lab/difference-in-differences/", "/lab/placement/", "/lab/review/", "/lab/challenge/", "/lab/projects/factor-pricing-lab/", "/articles/", "/nothing-here"]) {
      await page.goto(BASE + path, { waitUntil: "load" }); await wait(1300);
      say("AT", path, await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 700)));
    }
    const after = await store(page);
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) if (before[k] !== after[k]) say("STORE CHANGED", k, before[k] ? before[k].slice(0, 300) : null, "->", after[k] ? after[k].slice(0, 300) : null);
    say("BAG", [...new Set(bag)]);
    await ctx.addCookies([await cookie("zz_a")]);
    await home(page, "A signs in for the first time on this device");
    const rowsOf = async (q) => { const t = await server.d1(q).catch((e) => String(e.message)); const i = t.indexOf("["); try { return JSON.parse(t.slice(i))[0].results; } catch { return t.slice(0, 200); } };
    say("D1 A rows", await rowsOf("SELECT model_id, done_json FROM progress WHERE user_id = 'zz_a'")); say("D1 A stats rows", await rowsOf("SELECT * FROM stats WHERE user_id = 'zz_a'")); say("D1 A placement", await rowsOf("SELECT * FROM placement WHERE user_id = 'zz_a'"));
    if (false) say("D1 A", await server.d1("SELECT topic, done_json FROM progress WHERE user_id = 'zz_a'").catch(async () => server.d1("SELECT * FROM progress WHERE user_id = 'zz_a'")).catch((e) => String(e.message).slice(0, 200)));
    if (false) say("D1 A stats", await server.d1("SELECT * FROM stats WHERE user_id = 'zz_a'").catch((e) => String(e.message).slice(0, 200)));
    await page.click("#authBtn"); await wait(2500);
    say("SAME PAGE AFTER SIGN OUT", await page.evaluate(() => { const t = (q) => { const e = document.querySelector(q); return e && !e.closest("[hidden]") ? e.innerText.replace(/\s+/g, " ").trim() : null; }; return { url: location.pathname, status: Auth.status(), say: t("#skySay"), sub: t("#dashboardSummary"), note: t("#skyNote"), lessons: t("#figLessons"), days: t("#figDays"), points: t("#figPoints"), placement: t("#placementRow"), account: t("#account") }; }));
    await home(page, "signed out again, same device");
    await ctx.addCookies([await cookie("zz_b")]);
    await home(page, "B signs in on A's device");
    await page.evaluate(() => { const S = window.IEWTStorage, P = S.progress(); P.var = { done: [0, 1, 2] }; S.setProgress(P); document.dispatchEvent(new Event("iewt:synced")); });
    await wait(400);
    await home(page, "B after three lessons of VAR");
    say("OWNERS", Object.keys(await store(page)).filter((k) => /sky-seen|progress:v2|placement/.test(k)));
    for (const path of ["/", "/lab/placement/", "/lab/review/", "/lab/ordinary-least-squares/", "/lab/vector-autoregression/"]) { await page.goto(BASE + path, { waitUntil: "load" }); await wait(1300); say("B AT", path, await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 420))); }
    await ctx.clearCookies(); await home(page, "B gone, signed out"); 
    await ctx.addCookies([await cookie("zz_a")]);
    await home(page, "A back on the first device");

    const two = await signed("zz_a", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), other = await two.newPage(); listen(other, bag);
    await home(other, "A on a second device");
    await other.goto(BASE + "/lab/vector-autoregression/", { waitUntil: "load" }); await wait(1500);
    await other.evaluate(async () => { if (window.Auth && Auth.saveProgress) await Auth.saveProgress("var", [0]); });
    say("AUTH API", await other.evaluate(() => Object.keys(window.Auth)));
    await other.evaluate(() => { const b = document.querySelector("#cNext"); if (b) b.click(); }); await wait(1800);
    say("VAR on the second device", await other.evaluate(() => JSON.stringify(window.IEWTStorage.progress().var || null)));
    await page.goto(BASE + "/lab/logit-probit/", { waitUntil: "load" }); await wait(1500);
    await page.evaluate(() => { const b = document.querySelector("#cNext"); if (b) b.click(); }); await wait(1800);
    await home(page, "A first device after both moved"); await home(other, "A second device after both moved");
    await page.click("#resetProgressBtn"); await page.waitForSelector("#resetDialog[open]"); say("RESET SAYS", await page.locator("#resetDialog").innerText());
    await page.click("#resetConfirm"); await wait(3000);
    say("AFTER RESET, same page", await page.evaluate(() => ({ lessons: document.querySelector("#figLessons").innerText, note: document.querySelector("#skyNote").innerText, hidden: document.querySelector("#skyNote").hidden, say: document.querySelector("#skySay").innerText, open: !!document.querySelector("#resetDialog[open]"), status: document.querySelector("#resetStatus").innerText })));
    await other.evaluate(() => { const b = document.querySelector("#authBtn"); return !!b; });
    await other.goto(BASE + "/lab/vector-autoregression/#s1", { waitUntil: "load" }); await wait(1500);
    await other.evaluate(() => { const b = document.querySelector("#cNext"); if (b) b.click(); }); await wait(1500);
    await home(page, "A first device after the reset"); await home(other, "A second device after the reset");
    for (const t of ["progress", "stats", "mastery", "placement", "learning_sync"]) say("D1 A after", t, await rowsOf(`SELECT * FROM ${t} WHERE user_id = 'zz_a'`));
    say("BAG", [...new Set(bag)]);
    await two.close(); await ctx.close();
  }

  { const ctx = await browser.newContext(), page = await ctx.newPage();
    await page.goto(BASE + "/robots.txt"); await page.evaluate(() => { localStorage.setItem("iewt:progress", JSON.stringify({ ols: { done: [0, 1, 2, 3] }, did: { done: [0] } })); localStorage.setItem("iewt:gamify", JSON.stringify({ points: 40, streak: 3, last: "2026-07-01" })); });
    await home(page, "the oldest storage, before v2");
    await ctx.close(); }

  { const ctx = await browser.newContext(), page = await ctx.newPage();
    await page.goto(BASE + "/robots.txt"); await page.addScriptTag({ content: OLD }).catch(() => page.evaluate(OLD));
    say("SKILLS ONLY", await page.evaluate((src) => { (0, eval)(src); const S = window.IEWTStorage, first = window.SKILL_CATALOG.slice(0, 5); const M = {}; first.forEach((k, i) => { M[k.id] = { level: 1 + i % 5, dueDay: "2099-01-01", attempts: 3, correct: 3, lastResult: true, lastAttemptId: "x" + i, updatedAt: 1 }; }); S.setSkillMastery(M); return Object.keys(S.skillMastery()); }, text("zz-old-skills.txt")).catch((e) => String(e.message).slice(0, 300)));
    await home(page, "five skills mastered in the challenge, no lesson");
    await ctx.close(); }

  { const ctx = await browser.newContext(), page = await ctx.newPage(); await seed(page); await home(page, "signed out before a reset");
    await page.click("#resetProgressBtn"); await page.waitForSelector("#resetDialog[open]"); say("RESET SAYS", await page.locator("#resetDialog").innerText()); await page.click("#resetConfirm"); await wait(1500);
    say("LEFT", await store(page)); await home(page, "signed out after a reset"); await ctx.close(); }
}
await browser.close();
await server.stop?.();
say("END", part);
process.exit(1);
