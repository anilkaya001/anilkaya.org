import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import vm from "node:vm";
import { signSession } from "../shared/session.js";
import { easternInstant } from "../shared/flows-freshness.js";
import { SKILL_BY_ID } from "../shared/skill-manifest.js";
import { REVIEW_ITEMS } from "../shared/review-manifest.js";
import { COURSE_STAGE_POINTS } from "../shared/course-points.js";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const deep = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const SCHEMA = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
const SESSION_SECRET = "lab-write-session-secret-abcdefghijklmnopqrstuvwxyz";
globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };

function fakeD1({ schema = SCHEMA } = {}) {
  const db = new DatabaseSync(":memory:");
  if (schema) db.exec(schema);
  const trips = [];
  const returns = /^\s*(SELECT|PRAGMA|WITH)|\bRETURNING\b/i;
  const exec = (sql, args) => {
    const st = db.prepare(sql);
    if (returns.test(sql)) return { results: st.all(...args), meta: { changes: 0 } };
    return { results: [], meta: { changes: Number(st.run(...args).changes) } };
  };
  const trip = (kind, sqls, fn) => new Promise((resolve, reject) => setTimeout(() => {
    trips.push({ kind, sqls });
    try { resolve(fn()); } catch (error) { reject(error); }
  }, 0));
  const D1 = {
    prepare(sql) {
      const st = { sql, args: [], bind(...a) { st.args = a; return st; },
        first: () => trip("first", [sql], () => exec(sql, st.args).results[0] ?? null),
        all: () => trip("all", [sql], () => exec(sql, st.args)),
        run: () => trip("run", [sql], () => exec(sql, st.args)) };
      return st;
    },
    batch: (list) => trip("batch", list.map((s) => s.sql), () => list.map((s) => exec(s.sql, s.args))),
  };
  return { D1, db, trips };
}

function limiter(limit) {
  const seen = new Map();
  const calls = [];
  return {
    calls,
    seen,
    async limit({ key }) {
      calls.push(key);
      const n = (seen.get(key) || 0) + 1;
      seen.set(key, n);
      return { success: n <= limit };
    },
    reset() { seen.clear(); },
  };
}

let instance = 0;
const worker = (await import("../worker.js?labwrite=" + (++instance))).default;
const ORIGIN = "https://anilkaya.org";
const exp = () => Date.now() + 10 * 60 * 1000;
const tokenFor = (sub) => signSession({ sub, email: "t@example.com", name: "T", exp: exp() }, SESSION_SECRET);

async function call(env, { method = "PUT", path, body, sub = "g_lab", generation = "0", owner = sub, cookie = true, extra = {} }) {
  const headers = { Origin: ORIGIN, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json", ...extra };
  if (cookie) headers.cookie = "session=" + (await tokenFor(sub));
  if (owner !== null) headers["X-IEWT-Owner"] = owner;
  if (generation !== null) headers["X-IEWT-Generation"] = generation;
  const background = [];
  const ctx = { waitUntil: (p) => background.push(Promise.resolve(p).catch(() => {})) };
  const res = await worker.fetch(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, ctx);
  const text = await res.text();
  await Promise.all(background);
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = null; }
  return { res, body: parsed };
}

const skillId = Object.keys(SKILL_BY_ID)[0];
const reviewItem = REVIEW_ITEMS[0];
const course = Object.keys(COURSE_STAGE_POINTS)[0];
const stageKey = Object.keys((await import("../shared/stage-manifest.js")).COURSE_STAGE_BY_ID).find((k) => k.startsWith(course + ":"));
const stageId = stageKey.slice(course.length + 1);
const attempt = (n) => ({ skillId, itemId: `${skillId}:v1`, attemptId: "a-" + n, correct: true, hinted: false, day: "2026-10-09" });
const mastery = (n) => ({ itemId: reviewItem.id, attemptId: "m-" + n, correct: true, hinted: false, day: "2026-10-09" });

const MUTATIONS = [
  { name: "PUT /api/v2/attempt", method: "PUT", path: "/api/v2/attempt", body: (n) => attempt(n) },
  { name: "PUT /api/mastery", method: "PUT", path: "/api/mastery", body: (n) => mastery(n) },
  { name: "PUT /api/v2/progress", method: "PUT", path: "/api/v2/progress", body: () => ({ courseId: course, stageId, complete: true }) },
  { name: "PUT /api/v2/preferences", method: "PUT", path: "/api/v2/preferences", body: () => ({ activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 }) },
  { name: "PUT /api/v2/project", method: "PUT", path: "/api/v2/project", body: () => ({ projectId: "x", mode: "guided", completedTaskIds: [] }) },
  { name: "PUT /api/progress", method: "PUT", path: "/api/progress", body: () => ({ model: course, done: [0] }) },
  { name: "PUT /api/stats", method: "PUT", path: "/api/stats", body: () => ({ streak: 1, last: "2026-10-09" }) },
  { name: "PUT /api/placement", method: "PUT", path: "/api/placement", body: () => ({ band: "applied", score: 8, total: 15, completedDay: "2026-10-09", recommendedTopic: "ols" }) },
  { name: "DELETE /api/placement", method: "DELETE", path: "/api/placement", body: () => undefined },
  { name: "DELETE /api/progress", method: "DELETE", path: "/api/progress", body: () => undefined },
];

{
  const f = fakeD1();
  const LAB_WRITE = limiter(30);
  const env = { DB: f.D1, SESSION_SECRET, LAB_WRITE };
  const statuses = [];
  for (let i = 1; i <= 31; i++) {
    const r = await call(env, { path: "/api/v2/attempt", body: attempt(i) });
    statuses.push(r.res.status);
    if (i === 31) {
      eq(r.res.status, 429, "the 31st Lab mutation in the window answers 429");
      eq(r.body.error.code, "rate_limited", "the 429 carries the JSON error envelope");
      eq(r.res.headers.get("Retry-After"), "60", "the 429 names the period as Retry-After");
      eq(r.res.headers.get("Cache-Control"), "no-store", "the 429 is not cached");
      ok(/^application\/json/.test(r.res.headers.get("Content-Type")), "the 429 is JSON");
    }
  }
  deep(statuses.slice(0, 30), Array(30).fill(200), "the first 30 attempts in the window are accepted");
  eq(f.db.prepare("SELECT count(*) AS n FROM skill_attempts").get().n, 30, "the refused 31st attempt wrote nothing");
  deep([...new Set(LAB_WRITE.calls)], ["g_lab"], "the limiter key is the verified user id");
  const before = f.trips.length;
  const refused = await call(env, { path: "/api/v2/attempt", body: attempt(32) });
  eq(refused.res.status, 429, "the window stays closed");
  eq(f.trips.length, before, "a refused mutation makes no D1 round trip at all");
  const other = await call(env, { path: "/api/v2/attempt", body: attempt(1), sub: "g_other" });
  eq(other.res.status, 200, "another user is not charged for this user's flood");
  LAB_WRITE.reset();
  eq((await call(env, { path: "/api/v2/attempt", body: attempt(33) })).res.status, 200, "a new window admits the user again");
}

for (const m of MUTATIONS) {
  const f = fakeD1();
  const LAB_WRITE = limiter(0);
  const env = { DB: f.D1, SESSION_SECRET, LAB_WRITE };
  const r = await call(env, { method: m.method, path: m.path, body: m.body(1) });
  eq(r.res.status, 429, `${m.name} is behind the Lab write limiter`);
  eq(r.res.headers.get("Retry-After"), "60", `${m.name}: Retry-After`);
  eq(f.trips.length, 0, `${m.name}: a refused request reads and writes nothing`);
}

{
  const f = fakeD1();
  const LAB_WRITE = limiter(0);
  const env = { DB: f.D1, SESSION_SECRET, LAB_WRITE };
  for (const path of ["/api/progress", "/api/stats", "/api/mastery", "/api/placement", "/api/bootstrap", "/api/v2/bootstrap", "/api/me"]) {
    const r = await call(env, { method: "GET", path, body: undefined, generation: null });
    ok(r.res.status === 200, `GET ${path} is never limited (${r.res.status})`);
  }
  eq(LAB_WRITE.calls.length, 0, "reads do not touch the limiter");
}

{
  const f = fakeD1();
  const LAB_WRITE = limiter(0);
  const env = { DB: f.D1, SESSION_SECRET, LAB_WRITE };
  eq((await call(env, { path: "/api/v2/attempt", body: attempt(1), cookie: false })).res.status, 401, "an anonymous mutation is a 401 before the limiter");
  eq((await call(env, { path: "/api/v2/attempt", body: attempt(1), owner: "g_someone_else" })).res.status, 409, "a wrong owner is a 409 before the limiter");
  eq((await call(env, { path: "/api/v2/attempt", body: attempt(1), extra: { Origin: "https://evil.example" } })).res.status, 403, "a cross-origin mutation is a 403 before the limiter");
  eq(LAB_WRITE.calls.length, 0, "only an authenticated same-origin owner-matched mutation is counted");
}

{
  const down = { limit: async () => { throw new Error("limiter down"); } };
  for (const LAB_WRITE of [undefined, down, { limit: async () => undefined }]) {
    const f = fakeD1();
    const r = await call({ DB: f.D1, SESSION_SECRET, LAB_WRITE }, { path: "/api/v2/attempt", body: attempt(1) });
    eq(r.res.status, 200, "a missing, failing or silent limiter admits the write: the brake fails open");
  }
}

{
  const f = fakeD1();
  const env = { DB: f.D1, SESSION_SECRET, LAB_WRITE: limiter(1000) };
  const tables = ["skill_attempts", "mastery_attempts"];
  const old = easternInstant("2026-10-13", 3 * 60) - 10 * 24 * 60 * 60 * 1000;
  const insertSkill = f.db.prepare("INSERT INTO skill_attempts (user_id, attempt_id, skill_id, item_id, correct, hinted, attempt_day, applied, received_at) VALUES (?, ?, ?, ?, 1, 0, '2026-09-01', 1, ?)");
  const insertMastery = f.db.prepare("INSERT INTO mastery_attempts (user_id, attempt_id, item_id, correct, hinted, attempt_day, applied, received_at) VALUES (?, ?, ?, 1, 0, '2026-09-01', 1, ?)");
  f.db.exec("BEGIN");
  for (let i = 0; i < 3000; i++) {
    insertSkill.run("g_lab", "old-s-" + i, skillId, `${skillId}:v1`, old);
    insertMastery.run("g_lab", "old-m-" + i, reviewItem.id, old);
  }
  f.db.exec("COMMIT");
  const r1 = await call(env, { path: "/api/v2/attempt", body: attempt(1) });
  const r2 = await call(env, { path: "/api/mastery", body: mastery(1) });
  eq(r1.res.status, 200, "skill attempt accepted with 3,000 old rows stored");
  eq(r2.res.status, 200, "review attempt accepted with 3,000 old rows stored");
  eq(f.db.prepare("SELECT count(*) AS n FROM skill_attempts WHERE received_at < ?").get(Date.now() - 48 * 3600 * 1000).n, 3000, "the request path no longer prunes the ledger");
  eq(f.db.prepare("SELECT count(*) AS n FROM mastery_attempts WHERE received_at < ?").get(Date.now() - 48 * 3600 * 1000).n, 3000, "the request path no longer prunes the review ledger");

  const issued = f.trips.flatMap((t) => t.sqls);
  ok(!issued.some((sql) => /received_at\s*</.test(sql)), "no request-path statement ranges over received_at");
  const batches = f.trips.filter((t) => t.kind === "batch" && t.sqls.some((s) => /INTO (skill|mastery)_attempts/.test(s)));
  eq(batches.length, 2, "one batch per attempt");
  for (const b of batches) {
    for (const sql of b.sqls) {
      const bindCount = (sql.match(/\?/g) || []).length;
      const probe = f.db.prepare("EXPLAIN QUERY PLAN " + sql).all(...Array(bindCount).fill("g_lab"));
      for (const row of probe) {
        const m = /^(SCAN|SEARCH)\s+(skill_attempts|mastery_attempts)\b(.*)$/.exec(row.detail);
        if (!m) continue;
        ok(m[1] === "SEARCH" && /\(user_id=\? AND attempt_id=\?\)/.test(m[3]), `attempt statement reads by its primary key only: ${row.detail}`);
      }
    }
  }
  for (const t of tables) {
    const index = `${t}_by_received`;
    const plan = f.db.prepare(`EXPLAIN QUERY PLAN DELETE FROM ${t} WHERE received_at < ?`).all(0).map((r) => r.detail).join(" | ");
    ok(plan.includes(`USING INDEX ${index}`) && !/SCAN/.test(plan), `the prune of ${t} is a range seek on ${index}: ${plan}`);
    const names = f.db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name=?").all(index);
    eq(names.length, 1, `schema.sql creates ${index}`);
  }

  const tuesdayNight = easternInstant("2026-10-13", 3 * 60);
  f.db.prepare("UPDATE skill_attempts SET received_at=? WHERE attempt_id='a-1'").run(tuesdayNight - 60 * 1000);
  f.db.prepare("UPDATE mastery_attempts SET received_at=? WHERE attempt_id='m-1'").run(tuesdayNight - 60 * 1000);
  const before = f.trips.length;
  const background = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("no network in this suite"); };
  try {
    await worker.scheduled({ cron: "*/30 * * * *", scheduledTime: tuesdayNight }, env, { waitUntil: (p) => background.push(Promise.resolve(p).catch(() => {})) });
    await Promise.all(background);
  } finally { globalThis.fetch = realFetch; }
  const pruneBatches = f.trips.slice(before).filter((t) => t.kind === "batch" && t.sqls.some((s) => /DELETE FROM (skill|mastery)_attempts WHERE received_at/.test(s)));
  eq(pruneBatches.length, 2, "the 03:00 ET housekeeping firing prunes both ledgers, one batch each");
  for (const b of pruneBatches) {
    eq(b.sqls.length, 2, "a prune batch is the idempotent index statement and one DELETE");
    ok(/^CREATE INDEX IF NOT EXISTS/.test(b.sqls[0]), "the index is ensured before the range delete");
  }
  eq(f.db.prepare("SELECT count(*) AS n FROM skill_attempts WHERE attempt_id LIKE 'old-s-%'").get().n, 0, "old skill attempts are gone after the nightly prune");
  eq(f.db.prepare("SELECT count(*) AS n FROM mastery_attempts WHERE attempt_id LIKE 'old-m-%'").get().n, 0, "old review attempts are gone after the nightly prune");
  eq(f.db.prepare("SELECT count(*) AS n FROM mastery_attempts WHERE attempt_id='m-1'").get().n, 1, "a recent review attempt survives");
  eq(f.db.prepare("SELECT count(*) AS n FROM skill_attempts WHERE attempt_id='a-1'").get().n, 1, "a recent skill attempt survives");

  const noonFiring = f.trips.length;
  await worker.scheduled({ cron: "*/30 * * * *", scheduledTime: easternInstant("2026-10-13", 12 * 60) }, env, { waitUntil: (p) => background.push(Promise.resolve(p).catch(() => {})) });
  await Promise.all(background);
  eq(f.trips.slice(noonFiring).filter((t) => t.sqls.some((s) => /_attempts WHERE received_at/.test(s))).length, 0, "the prune runs only in the 03:00 ET firing");
}

{
  const f = fakeD1({ schema: null });
  const background = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("no network in this suite"); };
  try {
    await worker.scheduled({ cron: "*/30 * * * *", scheduledTime: easternInstant("2026-10-13", 3 * 60) }, { DB: f.D1, SESSION_SECRET }, { waitUntil: (p) => background.push(Promise.resolve(p).catch(() => {})) });
    await Promise.all(background);
  } finally { globalThis.fetch = realFetch; }
  ok(true, "a database with neither ledger table yet does not fail the housekeeping firing");
}

{
  const f = fakeD1({ schema: null });
  const env = { DB: f.D1, SESSION_SECRET, LAB_WRITE: limiter(1000) };
  const r = await call(env, { path: "/api/mastery", body: mastery(1) });
  eq(r.res.status, 200, "a database that predates the ledger creates it on first use");
  const idx = f.db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='mastery_attempts_by_received'").all();
  eq(idx.length, 1, "the first-use schema creates the received_at index for the review ledger");
  const s = await call(env, { path: "/api/v2/attempt", body: attempt(1) });
  eq(s.res.status, 200, "a database that predates the academy tables creates them on first use");
  eq(f.db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='skill_attempts_by_received'").all().length, 1, "the first-use schema creates the received_at index for the skill ledger");
}

{
  const CLIENT = ["course-catalog", "stage-catalog", "skill-catalog", "review-catalog", "project-catalog", "storage", "mastery", "skill-mastery", "gamify", "auth"];
  const SOURCE = Object.fromEntries(CLIENT.map((name) => [name, readFileSync(new URL(`../assets/js/${name}.js`, import.meta.url), "utf8")]));
  const TODAY = new Date().toISOString().slice(0, 10), CHOSEN = { activePathId: "causal", sessionMinutes: 45, weeklyGoalMinutes: 300 }, PLAIN = { activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 };
  const site = () => { const f = fakeD1(), LAB_WRITE = limiter(30); return { f, LAB_WRITE, env: { DB: f.D1, SESSION_SECRET, LAB_WRITE, ASSETS: { fetch: async () => new Response("", { status: 404 }) } } }; };
  const lit = (records) => Object.values(records).filter((m) => m.level > 0).length;
  async function visit(place, disk, sub = null, { edits = {}, mute = null, say = null } = {}) {
    const cookie = sub ? "session=" + (await tokenFor(sub)) : "", doc = new EventTarget(), bus = new EventTarget(), sent = [], shown = [];
    const el = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, append() {}, appendChild() {}, addEventListener() {} });
    Object.assign(doc, { visibilityState: "visible", hidden: false, readyState: "complete", body: el(), documentElement: el(), createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] });
    const box = vm.createContext({ console, Intl, Date, URL, Event, CustomEvent, EventTarget, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, crypto: globalThis.crypto, TextEncoder, TextDecoder, document: doc, location: new URL(ORIGIN + "/lab/"), navigator: { onLine: true, language: "en" }, matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: { getItem: (k) => (disk.has(k) ? disk.get(k) : null), setItem: (k, v) => { disk.set(k, String(v)); }, removeItem: (k) => { disk.delete(k); }, key: (i) => [...disk.keys()][i] ?? null, get length() { return disk.size; } },
      addEventListener: bus.addEventListener.bind(bus), removeEventListener: bus.removeEventListener.bind(bus), dispatchEvent: bus.dispatchEvent.bind(bus),
      fetch: async (url, o = {}) => {
        const method = o.method || "GET", headers = new Headers(o.headers || {});
        if (method === "PUT") shown.push({ lit: lit(box.IEWTStorage.skillMastery()), known: lit(box.IEWTStorage.mastery()) });
        if (mute && mute(method, url)) throw new TypeError("no line");
        if (cookie) headers.set("cookie", cookie);
        headers.set("Origin", ORIGIN); headers.set("Sec-Fetch-Site", "same-origin");
        const res = await worker.fetch(new Request(ORIGIN + url, { method, headers, body: o.body }), place.env, { waitUntil: (p) => Promise.resolve(p).catch(() => {}) });
        sent.push([method, url, res.status].join(" "));
        return say ? say(url, res) : res;
      } });
    box.window = box.self = box;
    for (const name of CLIENT) vm.runInContext((edits[name] || []).reduce((src, [from, to]) => { assert.equal(src.split(from).length, 2, `the planted change needs exactly one ${JSON.stringify(from)} in ${name}.js`); return src.replace(from, () => to); }, SOURCE[name]), box, { filename: name + ".js" });
    await box.Auth.whenReady();
    const S = box.IEWTStorage, plain = (v) => JSON.parse(JSON.stringify(v));
    shown.push({ lit: lit(S.skillMastery()), known: lit(S.mastery()) });
    return { box, S, sent, shown, has: () => ({ lessons: Object.values(S.progress()).reduce((n, c) => n + c.done.length, 0), lit: lit(S.skillMastery()), known: lit(S.mastery()), choice: plain(S.preferences()), placed: !!S.placement(), streak: box.Gamify.get().streak }), waits: () => S.skillOutbox().length + S.masteryOutbox().length };
  }
  const row = (place, sub) => { const r = place.f.db.prepare("SELECT active_path_id AS activePathId, session_minutes AS sessionMinutes, weekly_goal_minutes AS weeklyGoalMinutes FROM learning_preferences WHERE user_id=?").get(sub); return r ? { ...r } : null; };
  const stored = (place, sub) => ({ skills: place.f.db.prepare("SELECT COUNT(*) AS n FROM skill_mastery WHERE user_id=?").get(sub).n, reviews: place.f.db.prepare("SELECT COUNT(*) AS n FROM mastery WHERE user_id=?").get(sub).n, lessons: place.f.db.prepare("SELECT done_json FROM progress WHERE user_id=?").all(sub).reduce((n, r) => n + JSON.parse(r.done_json).length, 0) });
  async function reader(place, share, courses, reviews = 0) {
    const disk = new Map(), d = await visit(place, disk);
    d.S.setProgress(Object.fromEntries(Object.entries(share).map(([id, n]) => [id, { done: Array.from({ length: n }, (_, i) => i) }])));
    d.S.setPreferences(CHOSEN);
    if (courses.length) {
      d.S.setGamify({ points: 1, streak: 9, last: TODAY });
      d.S.setPlacement({ band: "applied", score: 9, total: 15, completedDay: "2026-12-02", recommendedTopic: "did" });
    }
    for (const k of d.box.SKILL_CATALOG.filter((s) => courses.includes(s.courseId))) await d.box.Auth.recordSkillAttempt(k.id, k.id + ":v1", { correct: true, hinted: false });
    for (const it of REVIEW_ITEMS.slice(0, reviews)) await d.box.Auth.recordMasteryAttempt(it.id, { correct: true, hinted: false });
    return { disk, own: d.has(), stars: d.box.SKILL_CATALOG.filter((s) => courses.includes(s.courseId)).length };
  }
  const MANY = [{ foundations: 32, ols: 20, iv2sls: 31, did: 14, panel: 10 }, ["foundations", "ols", "iv2sls", "did", "panel"], 6];

  const WORLDS = {
    async "the first sign-in of a reader with 107 lessons"(o = {}) {
      const place = site(), { disk, own, stars } = await reader(place, ...MANY), first = await visit(place, disk, "g_many", o);
      assert.ok(own.lessons === 107 && stars >= 35 && own.lit === stars && own.known === 6, `the reader has something to lose (${JSON.stringify(own)})`);
      assert.deepEqual(first.has(), own, "after the first sign-in the page shows what it showed before it");
      assert.ok(first.shown.every((s) => s.lit === own.lit && s.known === own.known), `and at every moment of it: what waits to be sent stays lit (${[...new Set(first.shown.map((s) => `${s.lit} and ${s.known}`))].join(", ")} of ${own.lit} and ${own.known})`);
      assert.deepEqual(row(place, "g_many"), CHOSEN, "the choices of the reader are stored in the first minute");
      assert.equal(first.sent.filter((s) => s.startsWith("PUT /api/v2/progress")).length, 0, "lessons the account has just taken are not sent again one by one");
      place.LAB_WRITE.reset();
      let next = await visit(place, disk, "g_many", o);
      for (let minute = 2; minute < 5 && next.waits(); minute++) { place.LAB_WRITE.reset(); next = await visit(place, disk, "g_many", o); }
      assert.deepEqual([next.has(), next.waits()], [own, 0], "a few minutes later nothing waits any more");
      assert.deepEqual([stored(place, "g_many"), row(place, "g_many")], [{ skills: stars, reviews: 6, lessons: 107 }, CHOSEN], "and the account holds every lesson, every answer and the choices");
    },
    async "a second device that is only opened"(o = {}) {
      const place = site(), { disk, own } = await reader(place, { ols: 8 }, ["ols"]), far = new Map();
      await visit(place, disk, "g_two", o); place.LAB_WRITE.reset();
      const other = await visit(place, far, "g_two", o);
      assert.deepEqual(row(place, "g_two"), CHOSEN, "what an account holds is never overwritten by a device that has just met it");
      assert.deepEqual(other.has().choice, CHOSEN, "the second device takes the choices over");
      assert.deepEqual((await visit(place, disk, "g_two", o)).has(), own, "and the first one keeps them");
    },
    async "choices made before the first lesson"(o = {}) {
      const place = site(), { disk } = await reader(place, {}, []), first = await visit(place, disk, "g_new", o);
      assert.deepEqual([first.has().choice, row(place, "g_new")], [CHOSEN, CHOSEN], "a reader who has only chosen a path keeps it when he signs in");
    },
    async "a first sign-in whose line breaks at the choices"(o = {}) {
      const place = site(), { disk } = await reader(place, { ols: 8 }, ["ols"]);
      await visit(place, disk, "g_line", { ...o, mute: (method, url) => method === "PUT" && url === "/api/v2/preferences" });
      await visit(place, new Map(), "g_line", o);
      assert.equal(row(place, "g_line"), null, "a device with nothing chosen stores no choice");
      assert.deepEqual([(await visit(place, disk, "g_line", o)).has().choice, row(place, "g_line")], [CHOSEN, CHOSEN], "the choices go up at the next visit");
    },
    async "an account that refuses every write for a while"(o = {}) {
      const place = site(), { disk, own, stars } = await reader(place, ...MANY);
      place.LAB_WRITE.limit = async () => ({ success: false });
      const shut = await visit(place, disk, "g_shut", o);
      assert.ok(shut.sent.some((s) => s.endsWith(" 429")), "the account did refuse");
      assert.deepEqual(shut.has(), own, "the page shows everything it showed before");
      assert.deepEqual((await visit(place, disk, "g_shut", o)).has(), own, "and so it does at the next visit");
      Object.assign(place.LAB_WRITE, limiter(1000));
      assert.deepEqual((await visit(place, disk, "g_shut", o)).has(), own, "once it takes them again nothing is missing");
      assert.deepEqual([stored(place, "g_shut"), row(place, "g_shut")], [{ skills: stars, reviews: 6, lessons: 107 }, CHOSEN], "on either side");
    },
  };
  for (const [name, world] of Object.entries(WORLDS)) { await world(); checks++; }

  const quiet = { say: async (url, res) => { if (url !== "/api/v2/bootstrap") return res; const { preferencesStored, ...rest } = await res.json(); assert.equal(typeof preferencesStored, "boolean", "the Worker says whether an account holds choices"); return Response.json(rest); } };
  const [many, second, early, line, shut] = Object.keys(WORLDS);
  let caught = 0;
  for (const [what, name, o] of [
    ["a device that trusts itself before the account", second, { edits: { auth: [['stored = typeof payload.preferencesStored === "boolean" ? payload.preferencesStored : accountScopeExisted;', "stored = accountScopeExisted;"]] } }],
    ["a Worker that does not say whether choices are stored", second, quiet],
    ["a device that stores the choices it was never given", line, { edits: { auth: [["const settled = stored || Object.keys(own).every(", "const settled = stored || [0].some("]] } }],
    ["a sky that goes dark until its answers are taken", many, { edits: { auth: [['    keepWaiting("skills", known);\n    for (', "    store.setSkillMastery(known);\n    for ("]] } }],
    ["reviews that are forgotten until they are taken", shut, { edits: { auth: [['    keepWaiting("mastery", known);\n    for (', "    store.setMastery(known);\n    for ("]] } }],
    ["one answer taken that puts the others out", many, { edits: { auth: [['        known[event.skillId] = payload.record;\n        store.removeSkillAttempt(event.attemptId);\n        keepWaiting("skills", known);', "        known[event.skillId] = payload.record;\n        store.removeSkillAttempt(event.attemptId);\n        store.setSkillMastery(known);"]] } }],
    ["lessons sent one by one after they were taken together", many, { edits: { auth: [["|| carried(courseId, stageId)) continue;", ") continue;"]] } }],
    ["choices left behind when there is no lesson yet", early, { edits: { storage: [["} else if (JSON.stringify(anonymousPreferences) !== JSON.stringify(cleanPreferences({}))) {", "} else if (false) {"]] } }],
  ]) {
    let error = null;
    try { await WORLDS[name](o); } catch (e) { error = e; }
    ok(error && error.code === "ERR_ASSERTION" && !/planted change/.test(error.message), `a planted wrong build fails: ${what}${error ? ` (${error.message.split("\n")[0]})` : " (nothing failed)"}`);
    caught++;
  }
  console.log(`  the account: ${Object.keys(WORLDS).length} worlds, ${caught} planted wrong builds caught`);
}

console.log(`✓ lab-write: ${checks} checks`);
