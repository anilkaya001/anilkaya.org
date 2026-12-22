import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { COURSE_STAGE_BY_ID } from "../shared/stage-manifest.js";
import { SKILL_BY_ID } from "../shared/skill-manifest.js";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const SOURCE = read("assets/js/lab-sky.js"), FIXTURE = JSON.parse(read("tests/fixtures-sky.json"));
let checks = 0;
const say = (fine, words) => { checks++; assert(fine, words); };
const near = (a, b, words, within = 1e-9) => say(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= within, `${words}: ${a} against ${b}`);

function boot(edits = []) {
  let source = SOURCE;
  for (const [from, to] of edits) {
    assert.equal(source.split(from).length, 2, `the planted build no longer applies exactly once: ${from}`);
    source = source.replace(from, () => to);
  }
  const box = vm.createContext({ console });
  vm.runInContext(source, box, { filename: "lab-sky.js" });
  return vm.runInContext("globalThis.__LabSkyTest", box);
}

function shelf(...files) {
  const window = { TOPIC_META: undefined };
  window.window = window;
  const box = vm.createContext(window);
  for (const file of files) vm.runInContext(read(file), box, { filename: file });
  return window;
}

const KEPT = shelf("assets/js/course-catalog.js", "assets/js/skill-catalog.js");
const COURSES = KEPT.TOPIC_META, SKILLS = KEPT.SKILL_CATALOG, GRAPH = JSON.parse(read("assets/data/skill-graph.json")).skills;
const LESSONS = {};
for (const lesson of Object.values(COURSE_STAGE_BY_ID)) (LESSONS[lesson.courseId] ||= [])[lesson.index] = lesson;

const SIZES = [
  ...[[1024, 768], [1180, 820], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440]].map(([W, H]) => ({ name: `${W}x${H}`, kind: "wide", W, box: { x: 0, y: 52, w: W, h: H - 232 } })),
  ...[[320, 322], [360, 380], [390, 400], [414, 430], [430, 460], [768, 520], [1024, 700]].map(([W, h]) => ({ name: `${W} tall`, kind: "tall", W, box: { x: 10, y: 62, w: W - 20, h } })),
];
const dense = (list, step = 4) => {
  const out = [];
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j <= n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
  }
  return out;
};
const away = ([x, y], [l, t, r, b]) => Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b));
const length = (path) => path.split("M").filter(Boolean).reduce((sum, part) => { const p = part.split("L").map((s) => s.split(" ").map(Number)); return sum + p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0); }, 0);

const BATTERY = {
  curves(S) {
    say(S.COURSES.length === 12 && S.COURSES.every((id) => FIXTURE.curves[id]), "twelve courses have a shape");
    for (const id of S.COURSES) {
      const own = FIXTURE.curves[id], fig = S.FIGURES[id], steps = own.steps;
      own.u.forEach((u, i) => {
        const [x, y] = S.SHAPES[id].at(u);
        near(x, own.raw[i][0], `${id}: across at ${u}`); near(y, own.raw[i][1], `${id}: up at ${u}`);
        const seg = Math.floor(i / 3), p = fig.segs[seg][(i % 3) * steps / 2];
        near(p[0], own.points[i][0], `${id}: drawn across at ${u}`); near(p[1], own.points[i][1], `${id}: drawn up at ${u}`);
      });
      fig.stars.forEach((p, k) => { near(p[0], own.stars[k][0], `${id}: star ${k + 1} across`); near(p[1], own.stars[k][1], `${id}: star ${k + 1} up`); });
      say(fig.segs.length === 7 && fig.stars.length === 7, `${id}: seven stars, seven ways`);
      fig.segs.forEach((seg, k) => { if (k) near(Math.hypot(seg[0][0] - fig.segs[k - 1].at(-1)[0], seg[0][1] - fig.segs[k - 1].at(-1)[1]), 0, `${id}: the way to star ${k + 1} leaves from star ${k}`); });
    }
  },
  claims(S) {
    const [a, b] = S.leastSquares(S.OBS);
    near(a, FIXTURE.ols.params[0], "OLS intercept"); near(b, FIXTURE.ols.params[1], "OLS slope");
    const fig = S.FIGURES.ols, miss = fig.stars.map((p, k) => p[1] - fig.feet[k][1]);
    near(miss.reduce((s, v) => s + v, 0), 0, "the residual stems of the OLS constellation add to nothing");
    near(miss.reduce((s, v, k) => s + v * fig.stars[k][0], 0), 0, "and have nothing to do with where the stars stand");
    fig.stars.forEach((p, k) => near(p[0], fig.feet[k][0], `stem ${k + 1} is vertical`));
    FIXTURE.var.impulse.forEach((v, h) => near(S.SHAPES.var.at(h + 1)[1], v, `VAR: the response after ${h} steps`));
    const path = S.garch(S.SHOCKS);
    FIXTURE.financial.returns.forEach((v, i) => near(path[i], v, `GARCH: return ${i + 1}`));
    const saw = S.FIGURES.panel, node = (i) => (i < 7 ? saw.segs[i][0] : saw.segs[6].at(-1)), inside = [0, 2, 4, 6].map((i) => node(i + 1)[1] - node(i)[1]);
    say(FIXTURE.panel.within < 0 && FIXTURE.panel.pooled > 0, "the reference says every pair falls while the whole climbs");
    say(inside.every((d) => d > 0) && node(7)[1] < node(0)[1] && node(6)[1] < node(4)[1] && node(4)[1] < node(2)[1] && node(2)[1] < node(0)[1], "Panel: every pair falls while the whole climbs");
    const did = S.FIGURES.did, flat = did.segs[0][0][1];
    say([1, 2, 3].every((k) => Math.abs(did.stars[k - 1][1] - flat) < 1e-12) && [4, 5, 6, 7].every((k) => did.stars[k - 1][1] < (k > 4 ? did.stars[k - 2][1] : flat)), "DiD: three quiet leads, then an effect that grows");
    const valley = S.FIGURES.gmm.stars.map((p) => p[1]), summit = Math.min(...S.FIGURES.mle.segs.flat().map((p) => p[1]));
    say(Math.max(...valley) === valley[3], "GMM: the lowest point is the fourth star");
    near(summit, -0.5 / S.SHAPES.mle.ar, "Likelihood: the summit is inside the picture", 1e-4);
    const ends = S.FIGURES.logit.stars;
    say(ends.every((p, k) => !k || p[1] < ends[k - 1][1]), "Logit never turns back");
    const fan = S.FIGURES.forecast, top = fan.segs[4], low = fan.segs[6], wide = top.map((p, i) => low[low.length - 1 - i][1] - p[1]);
    say(wide.every((v, i) => !i || v > wide[i - 1]), "Forecasting: the interval widens with time");
    for (const id of S.COURSES) say(typeof S.SAID[id] === "string" && S.SAID[id].split(/[.:]\s+|\.$/).filter(Boolean).every((part) => part.split(/\s+/).length <= 14) && typeof S.NAMES[id] === "string", `${id}: a name and one short sentence`);
  },
  lessons(S) {
    let all = 0;
    for (const id of S.COURSES) {
      const own = LESSONS[id];
      all += own.length;
      say(S.LESSONS[id].length === own.length && S.MINUTES[id].length === own.length, `${id}: every lesson has a skill and a length`);
      own.forEach((lesson, i) => {
        say(SKILL_BY_ID[lesson.skillIds[0]].order === Number(S.LESSONS[id][i]), `${id}: lesson ${i + 1} belongs to the skill the manifest says`);
        say(parseInt(S.MINUTES[id][i], 36) === lesson.estimatedMinutes, `${id}: lesson ${i + 1} is as long as the manifest says`);
      });
      for (let k = 1; k <= 7; k++) say(S.LESSONS[id].includes(String(k)), `${id}: a lesson leads to star ${k}`);
    }
    say(all === 365, "365 lessons");
  },
  edges(S) {
    const list = S.edges(COURSES, SKILLS), real = new Set(GRAPH.flatMap((s) => s.prerequisiteSkillIds.map((need) => need + ">" + s.id)));
    say(list.length === 88 && real.size === 88, `88 edges, not ${list.length}`);
    for (const e of list) say(real.has(e.from + ">" + e.to), `${e.from} to ${e.to} stands in the skill graph`);
    say(list.filter((e) => e.inside).length === 72, "72 of them run along the constellations");
    const depth = (id) => Math.max(0, ...(COURSES.find((c) => c.id === id).prerequisites || []).map((need) => 1 + depth(need)));
    for (const id of S.COURSES) say(S.DEPTH[id] === depth(id), `${id}: as deep as its prerequisites`);
  },
  light(S) {
    const at = (mastery, progress, today = "2026-12-22") => S.lightOf(COURSES, SKILLS, { mastery, progress, today });
    const none = at({}, {});
    say(Object.keys(none.stars).length === 84 && Object.values(none.stars).every((s) => !s.lit && !s.due && !s.tried && s.level === 0 && s.done === 0 && s.of > 0), "a new reader's sky is dark");
    say(Object.values(none.stars).reduce((n, s) => n + s.of, 0) === 365, "every lesson counts for one star");
    const record = (level, dueDay) => ({ level, dueDay, attempts: 1, correct: 1 });
    const some = at({ "ols.t-inference": record(3, "2026-12-22"), "ols.matrix-estimator": record(5, "2026-12-23"), "ols.gauss-markov": record(0, "2026-12-01"), "no.such": record(5, "2026-12-01") }, { ols: { done: [0, 2, 19, 99] }, nothing: { done: [1] } });
    const star = (id) => some.stars["ols." + id];
    say(star("t-inference").level === 3 && star("t-inference").lit && star("t-inference").due, "a skill due today is lit and due");
    say(star("matrix-estimator").level === 5 && !star("matrix-estimator").due, "one due tomorrow is not due");
    say(!star("gauss-markov").lit && star("gauss-markov").due, "a skill once missed is due and dark");
    say(star("least-squares-geometry").done === 2 && !star("least-squares-geometry").lit, "finished lessons light the way, not the star");
    say(star("robust-standard-errors").done === 1 && some.lessons.ols.filter((l) => l.done).length === 3, "a lesson that does not exist lights nothing");
    say(Object.values(some.stars).filter((s) => s.lit).length === 2, "nothing else is lit");
  },
  ways(S) {
    const road = S.along([[0, 0], [30, 40], [30, 90]], 4);
    near(road.L, 100, "a way is as long as its parts");
    road.far.forEach((d, i) => near(d, 20 * (i + 1), `lesson ${i + 1} stands at its share of the way`));
    const runs = (list) => S.runsOf(list, road).map((r) => r.map(Math.round));
    const same = (got, want, words) => { say(JSON.stringify(got) === JSON.stringify(want), `${words}: ${JSON.stringify(got)}`); };
    same(runs([false, false, false, false]), [], "nothing done, nothing lit");
    same(runs([true, false, false, false]), [[0, 20]], "the first lesson lights the first step");
    same(runs([false, false, true, false]), [[40, 60]], "a lesson out of order lights its own step");
    same(runs([true, true, false, true]), [[0, 40], [60, 80]], "a gap stays dark");
    same(runs([true, true, true, true]), [[0, 100]], "all lessons reach the star");
    const cut = S.cut([[0, 0], [30, 40], [30, 90]], road.cum, 25, 75).map((p) => p.slice(0, 2).map(Math.round));
    same(cut, [[15, 20], [30, 40], [30, 65]], "a piece of a way keeps its corner");
    for (const id of S.COURSES) {
      const n = S.LESSONS[id].length, all = Array.from({ length: n }, (_, i) => i), whole = S.mark(id, all, 56, 30), dark = S.mark(id, [], 56, 30), line = length(whole.base.split("M").slice(0, 2).join("M"));
      say(dark.lit === "" && dark.base === whole.base, `${id}: the mark of a course not begun is dark`);
      near(length(whole.lit), line, `${id}: the mark of a finished course is lit from end to end`, 0.02 * line);
      const two = S.mark(id, [0, 1], 56, 30), first = Number(S.LESSONS[id][0]);
      say(length(two.lit) > 0 && length(two.lit) < 0.35 * line && first === 1, `${id}: two lessons light a small part`);
      const xs = whole.base.replace(/[ML]/g, " ").trim().split(/\s+/).map(Number);
      say(xs.every((v, i) => v >= -0.01 && v <= (i % 2 ? 30.01 : 56.01)), `${id}: the mark stays in its box`);
    }
  },
  room(S) {
    for (const { name, kind, W, box } of SIZES) {
      const P = S.placed(box.w, box.h, kind, box), lines = Object.fromEntries(S.COURSES.map((id) => [id, dense(P[id].segs.flat()).concat(P[id].stars)]));
      say(JSON.stringify(P) === JSON.stringify(S.placed(box.w, box.h, kind, box)), `${name}: the same sky twice`);
      for (const id of S.COURSES) {
        const q = P[id], wide = S.NAMES[id].length * 6.2 + 4, top = q.cy + q.h / 2 + (kind === "tall" ? 9 : 15), tag = [q.cx - wide / 2, top, q.cx + wide / 2, top + 14];
        say(lines[id].every(([x, y]) => x >= 0 && x <= W && y >= box.y && y <= box.y + box.h), `${name}: ${id} stands inside the sky`);
        say(tag[0] >= 0 && tag[2] <= W && tag[3] <= box.y + box.h + 12, `${name}: the name of ${id} stands inside`);
        for (const other of S.COURSES) {
          if (other === id) continue;
          const close = Math.min(...lines[other].map((p) => away(p, tag)));
          say(close >= 3, `${name}: the name of ${id} keeps off ${other} (${close.toFixed(1)} px)`);
          if (other > id) { let low = Infinity; for (const p of lines[id]) for (const o of lines[other]) low = Math.min(low, Math.hypot(p[0] - o[0], p[1] - o[1])); say(low >= 12, `${name}: ${id} and ${other} keep apart (${low.toFixed(1)} px)`); }
        }
        const stars = P[id].stars, closest = Math.min(...stars.flatMap((p, i) => stars.slice(i + 1).map((o) => Math.hypot(p[0] - o[0], p[1] - o[1]))));
        say(closest >= 7, `${name}: the stars of ${id} can be told apart (${closest.toFixed(1)} px)`);
      }
    }
    const box = { x: 0, y: 52, w: 1440, h: 668 }, free = S.placed(1440, 668, "wide", box), keep = { right: 560, bottom: free.foundations.cy - free.foundations.h / 2 + 40 }, tight = S.placed(1440, 668, "wide", box, keep);
    say(tight.foundations.cy - tight.foundations.h / 2 >= keep.bottom - 0.01, "a constellation under the words makes room for them");
    near(tight.foundations.cy + tight.foundations.h / 2, free.foundations.cy + free.foundations.h / 2, "and keeps its foot");
    near(tight.foundations.w / tight.foundations.h, free.foundations.w / free.foundations.h, "and its shape");
    say(["mle", "var", "coint"].every((id) => tight[id].cy === free[id].cy && tight[id].w === free[id].w), "the others do not move");
    const least = S.placed(1440, 668, "wide", box, { right: 560, bottom: 700 });
    say(least.foundations.w >= 0.5 * free.foundations.w, "it never becomes a speck");
  },
};
const judge = (S) => { for (const check of Object.values(BATTERY)) check(S); };

const provenance = FIXTURE.provenance;
assert.equal(provenance.sha256, createHash("sha256").update(readFileSync(new URL("gen-sky-fixtures.py", import.meta.url))).digest("hex"), "tests/fixtures-sky.json was not written by the generator that stands here");
assert(provenance.numpy && provenance.scipy && provenance.statsmodels, "the fixture names its versions");
judge(boot());

const page = read("lab/index.html"), light = vm.createContext({ console });
vm.runInContext(read("assets/js/light.js"), light);
const ideas = vm.runInContext("globalThis.__LightTest.IDEAS", light), cards = [...page.matchAll(/<div class="lb-idea" data-course="([a-z0-9]+)"><a class="lb-play" href="([^"]+)#play" data-play="([a-z0-9]+)" aria-label="Play the idea of ([^"]+)">[\s\S]*?<a class="model-card" href="([^"]+)"><h3>([^<]+)<\/h3><p class="lb-meta"><span class="model-card__badge">([^<]+)<\/span> <span>(\d+) lessons<\/span>/g)];
assert.equal(cards.length, 12, "twelve ideas stand in the page without a script");
for (const [, id, play, film, spoken, href, title, level, lessons] of cards) {
  const topic = COURSES.find((c) => c.id === id), idea = ideas.find((i) => i.id === id);
  assert.deepEqual([play, film, spoken, href, title, level, Number(lessons)], [`/lab/${topic.slug}/`, id, idea.title, `/lab/${topic.slug}/`, idea.title, topic.level, topic.stages], `${id}: the card says what the catalogue and the film say`);
  checks++;
}

{
  const held = new Map(), window = { localStorage: { getItem: (k) => (held.has(k) ? held.get(k) : null), setItem: (k, v) => held.set(k, String(v)), removeItem: (k) => held.delete(k) }, document: { dispatchEvent() {}, addEventListener() {} }, addEventListener() {}, CustomEvent: class {}, Event: class {}, console };
  window.window = window;
  const box = vm.createContext(window);
  for (const file of ["assets/js/course-catalog.js", "assets/js/skill-catalog.js", "assets/js/stage-catalog.js", "assets/js/storage.js"]) vm.runInContext(read(file), box, { filename: file });
  const store = window.IEWTStorage, plain = (value) => JSON.parse(JSON.stringify(value));
  const key = store.KEYS.skySeenPrefix + "anonymous";
  assert.equal(store.skySeen(), null, "a new reader has seen no sky");
  store.setSkySeen({ done: { ols: "1100", nothing: "1", did: "12", mle: 3 }, level: { "ols.t-inference": 4, "ols.gauss-markov": 0, "ols.robust-standard-errors": 9, "<b>": 2 } });
  assert.deepEqual(plain(store.skySeen()), { done: { ols: "1100" }, level: { "ols.t-inference": 4 } }, "only marks of real courses and levels of real size are kept");
  assert.deepEqual(plain(JSON.parse(held.get(key))), { version: 1, owner: "anonymous", value: { done: { ols: "1100" }, level: { "ols.t-inference": 4 } } });
  for (const broken of ["{", "null", JSON.stringify({ version: 1, owner: "anonymous", value: { done: [], level: {} } }), JSON.stringify({ version: 1, owner: "someone", value: { done: {}, level: {} } }), JSON.stringify({ version: 9, owner: "anonymous", value: { done: {}, level: {} } })]) {
    held.set(key, broken);
    const again = vm.createContext({ ...window, window: undefined });
    again.window = again;
    for (const file of ["assets/js/course-catalog.js", "assets/js/skill-catalog.js", "assets/js/stage-catalog.js", "assets/js/storage.js"]) vm.runInContext(read(file), again, { filename: file });
    assert.equal(again.IEWTStorage.skySeen(), null, `a damaged record reads as nothing seen: ${broken.slice(0, 40)}`);
    checks++;
  }
  checks += 3;
}

const WRONG = [
  ["a bell that is not the normal density", [["Math.exp(-z * z / 2)", "Math.exp(-z * z / 3)"]]],
  ["a line that is not least squares", [["mx = (n + 1) / 2, my", "mx = n / 2, my"]]],
  ["a star that is not the observation", [["star: (k) => [k, OBS[k - 1]]", "star: (k) => [k, LINE[0] + LINE[1] * k]"]]],
  ["a response one step late", [["0.8 ** (u - 1)", "0.8 ** u"]]],
  ["an effect before the law", [["u <= 3 ? 0 : 1 - 0.42 ** (u - 3)", "u <= 2 ? 0 : 1 - 0.42 ** (u - 2)"]]],
  ["a curve that is not logistic", [["1 / (1 + Math.exp(-x))", "0.5 + Math.atan(x) / Math.PI"]]],
  ["another likelihood", [["Math.log(l) - l]", "Math.log(l) - l * l]"]]],
  ["a variance that forgets the return", [["alpha * r * r", "alpha * e * e"]]],
  ["an interval that widens in a straight line", [["SPREAD * Math.sqrt(Math.max(0, t - ORIGIN))", "SPREAD * Math.max(0, t - ORIGIN)"]]],
  ["a pair that climbs", [["[2.7, 0.88], [3.7, 0.54]", "[2.7, 0.54], [3.7, 0.88]"]]],
  ["a sky upside down", [["(0.5 - (y - y0) / (y1 - y0)) / s.ar", "((y - y0) / (y1 - y0) - 0.5) / s.ar"]]],
  ["a braid that comes apart", [["(3, 1)[1], strand(3, -1)[1], u - 3", "(3, 1)[1], strand(3, 1)[1], u - 3"]]],
  ["a lesson on another skill's way", [['ols: "12121343456565677777"', 'ols: "12121343456565677776"']]],
  ["a lesson of another length", [['ols: "6a8536a556a85556a535"', 'ols: "6a8536a556a85556a536"']]],
  ["an edge from the first star of a course", [["order[need][order[need].length - 1]", "order[need][0]"]]],
  ["an edge that is not drawn", [["if (i) out.push({ from: list[i - 1]", "if (i > 1) out.push({ from: list[i - 1]"]]],
  ["a course nearer than its prerequisites", [["gmm: 2, coint: 2", "gmm: 1, coint: 2"]]],
  ["a skill due today that waits until tomorrow", [["m.dueDay <= today", "m.dueDay < today"]]],
  ["a star lit by a wrong answer", [["lit: level > 0", "lit: tried"]]],
  ["a lesson that lights nothing", [["done: done.has(index)", "done: done.has(index + 1)"]]],
  ["a step that begins where it ends", [["from = j ? road.far[j - 1] : 0", "from = road.far[j]"]]],
  ["a finished way that stops short of its star", [["whole ? road.L : last", "last"]]],
  ["a gap painted over", [["if ((!lit || j === done.length - 1) && from !== null)", "if (j === done.length - 1 && from !== null)"]]],
  ["a cut that loses its corner", [["if (cum[i] > a && cum[i] < b) out.push(list[i])", "if (cum[i] > b) out.push(list[i])"]]],
  ["a mark lit by the lessons not done", [["[held.has(index)]", "[!held.has(index)]"]]],
  ["two constellations on one place", [["iv2sls: [0.482, 0.49, 162]", "iv2sls: [0.42, 0.72, 162]"]]],
  ["a phone's name under another shape", [["gmm: [0.5, 0.095, 78]", "gmm: [0.5, 0.17, 78]"]]],
  ["a phone's sky wider than the phone", [["financial: [0.84, 0.095, 108]", "financial: [0.9, 0.095, 128]"]]],
  ["words with a constellation behind them", [["const less = Math.max(0.55, 1 - over / (2 * half)); cy += half * (1 - less); k *= less;", ""]]],
  ["a constellation that leaves its place for the words", [["cy += half * (1 - less); k *= less;", "cy += over;"]]],
];
let caught = 0;
for (const [name, edits] of WRONG) {
  const S = boot(edits);
  let failure = null;
  try { judge(S); } catch (error) { failure = error; }
  assert(failure, `the planted build passes: ${name}`);
  assert.equal(failure.code, "ERR_ASSERTION", `the planted build crashed instead of failing a check: ${name}: ${failure.stack}`);
  caught++;
}

console.log(`lab-sky ok: ${checks} checks, ${SIZES.length} sizes, ${caught} planted wrong builds caught`);
