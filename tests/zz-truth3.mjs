import { launch, walking } from "./lib/browser.mjs";
import { readFileSync } from "node:fs";
import { startWorker, SESSION_SECRET } from "./worker-server.mjs";
import { signSession } from "../shared/session.js";

const say = (...a) => console.log("ZZ", new Date().toISOString().slice(11, 19), ...a.map((v) => (typeof v === "string" ? v : JSON.stringify(v))));
const server = await startWorker(), BASE = server.baseURL, text = (name) => readFileSync(new URL("./" + name, import.meta.url), "utf8"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await launch(walking({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }));
const OLD = text("zz-old-catalog.txt") + "\n" + text("zz-old-storage.txt"), PREFS = { activePathId: "causal", sessionMinutes: 45, weeklyGoalMinutes: 300 };
const seed = async (page, share, prefs) => {
  await page.goto(BASE + "/robots.txt", { waitUntil: "load" });
  return page.evaluate(({ src, share, prefs }) => {
    (0, eval)(src);
    const S = window.IEWTStorage, P = {};
    for (const [id, n] of Object.entries(share)) P[id] = { done: Array.from({ length: n }, (_, i) => i) };
    S.setProgress(P); S.setGamify({ points: 1, streak: 9, last: new Date().toISOString().slice(0, 10) }); S.setPreferences(prefs);
    S.setPlacement({ band: "applied", score: 9, total: 15, completedDay: "2026-12-02", recommendedTopic: "did" });
  }, { src: OLD, share, prefs });
};
const cookie = async (id) => ({ name: "session", value: await signSession({ sub: id, email: id + "@example.com", name: "Reader " + id, exp: Date.now() + 36e5 }, SESSION_SECRET), url: BASE });
const rows = async (q) => { const t = await server.d1(q).catch((e) => String(e.message)), i = t.indexOf("["); try { return JSON.parse(t.slice(i))[0].results; } catch { return t.slice(0, 200); } };
const home = async (page, name) => {
  await page.goto(BASE + "/lab/", { waitUntil: "load" });
  await page.waitForFunction(() => window.Auth && !["checking", "syncing"].includes(window.Auth.status()) && document.querySelector("#academyDashboard")?.getAttribute("aria-busy") === "false", null, { timeout: 40000 }).catch(() => say("still busy", name));
  await wait(1500);
  say("HOME", name, await page.evaluate(() => { const t = (q) => { const e = document.querySelector(q); return e && !e.closest("[hidden]") ? e.innerText.replace(/\s+/g, " ").trim() : null; }, S = window.IEWTStorage; return { lessons: t("#figLessons"), skills: t("#figSkills"), note: t("#skyNote"), prefs: S.preferences(), waiting: S.skillOutbox().length, review: S.masteryOutbox().length, placement: !!S.placement(), errors: (window.__errs || []).map((e) => e.area + " " + e.error) }; }));
};
const run = async (name, work) => { try { await work(); } catch (e) { say("FAIL", name, String(e.message).slice(0, 300)); } };

await run("stars at the first sign-in", async () => {
  const ctx = await browser.newContext(); await ctx.addInitScript(() => { window.__errs = []; document.addEventListener("iewt:sync-error", (e) => window.__errs.push(e.detail)); addEventListener("iewt:sync-error", (e) => window.__errs.push(e.detail)); });
  const page = await ctx.newPage();
  await seed(page, { foundations: 32, ols: 20, iv2sls: 31, did: 14, panel: 10 }, PREFS);
  await page.goto(BASE + "/lab/", { waitUntil: "load" }); await page.waitForFunction(() => window.Auth && window.Auth.status() !== "checking"); await wait(800);
  const n = await page.evaluate(async () => { const ids = window.SKILL_CATALOG.filter((k) => ["foundations", "ols", "iv2sls"].includes(k.courseId)).map((k) => k.id); for (const id of ids) await window.Auth.recordSkillAttempt(id, id + ":v1", { correct: true, hinted: false }); return ids.length; });
  say("skills answered right before any sign-in", n);
  await home(page, "signed out");
  await ctx.addCookies([await cookie("zz_star")]);
  await home(page, "first sign-in");
  say("D1", "skills", await rows("SELECT COUNT(*) AS n FROM skill_mastery WHERE user_id='zz_star'"), "placement", await rows("SELECT COUNT(*) AS n FROM placement WHERE user_id='zz_star'"), "preferences", await rows("SELECT active_path_id, session_minutes FROM learning_preferences WHERE user_id='zz_star'"));
  await home(page, "the same reader opens the Lab again at once");
  await wait(62000);
  await home(page, "a minute later");
  say("D1", "skills", await rows("SELECT COUNT(*) AS n FROM skill_mastery WHERE user_id='zz_star'"), "preferences", await rows("SELECT active_path_id, session_minutes FROM learning_preferences WHERE user_id='zz_star'"));
  await ctx.close();
});
await run("a second device", async () => {
  const ctx = await browser.newContext(), page = await ctx.newPage(); await seed(page, { ols: 8 }, PREFS); await ctx.addCookies([await cookie("zz_two")]);
  await home(page, "device one, first sign-in"); const q = "SELECT active_path_id, session_minutes, weekly_goal_minutes FROM learning_preferences WHERE user_id='zz_two'"; say("D1 preferences", await rows(q));
  const other = await browser.newContext(), far = await other.newPage(); await other.addCookies([await cookie("zz_two")]);
  await home(far, "device two, only opened"); say("D1 preferences", await rows(q));
  await home(page, "device one again"); await ctx.close(); await other.close();
});
await browser.close(); await server.stop?.(); say("END learner3"); process.exit(1);
