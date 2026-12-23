import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { COURSE_STAGE_BY_ID } from "../shared/stage-manifest.js";
import { SKILL_BY_ID } from "../shared/skill-manifest.js";
import { COUNT, shelf as catalogue, written } from "../scripts/build-lab-home.mjs";
import { grown } from "./lib/sky-grown.mjs";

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
const PATHS = KEPT.LEARNING_PATHS, COURSES = KEPT.TOPIC_META, SKILLS = KEPT.SKILL_CATALOG, GRAPH = JSON.parse(read("assets/data/skill-graph.json")).skills;
const FIRST = "ols iv2sls did var panel logit gmm foundations mle forecast coint financial".split(" "), TWELVE = { courses: COURSES.filter((c) => FIRST.includes(c.id)), skills: SKILLS.filter((s) => FIRST.includes(s.courseId) && s.order <= 7) }, SEATED = { ...TWELVE, courses: TWELVE.courses.map((c) => ({ ...c, stages: c.ways ? [...c.ways].filter((d) => parseInt(d, 36) <= 7).length : c.stages, ways: [...(c.ways || "")].filter((d) => parseInt(d, 36) <= 7).join("") })) };
const NOW = { courses: COURSES, skills: SKILLS }, SOON = grown(COURSES, SKILLS), GREW = COURSES.length > 12 || SKILLS.length > 84, IDS = COURSES.map((c) => c.id), LATER = SOON.courses.map((c) => c.id);
const LESSONS = {};
for (const lesson of Object.values(COURSE_STAGE_BY_ID)) (LESSONS[lesson.courseId] ||= [])[lesson.index] = lesson;

const SIZES = [
  ...[[1024, 768], [1180, 820], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440]].map(([W, H]) => ({ name: `${W}x${H}`, kind: "wide", W, box: { x: 0, y: 52, w: W, h: H - 232 } })),
  ...[[320, 322], [360, 380], [390, 400], [414, 430], [430, 460], [768, 520], [1024, 700]].map(([W, h]) => ({ name: `${W} tall`, kind: "tall", W, box: { x: 10, y: 62, w: W - 20, h } })),
];
const dense = (list, step = 5) => {
  const out = [];
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j <= n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
  }
  return out;
};
const gap = (a, b) => { let low = Infinity; for (const p of a) for (const q of b) { const x = p[0] - q[0], y = p[1] - q[1], d = x * x + y * y; if (d < low) low = d; } return Math.sqrt(low); };
const away = ([x, y], [l, t, r, b]) => Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b));
const length = (path) => path.split("M").filter(Boolean).reduce((sum, part) => { const p = part.split("L").map((s) => s.split(" ").map(Number)); return sum + p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0); }, 0);

const crosses = (a, b, c, d) => { const turn = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b); };
const far = (list) => list.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - list[i - 1][0], p[1] - list[i - 1][1]) : 0), 0);

const BATTERY = {
  curves(S) {
    say(LATER.every((id) => S.SHAPES[id] && (FIXTURE.curves[id] || id === "causalml")), "every course now and soon has a shape of its own");
    for (const id of Object.keys(FIXTURE.curves)) {
      const own = FIXTURE.curves[id], fig = S.figureOf(id, 7), steps = own.steps, shape = S.SHAPES[id].of ? S.SHAPES[id].of(7) : S.SHAPES[id];
      own.u.forEach((u, i) => {
        const [x, y] = shape.at(u);
        near(x, own.raw[i][0], `${id}: across at ${u}`); near(y, own.raw[i][1], `${id}: up at ${u}`);
        const seg = Math.floor(i / 3), p = fig.segs[seg][(i % 3) * steps / 2];
        near(p[0], own.points[i][0], `${id}: drawn across at ${u}`); near(p[1], own.points[i][1], `${id}: drawn up at ${u}`);
      });
      fig.stars.forEach((p, k) => { near(p[0], own.stars[k][0], `${id}: star ${k + 1} across`); near(p[1], own.stars[k][1], `${id}: star ${k + 1} up`); });
      say(fig.segs.length === 7 && fig.stars.length === 7, `${id}: seven stars, seven ways`);
      const whole = dense(fig.segs.flat(), 0.01);
      for (const K of [7, 9, 13]) {
        const more = S.figureOf(id, K);
        say(more.segs.length === K && more.stars.length === K, `${id}: ${K} skills, ${K} stars and ways`);
        more.segs.forEach((seg, k) => { if (k) near(Math.hypot(seg[0][0] - more.segs[k - 1].at(-1)[0], seg[0][1] - more.segs[k - 1].at(-1)[1]), 0, `${id}: with ${K} skills the way to star ${k + 1} leaves from star ${k}`); });
        if (!more.stems) say(more.segs.flat().every((p) => gap([p], whole) < 0.012), `${id}: its shape does not change when it grows to ${K} skills`);
      }
      fig.segs.forEach((seg, k) => { if (k) near(Math.hypot(seg[0][0] - fig.segs[k - 1].at(-1)[0], seg[0][1] - fig.segs[k - 1].at(-1)[1]), 0, `${id}: the way to star ${k + 1} leaves from star ${k}`); });
    }
  },
  claims(S) {
    const [a, b] = S.leastSquares(S.OBS);
    near(a, FIXTURE.ols.params[0], "OLS intercept"); near(b, FIXTURE.ols.params[1], "OLS slope");
    const [a13, b13] = S.leastSquares(Array.from({ length: 13 }, (_, i) => S.observed(i + 1)));
    near(a13, FIXTURE.ols.thirteen[0], "OLS intercept of thirteen stars"); near(b13, FIXTURE.ols.thirteen[1], "OLS slope of thirteen stars");
    for (const K of [7, 10, 13]) {
      const fig = S.figureOf("ols", K), miss = fig.stars.map((p, k) => p[1] - fig.feet[k][1]);
      near(miss.reduce((s, v) => s + v, 0), 0, `the ${K} residual stems of the OLS constellation add to nothing`);
      near(miss.reduce((s, v, k) => s + v * fig.stars[k][0], 0), 0, "and have nothing to do with where the stars stand");
      fig.stars.forEach((p, k) => near(p[0], fig.feet[k][0], `stem ${k + 1} is vertical`));
    }
    near(S.POSTERIOR[0], FIXTURE.bayes.mean, "the posterior mean"); near(S.POSTERIOR[1], FIXTURE.bayes.deviation, "the posterior's width");
    const hill = S.figureOf("bayes", 7).segs.flat().map((p) => p[1]), ups = hill.filter((y, i) => i && i < hill.length - 1 && y < hill[i - 1] - 1e-12 && y < hill[i + 1] - 1e-12).length;
    say(ups === 2 && Math.min(...hill) < hill[0] - 0.4, "Bayes: a low wide hill, then a high narrow peak");
    const lean = S.figureOf("implied", 7).segs.flat(), floor = lean.reduce((m, p) => (p[1] > m[1] ? p : m));
    say(floor[0] > 0.05 && lean[0][1] < lean.at(-1)[1] - 0.2, "Options: the smile leans, dearer at low strikes");
    const jump = S.figureOf("design", 7), rise = jump.segs[3];
    near(rise[0][0], rise.at(-1)[0], "Experiments: the jump stands at one place"); say(jump.stars[0][1] < jump.stars[2][1] && jump.stars[3][1] < jump.stars[6][1], "and both lines fall");
    for (const K of [3, 7, 10, 14]) {
      const tree = S.figureOf("causalml", K), key = (p) => p.map((v) => v.toFixed(6)).join(), at = tree.stars.map(key), links = new Set();
      say(new Set(at).size === K, `a tree of ${K} skills has ${K} stars`);
      tree.segs.forEach((seg, k) => { if (!k) return; const stops = seg.filter((p, i) => i % 2 === 0).map(key); say(stops.every((q) => at.includes(q)), "every bend of a way is a star"); for (let i = 1; i < stops.length; i++) links.add([stops[i - 1], stops[i]].sort().join("|")); });
      say(links.size === K - 1, `a tree of ${K} stars has ${K - 1} branches, not ${links.size}`);
    }
    FIXTURE.var.impulse.forEach((v, h) => near(S.SHAPES.var.at(h + 1)[1], v, `VAR: the response after ${h} steps`));
    const path = S.garch(S.SHOCKS);
    FIXTURE.financial.returns.forEach((v, i) => near(path[i], v, `GARCH: return ${i + 1}`));
    const saw = S.figureOf("panel", 7), node = (i) => (i < 7 ? saw.segs[i][0] : saw.segs[6].at(-1)), inside = [0, 2, 4, 6].map((i) => node(i + 1)[1] - node(i)[1]);
    say(FIXTURE.panel.within < 0 && FIXTURE.panel.pooled > 0, "the reference says every pair falls while the whole climbs");
    say(inside.every((d) => d > 0) && node(7)[1] < node(0)[1] && node(6)[1] < node(4)[1] && node(4)[1] < node(2)[1] && node(2)[1] < node(0)[1], "Panel: every pair falls while the whole climbs");
    const did = S.figureOf("did", 7), flat = did.segs[0][0][1];
    say([1, 2, 3].every((k) => Math.abs(did.stars[k - 1][1] - flat) < 1e-12) && [4, 5, 6, 7].every((k) => did.stars[k - 1][1] < (k > 4 ? did.stars[k - 2][1] : flat)), "DiD: three quiet leads, then an effect that grows");
    const valley = S.figureOf("gmm", 7).stars.map((p) => p[1]), summit = Math.min(...S.figureOf("mle", 7).segs.flat().map((p) => p[1]));
    say(Math.max(...valley) === valley[3], "GMM: the lowest point is the fourth star");
    near(summit, -0.5 / S.SHAPES.mle.ar, "Likelihood: the summit is inside the picture", 1e-4);
    const ends = S.figureOf("logit", 7).stars;
    say(ends.every((p, k) => !k || p[1] < ends[k - 1][1]), "Logit never turns back");
    const fan = S.figureOf("forecast", 7), top = fan.segs[4], low = fan.segs[6], wide = top.map((p, i) => low[low.length - 1 - i][1] - p[1]);
    say(wide.every((v, i) => !i || v > wide[i - 1]), "Forecasting: the interval widens with time");
    for (const id of LATER) say(typeof S.SAID[id] === "string" && S.SAID[id].split(/[.:]\s+|\.$/).filter(Boolean).every((part) => part.split(/\s+/).length <= 14) && typeof S.NAMES[id] === "string", `${id}: a name and one short sentence`);
  },
  lessons(S) {
    let all = 0;
    const book = S.bookOf(COURSES, SKILLS), soon = S.bookOf(SOON.courses, SOON.skills);
    say(Object.keys(book).join() === IDS.join(), "the book follows the catalogue");
    for (const id of IDS) {
      const own = LESSONS[id], c = book[id];
      all += own.length;
      say(c.lessons.length === own.length && c.minutes.length === own.length && c.K === c.skills.length, `${id}: every lesson has a skill and a length`);
      own.forEach((lesson, i) => {
        say(lesson.skillIds[0] === c.skills[c.lessons[i] - 1], `${id}: lesson ${i + 1} belongs to the skill the manifest says`);
        say(c.minutes[i] === lesson.estimatedMinutes, `${id}: lesson ${i + 1} is as long as the manifest says`);
      });
      const grew = soon[id];
      say(grew.lessons.slice(0, own.length).join() === c.lessons.join() && grew.skills.slice(0, c.K).join() === c.skills.join(), `${id}: when the course grows, a learner's light keeps its star`);
      say(grew.lessons.slice(own.length).every((k) => k > c.K) , `${id}: an appended lesson leads to an appended skill`);
    }
    say(all === Object.keys(COURSE_STAGE_BY_ID).length, `${all} lessons`);
    for (const c of Object.values(soon)) for (let k = 1; k <= c.K; k++) say(c.lessons.includes(k), `${c.id}: a lesson leads to star ${k}`);
    const told = S.bookOf([{ ...COURSES[0], ways: "aa1", times: "5z9", stages: 4 }], SOON.skills.filter((k) => k.courseId === COURSES[0].id))[COURSES[0].id];
    say(told.lessons.join() === "10,10,1,11" && told.minutes.join() === "5,35,9,7", `the catalogue's own map comes first: ${told.lessons}`);
  },
  edges(S) {
    const list = S.edges(COURSES, SKILLS), real = new Set(GRAPH.flatMap((s) => s.prerequisiteSkillIds.map((need) => need + ">" + s.id)));
    say(list.length === real.size, `${real.size} edges in the skill graph, not ${list.length}`);
    for (const e of list) say(real.has(e.from + ">" + e.to), `${e.from} to ${e.to} stands in the skill graph`);
    say(list.filter((e) => e.inside).length === GRAPH.flatMap((s) => s.prerequisiteSkillIds.filter((need) => SKILL_BY_ID[need].courseId === s.courseId)).length && list.some((e) => !e.inside), "an edge knows whether it leaves its constellation");
    const far = SKILLS.find((s) => s.courseId === "foundations").id, own = S.edges(COURSES, SKILLS.map((s) => (s.id === "ols.t-inference" ? { ...s, after: ["ols.matrix-estimator", far, "no.such"] } : s))).filter((e) => e.to === "ols.t-inference");
    say(JSON.stringify(own) === JSON.stringify([{ from: "ols.matrix-estimator", to: "ols.t-inference", inside: true }, { from: far, to: "ols.t-inference", inside: false }]), `what a skill says it rests on comes first: ${JSON.stringify(own)}`);
    const quiet = S.edges([{ id: "a" }, { id: "b", prerequisites: ["a"] }], [["a.one", "a"], ["a.two", "a"], ["b.one", "b"]].map(([id, courseId]) => ({ id, courseId }))).map((e) => `${e.from} ${e.to}`).join();
    say(quiet === "a.one a.two,a.two b.one", `without a word of its own a skill rests on the one before it, and a course's first on the last of the course it needs: ${quiet}`);
    const depth = (id) => Math.max(0, ...(COURSES.find((c) => c.id === id).prerequisites || []).map((need) => 1 + depth(need)));
    const book = S.bookOf(COURSES, SKILLS);
    for (const id of IDS) say(book[id].depth === depth(id), `${id}: as deep as its prerequisites`);
    const more = S.edges(SOON.courses, SOON.skills);
    const has = new Set(SOON.skills.map((s) => s.id)), mine = (id) => SOON.skills.filter((s) => s.courseId === id), due = SOON.courses.reduce((n, c) => n + mine(c.id).reduce((m, s, i) => m + (s.after ? s.after.filter((id) => has.has(id)).length : i ? 1 : (c.prerequisites || []).filter((id) => mine(id).length).length), 0), 0);
    say(more.length === due, `a grown sky keeps every edge: ${more.length} of ${due}`);
  },
  light(S) {
    const at = (mastery, progress, today = "2026-12-22") => S.lightOf(S.bookOf(COURSES, SKILLS), { mastery, progress, today });
    const none = at({}, {});
    say(Object.keys(none.stars).length === SKILLS.length && Object.values(none.stars).every((s) => !s.lit && !s.due && !s.tried && s.level === 0 && s.done === 0 && s.of > 0), "a new reader's sky is dark");
    say(Object.values(none.stars).reduce((n, s) => n + s.of, 0) === Object.keys(COURSE_STAGE_BY_ID).length, "every lesson counts for one star");
    const record = (level, dueDay) => ({ level, dueDay, attempts: 1, correct: 1 });
    const own = Object.values(COURSE_STAGE_BY_ID).filter((l) => l.courseId === "ols").sort((a, b) => a.index - b.index), did = [0, 2, 19], first = own[0].skillIds[0], part = (id) => did.filter((i) => own[i].skillIds[0] === id).length;
    const some = at({ "ols.t-inference": record(3, "2026-12-22"), "ols.matrix-estimator": record(5, "2026-12-23"), "ols.gauss-markov": record(0, "2026-12-01"), "no.such": record(5, "2026-12-01") }, { ols: { done: [...did, own.length] }, nothing: { done: [1] } });
    const star = (id) => some.stars["ols." + id];
    say(star("t-inference").level === 3 && star("t-inference").lit && star("t-inference").due, "a skill due today is lit and due");
    say(star("matrix-estimator").level === 5 && !star("matrix-estimator").due, "one due tomorrow is not due");
    say(!star("gauss-markov").lit && star("gauss-markov").due, "a skill once missed is due and dark");
    say(some.stars[first].done === part(first) && part(first) > 0 && !some.stars[first].lit, "finished lessons light the way, not the star");
    say(SKILLS.filter((s) => s.courseId === "ols").every((s) => some.stars[s.id].done === part(s.id)) && some.lessons.ols.filter((l) => l.done).length === 3, "a lesson that does not exist lights nothing");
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
    for (const c of [...Object.values(S.bookOf(COURSES, SKILLS)), ...Object.values(S.bookOf(SOON.courses, SOON.skills))]) {
      const id = `${c.id} with ${c.K}`, all = c.lessons.map((_, i) => i), whole = S.mark(c, all, 56, 30), dark = S.mark(c, [], 56, 30), line = length(whole.base.split("M").slice(0, 2).join("M"));
      say(dark.lit === "" && dark.base === whole.base, `${id}: the mark of a course not begun is dark`);
      near(length(whole.lit), line, `${id}: the mark of a finished course is lit from end to end`, 0.02 * line);
      const two = S.mark(c, [0, 1], 56, 30);
      say(length(two.lit) > 0 && length(two.lit) < 0.35 * line && c.lessons[0] === 1, `${id}: two lessons light a small part`);
      const xs = whole.base.replace(/[ML]/g, " ").trim().split(/\s+/).map(Number);
      say(xs.every((v, i) => v >= -0.01 && v <= (i % 2 ? 30.01 : 56.01)), `${id}: the mark stays in its box`);
    }
  },
  paths(S) {
    const free = S.airOf(600, 300), wall = S.airOf(600, 300), from = [100, 150], to = [500, 150], way = (air) => [from, ...S.strandOf(from, [90, 150], to, [510, 150], air), to], straight = way(free);
    say(straight.every((p) => Math.abs(p[1] - 150) < 0.5), "where nothing stands, a strand is straight");
    wall.wall([[300, 118], [300, 182]], 4);
    const round = way(wall);
    say(round.slice(1).every((p, i) => !crosses(round[i], p, [300, 118], [300, 182])), "a strand goes round a figure in its way");
    say(far(round) < 1.35 * far(straight), `by a small detour: ${(far(round) / far(straight)).toFixed(2)}`);
    const high = S.airOf(600, 600), over = [[100, 300], [500, 300]]; high.wall([[300, 100], [300, 500]], 1);
    const through = far([over[0], ...S.strandOf(over[0], [90, 300], over[1], [510, 300], high), over[1]]) / 400;
    say(through < 1.08, `and through a faint one rather than round the whole sky: ${through.toFixed(2)}`);
    for (const { name, kind, W, box } of SIZES) {
      const book = S.bookOf(SEATED.courses, SEATED.skills), ids = Object.keys(book), P = S.placed(book, box.w, box.h, kind, box), H = box.y + box.h + (kind === "tall" ? 300 : 180), foot = box.y + box.h + 26;
      const boxes = ids.map((id) => { const q = P[id], wide = book[id].name.length * 6.2 + 14, top = q.cy + q.h / 2 + (kind === "tall" ? 9 : 15); return [q.cx - wide / 2, top - 3, q.cx + wide / 2, top + 17]; }), held = [[0, 0, W, box.y], [0, foot, W, H]], direct = { on: 0, laid: 0 };
      for (const path of PATHS) {
        const stops = path.courses.filter((id) => FIRST.includes(id)), { line, strands } = S.routeOf(P, stops, [...boxes, ...held], W, H), at = (id) => P[id].segs.flat(), same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
        say(strands.length === stops.length - 1 && strands.every((s, i) => s.id === stops[i] && s.next === stops[i + 1]), `${name}, ${path.id}: one strand from course to course, in order`);
        say(same(line[0], at(stops[0])[0]) && same(line.at(-1), at(stops.at(-1)).at(-1)), `${name}, ${path.id}: from the first course's first step to the last course's last`);
        for (const s of strands) {
          const leg = line.slice(s.from - 1, s.to + 1), wide = Math.hypot(leg.at(-1)[0] - leg[0][0], leg.at(-1)[1] - leg[0][1]);
          say(same(leg[0], at(s.id).at(-1)) && same(leg.at(-1), at(s.next)[0]), `${name}, ${path.id}: a strand leaves ${s.id} at its end and meets ${s.next} at its beginning`);
          say(leg.every((p, i) => !i || Math.hypot(p[0] - leg[i - 1][0], p[1] - leg[i - 1][1]) < Math.max(30, 0.25 * wide)), `${name}, ${path.id}: the strand to ${s.next} has no hole`);
          say(leg.every(([x, y]) => x >= 0 && x <= W && y >= 0 && y <= H), `${name}, ${path.id}: the strand to ${s.next} stays in the picture`);
          const n = leg.length - 1, plain = leg.map((_, i) => [leg[0][0] + (leg.at(-1)[0] - leg[0][0]) * i / n, leg[0][1] + (leg.at(-1)[1] - leg[0][1]) * i / n]);
          for (const id of ids) { const own = at(id); for (let j = 1; j < own.length; j++) for (let i = 2; i < n; i++) { if (crosses(leg[i - 1], leg[i], own[j - 1], own[j])) direct.laid++; if (crosses(plain[i - 1], plain[i], own[j - 1], own[j])) direct.on++; } }
        }
      }
      say(direct.laid < 0.7 * direct.on, `${name}: strands cross ${direct.laid} figures, straight ones would cross ${direct.on}`);
    }
  },
  names(S) {
    const wide = (words) => 6.1 * words.length + 2, word = (title, gap = 15) => { const two = wide(title) > 91 ? S.foldOf(title, wide) : null; return { gap, forms: [{ w: wide(title), h: 18 }, ...(two ? [{ w: two.w, h: 33, fold: true }] : [])] }; }, over = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const frame = { x: 0, y: 0, w: 400, h: 300 }, put = (stars, titles, more = {}) => S.namesOf({ stars, own: [], links: [], words: titles.map((t) => word(t)), frame, taken: [], first: -1, ...more });
    const cut = (title) => { const fold = S.foldOf(title, wide); return fold && [...fold.two]; };
    say(JSON.stringify(cut("Panel serial-correlation pitfalls")) === JSON.stringify(["Panel serial-correlation", "pitfalls"]) && cut("Exogeneity") === null, "a long name folds where its longer half is shortest, one word never does");
    const lone = put([[100, 150]], ["Heteroskedasticity and its cures"])[0];
    say(lone && !lone.fold && lone.side === "left" && lone.x === 115 && lone.y === 141, `a star with room has its whole name at its right: ${JSON.stringify(lone)}`);
    const edge = put([[380, 150]], ["Exogeneity"])[0];
    say(edge && edge.side === "right" && edge.x + edge.w === 365, "at the picture's edge the name goes to the other side");
    const strait = { frame: { x: 0, y: 128, w: 400, h: 44 } }, pair = put([[200, 150], [350, 150]], ["Moment conditions", "Overidentification"], strait);
    say(pair[0] && pair[1] && !over(pair[0], pair[1]) && pair[0].side === "right" && pair[1].side === "right", `a name gives way so that its neighbour has one too: ${JSON.stringify(pair)}`);
    const line = S.finely([[0, 150], [400, 150]]), across = put([[200, 150]], ["Exogeneity"], { own: line })[0];
    say(across && (across.y > 152 || across.y + across.h < 148), "no name lies on its own figure while there is another place");
    const veiled = put([[200, 150]], ["Exogeneity"], { taken: [{ x: 205, y: 120, w: 100, h: 60 }] })[0];
    say(veiled && veiled.x + veiled.w < 205, "nor on the sentence under the figure");
    const cross = ([x, y], r) => x > r.x && x < r.x + r.w && y > r.y + 2 && y < r.y + r.h - 2;
    for (const [when, { courses, skills }, lost, laid, at] of [["now", SEATED, 0.02, 0.02, [[390, 400], [1024, 768], [1440, 900], [2560, 1440]]], ...(GREW ? [["with what has come", NOW, 0.12, 0.08, [[390, 400], [1440, 900]]]] : []), ["grown", SOON, 0.12, 0.08, [[390, 400], [1440, 900]]]]) for (const [W, H] of at) {
      const tall = W < 700, box = tall ? { x: 10, y: 62, w: W - 20, h: H } : { x: 0, y: 52, w: W, h: H - 232 }, free = tall ? { x: 18, y: 64, w: W - 36, h: H + 10 } : { x: Math.max(0.36 * W, 470), y: 84, w: W - Math.max(0.36 * W, 470) - 56, h: H - 284 }, book = S.bookOf(courses, skills), P = S.placed(book, box.w, box.h, tall ? "tall" : "wide", box), em = Math.min(17, Math.max(13, 0.0036 * W + 7.8)), sum = { all: 0, lost: 0, laid: 0 };
      for (const c of courses) {
        const q = P[c.id], cam = S.closeOf(q, free, tall), X = (p) => [(p[0] - cam.x) * cam.s, (p[1] - cam.y) * cam.s], titles = skills.filter((s) => s.courseId === c.id).sort((a, b) => a.order - b.order).map((s) => s.title), stars = q.stars.map(X), own = q.segs.flatMap((seg) => S.finely(seg.map(X)));
        say(own.concat(stars).every(([x, y]) => x > free.x && x < free.x + free.w && y > free.y - 1 && y < free.y + free.h), `${W}, ${when}: ${c.id} stands inside its frame close by`);
        for (const first of [0, 3]) {
          const said = titles.map((t, i) => { const long = (s) => 0.47 * em * s.length + 2, two = long(t) > 7 * em ? S.foldOf(t, long) : null; return { gap: i === first ? 9 + 8 * Math.sqrt(cam.s) : 2 + em, forms: [{ w: long(t), h: 1.4 * em }, ...(two ? [{ w: two.w, h: 2.5 * em, fold: true }] : [])] }; });
          const got = S.namesOf({ stars, own, links: [], words: said, frame: { x: free.x - 8, y: 6, w: free.w + 16, h: free.h + 200 }, taken: [], first });
          say(got[first], `${W}, ${when}, ${c.id}: the chosen star has its name`);
          got.forEach((r, i) => { sum.all++; if (!r) { sum.lost++; return; } if (own.some((p) => cross(p, r))) sum.laid++; say(got.every((o, j) => j <= i || !o || !over(r, o)), `${W}, ${when}, ${c.id}: ${titles[i]} lies on another name`); say(r.x >= free.x - 8.01 && r.x + r.w <= free.x + free.w + 8.01, `${W}, ${when}, ${c.id}: ${titles[i]} is cut`); });
        }
      }
      say(sum.lost <= lost * sum.all && sum.laid <= laid * sum.all, `${W}, ${when}: of ${sum.all} names ${sum.lost} found no place and ${sum.laid} lie on their figure`);
    }
  },
  room(S) {
    for (const [m, wide, want] of [[0, 4, ""], [1, 4, "1"], [7, 4, "4,3"], [8, 4, "4,4"], [10, 4, "3,4,3"], [12, 4, "4,4,4"], [13, 4, "3,4,3,3"], [9, 3, "3,3,3"]]) say(S.bricks(m, wide).join() === want, `${m} seats in rows of ${wide}: ${S.bricks(m, wide)}`);
    for (const [when, { courses, skills }, apart, off, tell] of [["now", SEATED, 12, 3, 7], ...(GREW ? [["with what has come", NOW, 7, 0, 3.4]] : []), ["grown", SOON, 7, 0, 3.4]]) for (const { name: size, kind, W, box } of SIZES) {
      const name = `${size}, ${when}`, book = S.bookOf(courses, skills), ids = Object.keys(book), P = S.placed(book, box.w, box.h, kind, box), lines = Object.fromEntries(ids.map((id) => [id, dense(P[id].segs.flat()).concat(P[id].stars)]));
      say(JSON.stringify(P) === JSON.stringify(S.placed(book, box.w, box.h, kind, box)), `${name}: the same sky twice`);
      const tags = Object.fromEntries(ids.map((id) => { const q = P[id], wide = book[id].name.length * 6.2 + 4, top = q.cy + q.h / 2 + (kind === "tall" ? 9 : 15); return [id, [q.cx - wide / 2, top, q.cx + wide / 2, top + 14]]; }));
      for (const id of ids) {
        const tag = tags[id];
        say(lines[id].every(([x, y]) => x >= 0 && x <= W && y >= box.y && y <= box.y + box.h), `${name}: ${id} stands inside the sky`);
        if (when === "now") say(tag[0] >= 0 && tag[2] <= W && tag[3] <= box.y + box.h + 12, `${name}: the name of ${id} stands inside`);
        for (const other of ids) {
          if (other === id) continue;
          const close = Math.min(...lines[other].map((p) => away(p, tag)));
          say(close >= off, `${name}: the name of ${id} keeps off ${other} (${close.toFixed(1)} px)`);
          if (other > id) { const low = gap(lines[id], lines[other]); say(low >= apart, `${name}: ${id} and ${other} keep apart (${low.toFixed(1)} px)`); }
        }
        const stars = P[id].stars, closest = Math.min(...stars.flatMap((p, i) => stars.slice(i + 1).map((o) => Math.hypot(p[0] - o[0], p[1] - o[1]))));
        say(closest >= tell, `${name}: the stars of ${id} can be told apart (${closest.toFixed(1)} px)`);
      }
    }
    const strange = S.bookOf([...SOON.courses, { id: "yet-another", title: "Another", stages: 12, prerequisites: [] }], [...SOON.skills, { id: "yet-another.one", courseId: "yet-another", order: 1 }, { id: "yet-another.two", courseId: "yet-another", order: 2 }]);
    const odd = S.placed(strange, 1440, 668, "wide", { x: 0, y: 52 });
    say(odd["yet-another"].stars.length === 2 && odd["yet-another"].stars.every((p) => p.every(Number.isFinite)), "a course nobody has drawn yet has a place and a path of its own");
    const now = S.bookOf(SEATED.courses, SEATED.skills);
    const box = { x: 0, y: 52, w: 1440, h: 668 }, free = S.placed(now, 1440, 668, "wide", box), keep = { right: 560, bottom: free.foundations.cy - free.foundations.h / 2 + 40 }, tight = S.placed(now, 1440, 668, "wide", box, keep);
    say(tight.foundations.cy - tight.foundations.h / 2 >= keep.bottom - 0.01, "a constellation under the words makes room for them");
    near(tight.foundations.cy + tight.foundations.h / 2, free.foundations.cy + free.foundations.h / 2, "and keeps its foot");
    near(tight.foundations.w / tight.foundations.h, free.foundations.w / free.foundations.h, "and its shape");
    say(["mle", "var", "coint"].every((id) => tight[id].cy === free[id].cy && tight[id].w === free[id].w), "the others do not move");
    const least = S.placed(now, 1440, 668, "wide", box, { right: 560, bottom: 700 });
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
const ideas = vm.runInContext("globalThis.__LightTest.IDEAS", light), cards = [...page.matchAll(/<div class="lb-idea" data-course="([a-z0-9]+)" style="order:\d+"><a class="lb-play" href="([^"#]+)(?:#play" data-play="([a-z0-9]+)" aria-label="Play the idea of |" aria-label="Open )([^"]+)">[\s\S]*?<a class="model-card" href="([^"]+)"><h3>([^<]+)<\/h3><p class="lb-meta"><span class="model-card__badge">([^<]+)<\/span> <span>(\d+) lessons<\/span>/g)];
assert.equal(cards.length, COURSES.length, "every idea stands in the page without a script");
assert.equal(written(page, catalogue()), page, "lab/index.html says what the catalogue has: node scripts/build-lab-home.mjs");
{
  const soon = written(page, { ...catalogue(), topics: SOON.courses, skills: SOON.skills.length }), said = (pattern) => (pattern.exec(soon) || [])[1], sum = SOON.courses.reduce((n, c) => n + c.stages, 0);
  assert.deepEqual([(soon.match(/class="lb-idea"/g) || []).length, said(/id="coursesTitle">([^<]+)</), said(/id="figLessons">0 <i>of (\d+)</), said(/id="figSkills">0 <i>of (\d+)</), said(/>All (\d+) skills</), said(/id="skillsTitle"[^>]*>(\d+) skills</), (soon.match(/"@type": "Course"/g) || []).length, said(/id="courseResults"[^>]*>(\d+) courses</)], [LATER.length, `${COUNT[LATER.length]} ideas`, String(sum), String(SOON.skills.length), String(SOON.skills.length), String(SOON.skills.length), LATER.length, String(LATER.length)], "when the catalogue grows, the page is written anew from it");
  assert.equal(written(soon, catalogue()), page, "and back again");
  assert.throws(() => written(page.replace('id="labGrid"', 'id="grid"'), catalogue()), /has no/, "a page without its places is refused");
  checks += 4;
}
for (const [, id, play, film, spoken, href, title, level, lessons] of cards) {
  const topic = COURSES.find((c) => c.id === id), idea = ideas.find((i) => i.id === id), name = (idea ? idea.title : topic.shortTitle || topic.title).replace(/&/g, "&amp;");
  assert.deepEqual([play, film, spoken, href, title, level, Number(lessons)], [`/lab/${topic.slug}/`, idea ? id : undefined, name, `/lab/${topic.slug}/`, name, topic.level, topic.stages], `${id}: the card says what the catalogue and the film say`);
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
  window.TOPIC_META = window.TOPIC_META.map((topic) => (topic.id === "ols" ? { ...topic, stages: 130 } : topic));
  const grownUp = { done: { ols: "1".repeat(129) + "0" }, level: Object.fromEntries(Array.from({ length: 320 }, (_, i) => [`ols.skill-${i}`, 1 + (i % 5)])) };
  store.setSkySeen(grownUp);
  assert.deepEqual(plain(store.skySeen()), grownUp, "a course of any length and any number of skills are remembered whole, or the sky would call them new at every visit");
  window.TOPIC_META = window.TOPIC_META.map((topic) => (topic.id === "ols" ? { ...topic, stages: 100 } : topic));
  assert.equal(plain(store.skySeen()).done.ols, "1".repeat(100), "a course that has become shorter keeps the marks it still has");
  for (const broken of ["{", "null", JSON.stringify({ version: 1, owner: "anonymous", value: { done: [], level: {} } }), JSON.stringify({ version: 1, owner: "someone", value: { done: {}, level: {} } }), JSON.stringify({ version: 9, owner: "anonymous", value: { done: {}, level: {} } })]) {
    held.set(key, broken);
    const again = vm.createContext({ ...window, window: undefined });
    again.window = again;
    for (const file of ["assets/js/course-catalog.js", "assets/js/skill-catalog.js", "assets/js/stage-catalog.js", "assets/js/storage.js"]) vm.runInContext(read(file), again, { filename: file });
    assert.equal(again.IEWTStorage.skySeen(), null, `a damaged record reads as nothing seen: ${broken.slice(0, 40)}`);
    checks++;
  }
  checks += 5;
}

const WRONG = [
  ["a bell that is not the normal density", "curves", [["Math.exp(-z * z / 2)", "Math.exp(-z * z / 3)"]]],
  ["a line that is not least squares", "claims", [["mx = (n + 1) / 2, my", "mx = n / 2, my"]]],
  ["a star that is not the observation", "curves", [["star: (k) => [k, y[k - 1]]", "star: (k) => [k, a + b * k]"]]],
  ["a response one step late", "claims", [["0.8 ** (u - 1)", "0.8 ** u"]]],
  ["an effect before the law", "curves", [["u <= 3 ? 0 : 1 - 0.42 ** (u - 3)", "u <= 2 ? 0 : 1 - 0.42 ** (u - 2)"]]],
  ["a curve that is not logistic", "curves", [["1 / (1 + Math.exp(-x))", "0.5 + Math.atan(x) / Math.PI"]]],
  ["another likelihood", "curves", [["Math.log(l) - l]", "Math.log(l) - l * l]"]]],
  ["a variance that forgets the return", "claims", [["alpha * r * r", "alpha * e * e"]]],
  ["an interval that widens in a straight line", "curves", [["SPREAD * Math.sqrt(Math.max(0, t - ORIGIN))", "SPREAD * Math.max(0, t - ORIGIN)"]]],
  ["a pair that climbs", "curves", [["[2.7, 0.88], [3.7, 0.54]", "[2.7, 0.54], [3.7, 0.88]"]]],
  ["a sky upside down", "curves", [["(0.5 - (y - y0) / (y1 - y0)) / s.ar", "((y - y0) / (y1 - y0) - 0.5) / s.ar"]]],
  ["a braid that comes apart", "curves", [["(3, 1)[1], strand(3, -1)[1], u - 3", "(3, 1)[1], strand(3, 1)[1], u - 3"]]],
  ["a lesson on another skill's way", "lessons", [["clamp(parseInt(d, 36) || 1, 1, K))", "clamp(parseInt(d, 36) + 1, 1, K))"]]],
  ["a lesson of another length", "lessons", [["parseInt(d, 36) || 7)", "parseInt(d, 20) || 7)"]]],
  ["an edge from the first star of a course", "edges", [["order[need][order[need].length - 1].id", "order[need][0].id"]]],
  ["an edge that is not drawn", "edges", [["(i ? [list[i - 1].id] :", "(i ? (i > 1 ? [list[i - 1].id] : []) :"]]],
  ["a skill's own word unheard", "edges", [["s.after || (i ?", "(i ?"]]],
  ["a course nearer than its prerequisites", "edges", [["1 + depth(n, [...trail, id])", "depth(n, [...trail, id])"]]],
  ["a posterior that forgets the prior", "claims", [["(PRIOR[0] * WEIGHT[0] + DATUM[0] * WEIGHT[1]) / (WEIGHT[0] + WEIGHT[1])", "DATUM[0]"]]],
  ["a smile that does not lean", "claims", [["rho: -0.4", "rho: 0"]]],
  ["a jump that is a slope", "claims", [["[3, 0], [3, 1.24]", "[3, 0], [3.4, 1.24]"]]],
  ["a tree with a branch to nowhere", "claims", [["for (let j = i - 1; j !== node.parent;) { j = nodes[j].parent; way.push(place(j)); }", ""]]],
  ["a shape that changes when its course grows", "curves", [["const a = SPAN * k / K, b = SPAN * (k + 1) / K, stops", "const a = k, b = k + 1, stops"]]],
  ["a light that moves to another skill", "lessons", [["high + 1 + Math.floor((i - told.length) * (K - high) / more)", "1 + Math.floor(i * K / n)"]]],
  ["two rows of a grown sky on each other", "room", [["((R - 1 - row) * py + (py - foot) / 2", "((R - 1 - row) * 0.6 * py + (py - foot) / 2"]]],
  ["a skill due today that waits until tomorrow", "light", [["m.dueDay <= today", "m.dueDay < today"]]],
  ["a star lit by a wrong answer", "light", [["lit: level > 0", "lit: tried"]]],
  ["a lesson that lights nothing", "light", [["done: done.has(index)", "done: done.has(index + 1)"]]],
  ["a step that begins where it ends", "ways", [["from = j ? road.far[j - 1] : 0", "from = road.far[j]"]]],
  ["a finished way that stops short of its star", "ways", [["whole ? road.L : last", "last"]]],
  ["a gap painted over", "ways", [["if ((!lit || j === done.length - 1) && from !== null)", "if (j === done.length - 1 && from !== null)"]]],
  ["a cut that loses its corner", "ways", [["if (cum[i] > a && cum[i] < b) out.push(list[i])", "if (cum[i] > b) out.push(list[i])"]]],
  ["a mark lit by the lessons not done", "ways", [["[held.has(index)]", "[!held.has(index)]"]]],
  ["a strand that goes straight through a figure", "paths", [["cost += air.at(p[0], p[1]);", ""]]],
  ["a strand that takes any detour", "paths", [["cost += 9 * (far / D - 1);", ""]]],
  ["strands out of order", "paths", [["strands.push({ from: line.length, to: line.length + strand.length, id: stops[n - 1], next: id })", "strands.unshift({ from: line.length, to: line.length + strand.length, id: stops[n - 1], next: id })"]]],
  ["a strand from the wrong end", "paths", [["const last = P[stops[n - 1]].segs.at(-1), strand", "const last = P[stops[n - 1]].segs[0], strand"]]],
  ["the first name keeps the only place of the second", "names", [["turn < 4", "turn < 0"]]],
  ["names on their own figure", "names", [["(near(p, r, 5, 2) ? 4 : 0)", "0"]]],
  ["names on one another", "names", [["(a && b && meet(a, b, 10, 4)) || ", ""]]],
  ["a long name that never folds", "names", [["(fold ? 3 : 0)", "(fold ? 300 : 0)"]]],
  ["a name folded after its first word", "names", [["if (!best || w < best.w) best = { two, w };", "if (!best) best = { two, w };"]]],
  ["a name over the picture's edge", "names", [["r.x + r.w <= frame.x + frame.w && ", ""]]],
  ["a close view as large as it likes", "names", [["f.w / (q.w * 1.12)", "f.w / (q.w * 0.9)"]]],
  ["rows that leave a hole", "room", [["low + (long.has(i) ? 1 : 0)", "low"]]],
  ["two constellations on one place", "room", [["cell * (col + 0.5 - here / 2)", "cell * ((id === \"iv2sls\" ? col + 0.9 : col) + 0.5 - here / 2)"]]],
  ["a phone's name under another shape", "room", [["(wide ? 4 : 2)", "(wide ? 4 : id === \"gmm\" ? 30 : 2)"]]],
  ["a phone's sky wider than the phone", "room", [["[0.02, 0.96] : [0, 1]", "[0.02, 0.96] : [0.12, 1]"]]],
  ["words with a constellation behind them", "room", [["const less = Math.max(0.55, 1 - over / (2 * half)); cy += half * (1 - less); k *= less;", ""]]],
  ["a constellation that leaves its place for the words", "room", [["cy += half * (1 - less); k *= less;", "cy += over;"]]],
];
let caught = 0;
for (const [name, check, edits] of WRONG) {
  const S = boot(edits);
  let failure = null;
  try { BATTERY[check](S); } catch (error) { failure = error; }
  assert(failure, `the planted build passes: ${name}`);
  assert.equal(failure.code, "ERR_ASSERTION", `the planted build crashed instead of failing a check: ${name}: ${failure.stack}`);
  caught++;
}

console.log(`lab-sky ok: ${checks} checks, ${IDS.length} courses now and ${LATER.length} with ${SOON.skills.length} skills, ${SIZES.length} sizes, ${caught} planted wrong builds caught`);
