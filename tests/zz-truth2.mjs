import { launch, walking } from "./lib/browser.mjs";
import { readFileSync } from "node:fs";
import { startWorker, SESSION_SECRET } from "./worker-server.mjs";
import { signSession } from "../shared/session.js";

const say = (...a) => console.log("ZZ", ...a.map((v) => (typeof v === "string" ? v : JSON.stringify(v))));
const server = await startWorker(), BASE = server.baseURL, text = (name) => readFileSync(new URL("./" + name, import.meta.url), "utf8"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await launch(walking({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }));
const OLD = text("zz-old-catalog.txt") + "\n" + text("zz-old-storage.txt");
const seed = async (page, share, prefs) => {
  await page.goto(BASE + "/robots.txt", { waitUntil: "load" });
  return page.evaluate(({ src, share, prefs }) => {
    (0, eval)(src);
    const S = window.IEWTStorage, P = {};
    for (const [id, n] of Object.entries(share)) P[id] = { done: Array.from({ length: n }, (_, i) => i) };
    S.setProgress(P); S.setGamify({ points: 1, streak: 9, last: new Date().toISOString().slice(0, 10) }); S.setPreferences(prefs);
    return S.preferences();
  }, { src: OLD, share, prefs });
};
const cookie = async (id) => ({ name: "session", value: await signSession({ sub: id, email: id + "@example.com", name: "Reader " + id, exp: Date.now() + 36e5 }, SESSION_SECRET), url: BASE });
const rows = async (q) => { const t = await server.d1(q).catch((e) => String(e.message)), i = t.indexOf("["); try { return JSON.parse(t.slice(i))[0].results; } catch { return t.slice(0, 200); } };
const home = async (page, name) => {
  await page.goto(BASE + "/lab/", { waitUntil: "load" });
  await page.waitForFunction(() => window.Auth && !["checking", "syncing"].includes(window.Auth.status()) && document.querySelector("#academyDashboard")?.getAttribute("aria-busy") === "false", null, { timeout: 40000 }).catch(() => say("still busy", name));
  await wait(1500);
  const seen = await page.evaluate(() => { const t = (q) => { const e = document.querySelector(q); return e && !e.closest("[hidden]") ? e.innerText.replace(/\s+/g, " ").trim() : null; }, S = window.IEWTStorage; return { say: t("#skySay"), sub: t("#dashboardSummary"), note: t("#skyNote"), cta: t("#heroPrimaryCta"), lessons: t("#figLessons"), skills: t("#figSkills"), prefs: S.preferences(), minutes: document.querySelector("#sessionMinutes")?.value, status: Auth.status() }; });
  say("HOME", name, seen);
  return seen;
};
const errs = (page) => page.evaluate(() => window.__errs || []);
const watch = (ctx) => ctx.addInitScript(() => { window.__errs = []; document.addEventListener("iewt:sync-error", (e) => window.__errs.push(e.detail)); addEventListener("iewt:sync-error", (e) => window.__errs.push(e.detail)); });

const run = async (name, work) => { try { await work(); } catch (e) { say("FAIL", name, String(e.message).slice(0, 300)); } };
const PREFS = { activePathId: "causal", sessionMinutes: 45, weeklyGoalMinutes: 300 };

for (const [who, share] of [["zz_many", { foundations: 32, ols: 20, iv2sls: 31, did: 14, panel: 10 }], ["zz_few", { ols: 8 }]]) await run("prefs " + who, async () => {
  const ctx = await browser.newContext(); await watch(ctx); const page = await ctx.newPage(), bad = [];
  page.on("response", (r) => { if (r.status() >= 400) bad.push(r.status() + " " + r.request().method() + " " + r.url().replace(BASE, "")); });
  say(who, "seeded", await seed(page, share, PREFS));
  await home(page, who + " signed out");
  await ctx.addCookies([await cookie(who)]);
  await home(page, who + " first sign-in"); say(who, "sync errors", await errs(page), "refused", [...new Set(bad)], bad.length);
  say(who, "D1 preferences", await rows(`SELECT * FROM learning_preferences WHERE user_id='${who}'`), "stable rows", await rows(`SELECT COUNT(*) AS n FROM progress_v3 WHERE user_id='${who}'`));
  await home(page, who + " next visit"); say(who, "sync errors", await errs(page));
  say(who, "D1 preferences", await rows(`SELECT * FROM learning_preferences WHERE user_id='${who}'`));
  if (who === "zz_few") {
    const other = await browser.newContext(); await other.addCookies([await cookie(who)]); const far = await other.newPage();
    await home(far, who + " second device"); await far.goto(BASE + "/lab/logit-probit/", { waitUntil: "load" }); await wait(1500);
    await far.evaluate(() => { const b = document.querySelector("#cNext"); if (b) b.click(); }); await wait(2500);
    await home(page, who + " first device sees the other's lesson");
    await page.click("#authBtn"); await wait(3000);
    say("SAME PAGE AFTER SIGN OUT", await page.evaluate(() => { const t = (q) => { const e = document.querySelector(q); return e ? (e.hidden ? "(hidden) " : "") + e.innerText.replace(/\s+/g, " ").trim() : null; }; return { user: Auth.user(), say: t("#skySay"), note: t("#skyNote"), lessons: t("#figLessons") }; }));
    await other.close();
  }
  await ctx.close();
});

await run("stars", async () => {
  const upto = (n) => Array.from({ length: n }, (_, i) => i);
  for (const [name, done, attempts] of [
    ["OLS 1-14 done, the first question of Gauss-Markov (lesson 13) answered clean", upto(14), [["ols.gauss-markov", { correct: true, hinted: false }]]],
    ["OLS 1-15 done, both questions of Gauss-Markov answered with a hint", upto(15), [["ols.gauss-markov", { correct: true, hinted: true }], ["ols.gauss-markov", { correct: true, hinted: true }]]],
    ["no lesson, three skills right in the challenge", [], [["ols.gauss-markov", { correct: true, hinted: false }], ["iv2sls.first-stage", { correct: true, hinted: false }], ["panel.hausman", { correct: true, hinted: false }]]],
  ]) {
    const ctx = await browser.newContext(), page = await ctx.newPage();
    await seed(page, {}, { activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 });
    if (done.length) await page.evaluate(({ src, done }) => { (0, eval)(src); window.IEWTStorage.setProgress({ ols: { done } }); }, { src: OLD, done });
    await page.goto(BASE + "/lab/", { waitUntil: "load" }); await page.waitForFunction(() => window.Auth && window.Auth.status() !== "checking"); await wait(800);
    for (const [skill, o] of attempts) await page.evaluate(([skill, o]) => window.Auth.recordSkillAttempt(skill, skill.split(".")[0] + ":" + "ols-assumptions-03", o), [skill, o]).catch((e) => say("attempt", String(e.message).slice(0, 160)));
    await wait(500); await home(page, name);
    say("skill records", await page.evaluate(() => window.IEWTStorage.skillMastery()));
    await ctx.close();
  }
});

await run("front", async () => {
  for (const [name, at] of [["now", null], ["Christmas, 16:00 UTC", "2026-12-25T16:00:00Z"], ["Christmas Eve, 18:30 UTC", "2026-12-24T18:30:00Z"]]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage();
    if (at) { await page.clock.install({ time: new Date(at) }); }
    await page.goto(BASE + "/", { waitUntil: "load" });
    if (at) await page.clock.runFor(4000); else await wait(9000);
    const read = () => page.evaluate(() => ({ day: document.getElementById("daySaid")?.textContent + " " + (document.getElementById("dayThen")?.textContent || ""), truth: document.getElementById("truth").innerText.replace(/\s+/g, " "), grip: document.getElementById("youGrip").getAttribute("aria-valuetext"), now: document.getElementById("youGrip").getAttribute("aria-valuenow") }));
    say("FRONT", name, await read());
    if (!at) { await page.mouse.move(400, 300); await wait(2500); say("FRONT after the pointer moved", await read()); await page.focus("#youGrip"); await wait(400); say("FRONT with the handle focused", await read()); await page.keyboard.press("ArrowRight"); await wait(1500); say("FRONT after one key", await read()); }
    await ctx.close();
  }
});
await browser.close(); await server.stop?.(); say("END learner2"); process.exit(1);
