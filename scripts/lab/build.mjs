import { gzipSync } from "node:zlib";
import { composer, dressed, hasMaths, plain } from "./compose.mjs";
import { FOLDER, firstPayload, firstPicture, nameOf } from "./first-file.mjs";
import { walk } from "./markdown.mjs";
import { lookup } from "./maths-file.mjs";
import { written as labIndex } from "../build-lab-home.mjs";
import { sitemapWith } from "./pages.mjs";
import { stagePayload } from "./payload.mjs";
import { PLANNED } from "./places.mjs";
import { POINTS, QUESTIONS, eachInline } from "./source.mjs";

export const MODULE_CAP = 32768, BANK_CAP = 60 * 1024;
export const SITE = "https://anilkaya.org";
const json = (value) => `${JSON.stringify(value)}\n`;
const js = (value) => JSON.stringify(value);
const gz = (text) => gzipSync(text).length;
const digits = (entries, of) => entries.map((e) => { const n = of(e); if (!(Number.isInteger(n) && n >= 0 && n < 36)) throw new Error(`${e.id}: ${n} is no single digit of base 36`); return n.toString(36); }).join("");

const INITIALS = /^(?:[A-ZÀ-Þ][\p{L}]?\.?[- ]?){1,4}$/u;
export function shortNames(authors) {
  const names = authors.split(/,\s*(?:and\s+)?|\s+and\s+/).map((part) => part.trim()).filter((part) => part && !INITIALS.test(part));
  return names.length > 3 ? `${names[0]} et al.` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] || authors;
}

function numberRefs(course, module) {
  const byKey = new Map(course.refs.map((ref) => [ref.key, ref])), refs = new Map();
  for (const stage of module.stages) eachInline(stage, (node) => {
    if (node.t !== "cite") return;
    for (const key of node.keys) if (!refs.has(key) && byKey.has(key)) { const ref = byKey.get(key); refs.set(key, { ...ref, number: refs.size + 1, short: `${shortNames(ref.authors)}, ${ref.year}` }); }
  });
  return refs;
}

const catalogue = (topics, paths) => `(() => {
  "use strict";
  const topics = ${`[\n${topics.map((t) => `    ${js(t)},`).join("\n")}\n  ]`}.map((topic) => Object.freeze({ ...topic, tags: Object.freeze(topic.tags), prerequisites: Object.freeze(topic.prerequisites), outcomes: Object.freeze(topic.outcomes) }));
  window.TOPIC_META = Object.freeze(topics);
  window.TOPIC_BY_ID = Object.freeze(Object.fromEntries(topics.map((topic) => [topic.id, topic])));
  window.LEARNING_PATHS = Object.freeze([\n${paths.map((p) => `    ${js(p)},`).join("\n")}\n  ].map((path) => Object.freeze({ ...path, courses: Object.freeze(path.courses) })));
})();
`;
const skillCatalogue = (skills, byCourse) => `(() => {
  "use strict";
  const skills = ${`[\n${skills.map((s) => `    ${js(s)},`).join("\n")}\n  ]`}.map(Object.freeze);
  window.COURSE_SKILLS = Object.freeze(Object.fromEntries(Object.entries(${js(byCourse)}).map(([id, list]) => [id, Object.freeze(list)])));
  window.SKILL_CATALOG = Object.freeze(skills);
  window.SKILL_BY_ID = Object.freeze(Object.fromEntries(skills.map((skill) => [skill.id, skill])));
})();
`;
const skillNotes = (skills) => `(() => {
  "use strict";
  window.Lab = Object.assign(window.Lab || {}, { notes: Object.freeze(${js({ practice: skills.map((s) => s.practice), diagnostic: skills.map((s) => s.diagnostic) })}) });
})();
`;

function skillGraph(courses, skills) {
  const nodes = [], ids = new Set(skills.map((s) => s.id));
  for (const course of courses) course.skills.forEach((skill, i) => {
    const before = skill.after || (i ? [course.skills[i - 1].id] : []);
    if (!i && course.card.prerequisites.length && !skill.after) throw new Error(`${skill.file}:${skill.n}: the first skill of ${course.id} says after: which skill of ${course.card.prerequisites.join(" and ")} it rests on`);
    for (const id of before) if (!ids.has(id)) throw new Error(`${skill.file}:${skill.at.after || skill.n}: after: names ${id}, which no course has`);
    nodes.push({ id: skill.id, courseId: skill.course, prerequisiteSkillIds: [...new Set(before)] });
  });
  const byId = new Map(nodes.map((node) => [node.id, node])), state = new Map();
  const visit = (id) => { if (state.get(id) === 2) return; if (state.get(id) === 1) throw new Error(`the skills go round in a circle at ${id}`); state.set(id, 1); byId.get(id).prerequisiteSkillIds.forEach(visit); state.set(id, 2); };
  nodes.forEach((node) => visit(node.id));
  return nodes;
}

const sentence = (text) => { const t = text.trim(); return t.charAt(0).toUpperCase() + t.slice(1) + (/[.?!]$/.test(t) ? "" : "."); };
const COMMON = new Set("about after against also and are because before between both built but can caused does each effects estimate estimates evidence every for from has have into its more most must not one only other over part same some standard state such test tests than that the their them then they this those through under use uses using what when where whether which while with without would your model models data inference error errors regression analysis".split(" "));
const stems = (text) => new Set((text.toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !COMMON.has(w)).map((w) => w.slice(0, 5)));
const NEAR = new Set(Object.entries({
  ols: "coefficient-interpretation sampling-uncertainty, sampling-uncertainty t-inference, t-inference robust-standard-errors, gauss-markov robust-standard-errors, least-squares-geometry robust-standard-errors",
  iv2sls: "instrument-relevance weak-instrument-diagnostics, instrument-relevance first-stage, first-stage weak-instrument-diagnostics, first-stage two-stage-least-squares, exclusion-restriction overidentification",
  did: "counterfactual-trend two-by-two-did, counterfactual-trend parallel-trends, two-by-two-did did-regression, parallel-trends event-study",
  var: "var-stationarity var-stability, impulse-responses forecast-error-variance",
  panel: "panel-structure fe-inference, pooled-bias random-effects, pooled-bias hausman, random-effects hausman",
  logit: "lpm-limits marginal-effects, odds-ratios marginal-effects, classification calibration",
  gmm: "moment-conditions iv-as-gmm, gmm-identification gmm-variance, gmm-criterion efficient-weighting, efficient-weighting gmm-variance",
  foundations: "expectation-variance law-large-numbers, expectation-variance central-limit-theorem, law-large-numbers central-limit-theorem, estimator-properties monte-carlo",
  mle: "score numerical-optimization, mle-identification numerical-optimization, information mle-identification, information mle-robust-inference",
  forecast: "series-transformations arima, series-transformations rolling-evaluation, univariate-stationarity arma, univariate-stationarity arima, arma forecast-diagnostics, acf-pacf forecast-diagnostics",
  coint: "unit-roots engle-granger, spurious-regression engle-granger, johansen vecm, kalman-filter nowcasting",
  financial: "returns factor-models, volatility-clustering garch, value-at-risk expected-shortfall, value-at-risk risk-backtesting",
}).flatMap(([course, pairs]) => pairs.split(", ").flatMap((pair) => { const [a, b] = pair.split(" ").map((name) => `${course}.${name}`); return [`${a} ${b}`, `${b} ${a}`]; })));
export const near = (a, b) => NEAR.has(`${a} ${b}`);
export function strangers(skill, field, skills) {
  const own = stems([skill.title, skill.practice, skill.diagnostic, skill.risk].join(" ")), meets = (other) => [...stems([other[field], other.title].join(" "))].filter((w) => own.has(w)).length;
  return skills.filter((other) => other.id !== skill.id && !near(skill.id, other.id)).map((other) => [meets(other), (other.order - skill.order + skills.length) % skills.length, other]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 3).sort((a, b) => a[2].order - b[2].order).map((row) => sentence(row[2][field]));
}
const GENERATED = (skill, skills) => [
  { field: "practice", prompt: `Which step belongs to ${skill.title}?`, hint: "Each is good practice somewhere. Which one is about this?", explain: `Inspect ${skill.diagnostic}. It guards against ${skill.risk}.` },
  { field: "diagnostic", prompt: `Before relying on ${skill.title}, what should be inspected?`, hint: "Look for what would show that this has failed.", explain: `It guards against ${skill.risk}. ${sentence(skill.practice)}` },
  { field: "risk", prompt: `What is the chief way to go wrong with ${skill.title}?`, hint: "Each is a real mistake. Which one is made here?", explain: `To see it, inspect ${skill.diagnostic}. ${sentence(skill.practice)}` },
].map((variant, index) => {
  const answer = (index + skill.order) % 4, choices = strangers(skill, variant.field, skills);
  choices.splice(answer, 0, sentence(skill[variant.field]));
  return { id: `${skill.id}:v${index + 1}`, variantId: `v${index + 1}`, skillId: skill.id, courseId: skill.courseId, type: "quiz", title: skill.title, prompt: variant.prompt, choices, answer, hint: variant.hint, explain: variant.explain };
});

export function dealt(item) {
  if (item.type !== "quiz" && item.type !== "multi") return item;
  let seed = 2166136261;
  for (const c of item.id) seed = Math.imul(seed ^ c.codePointAt(0), 16777619) >>> 0;
  const order = item.choices.map((_, i) => i), out = { ...item };
  for (let i = order.length - 1; i > 0; i--) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const j = Math.floor(seed / 4294967296 * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const name of ["choices", "choicesHtml", "why", "whyHtml"]) if (Array.isArray(item[name])) out[name] = order.map((from) => item[name][from]);
  if (item.type === "quiz") out.answer = order.indexOf(item.answer); else out.answers = item.answers.map((from) => order.indexOf(from)).sort((a, b) => a - b);
  return out;
}

const laid = (list) => { let found = false; walk(list, (node) => { if (["table", "pre", "ul", "ol", "box"].includes(node.t)) found = true; }); return found; };
function question(stage, tools) {
  const make = composer(tools), out = { prompt: plain(stage.prompt) }, html = {};
  const say = (name, list, how = make.inline) => { if (hasMaths(list)) html[`${name}Html`] = how(list); return plain(list); };
  if (hasMaths(stage.prompt) || laid(stage.prompt)) html.promptHtml = make.flow(stage.prompt);
  if (stage.lead) out.lead = plain(stage.lead);
  out.hint = say("hint", stage.hints[0].c); out.explain = say("explain", stage.explain);
  const list = (name, items) => { out[name] = items.map((c) => (c ? plain(c) : "")); if (items.some((c) => c && hasMaths(c))) html[`${name}Html`] = items.map((c) => (c ? make.inline(c) : "")); };
  if (stage.choices?.some((c) => c.why)) list("why", stage.choices.map((c) => c.why));
  if (stage.type === "quiz" || stage.type === "multi") {
    list("choices", stage.choices.map((c) => c.c));
    if (stage.type === "quiz") out.answer = stage.choices.findIndex((c) => c.right); else out.answers = stage.choices.flatMap((c, i) => (c.right ? [i] : []));
  } else if (stage.type === "truefalse") out.answer = stage.answer;
  else if (stage.type === "numeric") { for (const key of ["answer", "tol", "rtol", "unit"]) if (stage[key] !== undefined) out[key] = stage[key]; }
  else if (stage.type === "fillblank") out.accept = stage.accept;
  return { ...out, ...html, glyphs: make.used };
}

function compose(course, source, link, before = null, look = null, cap = Infinity) {
  const { glyphs: outlines = {}, ...set } = course.maths || { formulas: {} }, refs = numberRefs(course, source), tools = { maths: lookup(set), refs, link };
  const module = { id: source.id, title: source.title, summary: source.summary, stages: [] }, used = new Set();
  let previous = before;
  for (const stage of source.stages) {
    let made;
    try { made = stagePayload(stage, tools); } catch (error) { throw new Error(`${stage.file}:${stage.n}: ${error.message}`); }
    for (const id of made.glyphs) used.add(id);
    made.payload.prerequisiteStageIds = previous ? [previous] : [];
    const first = firstPayload(course.first, stage, look);
    if (first) made.payload.first = first;
    module.stages.push(made.payload); previous = stage.id;
  }
  if (used.size) module.glyphs = Object.fromEntries([...used].sort().map((id) => { if (!outlines[id]) throw new Error(`${course.id}: maths.json has no outline ${id}`); return [id, outlines[id]]; }));
  if (refs.size) module.refs = [...refs.values()].map(({ key, number, authors, year, title, where, href }) => ({ key, n: number, authors, year, title, where, href }));
  const written = () => json({ schemaVersion: 2, courseId: course.id, module }), apart = new Map();
  let text = written(), weight = gz(text.trimEnd());
  for (const { id, first } of weight > cap ? module.stages.filter((stage) => stage.first?.out).sort((a, b) => b.first.out.length - a.first.out.length) : []) {
    if (weight <= cap) break;
    first.text = nameOf(course.first.stages[id].h, look); first.rows = first.out.split("\n").length;
    apart.set(`${FOLDER(course.id)}/${first.text}.txt`, first.out);
    delete first.out;
    text = written(); weight = gz(text.trimEnd());
  }
  return { module, tools, text, weight, apart, last: previous };
}
export const weigh = (course, source) => compose(course, source, (href) => href).weight;

const over = (object, ...names) => ({ ...object, ...Object.fromEntries(names.filter((name) => object[name]).map((name) => [name, Array.isArray(object[name]) ? object[name].map(dressed) : dressed(object[name])])) });
const inPrint = (course) => ({
  ...course, card: over(course.card, "title", "shortTitle", "blurb", "outcomes"), skills: course.skills.map((skill) => over(skill, "title", "practice", "diagnostic", "risk")),
  modules: course.modules.map((module) => over(module, "title", "summary")), refs: course.refs.map((ref) => over(ref, "authors", "title", "where")),
});
export function build({ courses, paths, scripts, pages = {}, ideas = [], look = null, cap = MODULE_CAP, bankCap = BANK_CAP }) {
  const files = new Map(), report = { modules: [], notes: [] };
  courses = courses.map(inPrint).sort((a, b) => a.card.num.localeCompare(b.card.num));
  const seen = (what, key) => { const got = new Set(); for (const c of courses) { const v = key(c); if (got.has(v)) throw new Error(`two courses have the ${what} ${v}`); got.add(v); } };
  seen("number", (c) => c.card.num); seen("address", (c) => c.card.slug); seen("id", (c) => c.id);
  const ids = new Set(courses.map((c) => c.id));
  for (const c of courses) for (const need of c.card.prerequisites) if (!ids.has(need)) throw new Error(`${c.card.file}:${c.card.at.needs}: needs: ${need}, and there is no such course`);
  for (const p of paths) for (const id of p.courses) if (!ids.has(id)) throw new Error(`the path ${p.id} names ${id}, and there is no such course`);

  const places = new Map();
  for (const c of courses) { let at = 0; places.set(c.card.slug, new Map(c.modules.flatMap((m) => m.stages.map((s) => [s.id, at++])))); }
  const link = (href, node) => {
    const m = /^\/lab\/([a-z0-9-]+)\/(?:#([a-z0-9-]+))?$/.exec(href);
    if (!m || ["placement", "review", "challenge"].includes(m[1])) return href;
    if (!places.has(m[1])) { if (PLANNED.includes(m[1])) return null; throw new Error(`line ${node.n}: no course stands at ${href}`); }
    if (!m[2]) return href;
    const at = places.get(m[1]).get(m[2]);
    return at === undefined ? `/lab/${m[1]}/` : `/lab/${m[1]}/#s${at}`;
  };

  const skills = courses.flatMap((c) => c.skills.map((s, i) => ({ id: s.id, courseId: c.id, order: i + 1, title: s.title, practice: s.practice, diagnostic: s.diagnostic, risk: s.risk, ...(s.after && String(s.after) !== String(i ? c.skills[i - 1].id : "") ? { after: s.after } : {}) })));
  const skillById = new Map(skills.map((s) => [s.id, s]));
  const graph = skillGraph(courses, skills);
  files.set("assets/data/skill-graph.json", json({ schemaVersion: 1, skills: graph }));

  const stageCatalogue = {}, stagePoints = {}, byVariant = {}, review = [], challenge = [], topics = [], seo = [];
  for (const course of courses) {
    const { card } = course, maths = lookup(course.maths || { formulas: {} });
    const entries = [], points = [], modules = [], used = new Set();
    let index = 0, previous = null;
    for (const source of course.modules) {
      const { module, tools, text, weight, apart, last } = compose(course, source, link, previous, look, cap);
      for (const [file, said] of apart) files.set(file, said);
      previous = last;
      source.stages.forEach((stage, moduleIndex) => {
        const payload = module.stages[moduleIndex];
        if (used.has(stage.id)) throw new Error(`${course.id}: the id ${stage.id} stands twice`);
        used.add(stage.id);
        for (const id of stage.skills) if (skillById.get(id)?.courseId !== course.id) throw new Error(`${stage.file}:${stage.n}: ${id} is no skill of ${course.id}`);
        const value = stage.points ?? POINTS[stage.type];
        points.push(value);
        entries.push({ id: stage.id, index, moduleId: source.id, moduleIndex, type: stage.type, title: payload.title, skillIds: stage.skills, estimatedMinutes: stage.minutes, difficulty: stage.level, points: value });
        if (payload.variantId) { if (Object.hasOwn(byVariant, payload.variantId)) throw new Error(`the variant ${payload.variantId} belongs to ${byVariant[payload.variantId]} and ${course.id}:${stage.id}`); byVariant[payload.variantId] = `${course.id}:${stage.id}`; }
        if (QUESTIONS.includes(stage.type)) {
          const asked = question(stage, tools), base = { id: `${course.id}:${stage.id}`, courseId: course.id, moduleId: source.id, moduleTitle: source.title, stageId: stage.id, stageIndex: index, skillIds: stage.skills, variantId: payload.variantId, type: stage.type, title: payload.title };
          const { glyphs: inked, ...rest } = asked;
          review.push({ item: dealt({ ...base, ...rest }), inked, course, slug: card.slug });
        }
        index++;
      });
      report.modules.push({ course: course.id, module: source.id, raw: text.length, gz: weight });
      if (weight > cap) throw new Error(`${course.id}/${source.id} is ${weight} bytes compressed, ${cap} is the most`);
      files.set(`assets/data/courses/${course.id}/${source.id}.json`, text);
      modules.push(module);
    }
    files.set(`assets/data/courses/${course.id}/manifest.json`, json({
      schemaVersion: 2, id: course.id, title: card.title, totalStages: index,
      modules: modules.map((m) => ({ id: m.id, title: m.title, summary: m.summary, stageCount: m.stages.length, stages: entries.filter((e) => e.moduleId === m.id) })),
    }));
    files.set(`assets/data/courses/${course.id}.json`, json({ id: course.id, title: card.title, schemaVersion: 2, modules }));
    stageCatalogue[course.id] = entries; stagePoints[course.id] = points;
    topics.push({ id: course.id, slug: card.slug, num: card.num, title: card.title, shortTitle: card.shortTitle, level: card.level, stages: index, modules: modules.length, ways: digits(entries, (e) => skillById.get(e.skillIds[0]).order), times: digits(entries, (e) => e.estimatedMinutes), blurb: card.blurb, tags: card.tags, prerequisites: card.prerequisites, outcomes: card.outcomes });
    seo.push({ id: course.id, slug: card.slug, number: card.num, name: card.title, pageTitle: `${card.title} — Econometrics Lab`, description: card.blurb, image: `/assets/img/${card.image}`, level: card.level, modules: modules.map(({ id, title, summary, stages }) => { const figure = firstPicture(course.id, stages); return { id, title, summary, ...(figure ? { figure } : {}) }; }) });
    for (const skill of course.skills) {
      const seed = skillById.get(skill.id);
      if (!skill.variants.length) { challenge.push(...GENERATED(seed, skills.filter((s) => s.courseId === course.id)).map((item) => ({ item, inked: new Set(), course }))); continue; }
      skill.variants.forEach((variant) => {
        const { glyphs: inked, ...rest } = question(variant, { maths, refs: new Map(), link });
        challenge.push({ item: { id: `${skill.id}:${variant.variantId}`, variantId: variant.variantId, skillId: skill.id, courseId: course.id, type: "quiz", title: skill.title, ...rest }, inked, course });
      });
    }
  }

  function bank(name, version, rows) {
    const pack = (list) => {
      const glyphs = {};
      for (const { inked, course } of list) for (const id of [...inked].sort()) { const d = course.maths.glyphs[id]; if (glyphs[id] && glyphs[id] !== d) throw new Error(`two outlines are called ${id}`); glyphs[id] = d; }
      return { schemaVersion: version, ...(Object.keys(glyphs).length ? { glyphs } : {}), items: list.map((row) => row.item) };
    };
    const whole = json(pack(rows)), weight = gz(whole), split = weight > bankCap;
    report[name] = { items: rows.length, gz: weight, split };
    files.set(`assets/data/${name}-bank.json`, split ? json({ schemaVersion: version, courses: courses.map((c) => c.id) }) : whole);
    if (!split) return;
    for (const course of courses) files.set(`assets/data/${name}-bank/${course.id}.json`, json(pack(rows.filter((row) => row.course === course))));
    report.notes.push(`the ${name} bank is ${weight} bytes compressed and stands in ${courses.length} parts, one a course`);
  }
  bank("review", 2, review);
  bank("challenge", 1, challenge);

  const scriptOf = new Map(Object.entries(scripts));
  const put = (name, text) => { files.set(`assets/js/${name}.js`, text); scriptOf.set(name, text); };
  put("course-catalog", catalogue(topics, paths));
  put("skill-catalog", skillCatalogue(skills.map(({ practice, diagnostic, risk, ...star }) => star), Object.fromEntries(courses.map((c) => [c.id, c.skills.map((s) => s.id)]))));
  put("skill-notes", skillNotes(skills));
  put("review-catalog", `(() => {\n  "use strict";\n  window.REVIEW_ITEMS = Object.freeze(${js(review.map(({ item: { id, courseId, stageIndex, stageId, skillIds, variantId, type, title } }) => ({ id, courseId, stageIndex, stageId, skillIds, variantId, type, title })))}.map(Object.freeze));\n})();\n`);
  const stageIds = Object.fromEntries(Object.entries(stageCatalogue).map(([id, list]) => [id, list.map((s) => s.id)]));
  put("stage-catalog", `(() => {\n  "use strict";\n  const ids = ${js(stageIds)};\n  const points = ${js(stagePoints)};\n  window.COURSE_STAGE_IDS = Object.freeze(Object.fromEntries(Object.entries(ids).map(([id, list]) => [id, Object.freeze(list)])));\n  window.COURSE_STAGE_POINTS = Object.freeze(Object.fromEntries(Object.entries(points).map(([id, values]) => [id, Object.freeze(values)])));\n})();\n`);
  files.set("assets/js/lab-suite.bundle.js", ["course-catalog", "skill-catalog", "stage-catalog", "mastery", "skill-mastery", "storage", "gamify", "auth"].map((name) => { if (!scriptOf.has(name)) throw new Error(`the bundle needs ${name}.js`); return `\n;\n${scriptOf.get(name)}`; }).join(""));

  const rows = (list) => list.join("\n");
  files.set("shared/review-manifest.js", `export const REVIEW_ITEM_BY_ID = Object.freeze({\n${rows(review.map(({ item, slug }) => `  ${js(item.id)}: Object.freeze(${js({ id: item.id, courseId: item.courseId, courseSlug: slug, moduleId: item.moduleId, stageId: item.stageId, stageIndex: item.stageIndex, skillIds: item.skillIds, variantId: item.variantId, type: item.type })}),`))}\n});\nexport const REVIEW_ITEMS = Object.freeze(Object.values(REVIEW_ITEM_BY_ID));\nexport const REVIEW_ITEM_IDS = Object.freeze(Object.keys(REVIEW_ITEM_BY_ID));\nexport function hasReviewItem(id) { return typeof id === "string" && Object.hasOwn(REVIEW_ITEM_BY_ID, id); }\n`);
  files.set("shared/stage-manifest.js", `export const COURSE_STAGE_BY_ID = Object.freeze({\n${rows(Object.entries(stageCatalogue).flatMap(([courseId, list]) => list.map((stage) => `  ${js(`${courseId}:${stage.id}`)}: Object.freeze(${js({ ...stage, courseId })}),`)))}\n});\nexport const COURSE_STAGE_IDS = Object.freeze(Object.keys(COURSE_STAGE_BY_ID));\nexport const COURSE_STAGE_BY_VARIANT = Object.freeze(${js(byVariant)});\nexport function stageKey(courseId, stageId) { return typeof courseId === "string" && typeof stageId === "string" ? courseId + ":" + stageId : ""; }\n`);
  files.set("shared/skill-manifest.js", `export const SKILL_BY_ID = Object.freeze({\n${rows(skills.map((s) => `  ${js(s.id)}: Object.freeze(${js({ id: s.id, courseId: s.courseId, order: s.order })}),`))}\n});\nexport const SKILL_IDS = Object.freeze(Object.keys(SKILL_BY_ID));\n`);
  files.set("shared/course-points.js", `export const COURSE_STAGE_POINTS = Object.freeze({\n${rows(Object.entries(stagePoints).map(([id, values]) => `  ${js(id)}: Object.freeze(${js(values)}),`))}\n});\nexport function pointsForProgress(progress) { let total=0; for (const [model,value] of Object.entries(progress||{})) { if (!Object.hasOwn(COURSE_STAGE_POINTS,model)||!Array.isArray(value&&value.done)) continue; const weights=COURSE_STAGE_POINTS[model], seen=new Set(); for (const index of value.done) { if (!Number.isInteger(index)||index<0||index>=weights.length||seen.has(index)) continue; seen.add(index); total+=weights[index]; } } return total; }\n`);
  files.set("shared/course-seo.js", `export const SITE_ORIGIN = ${js(SITE)};\nconst freezeTopic=(topic)=>Object.freeze({...topic,path:\`/lab/\${topic.slug}/\`,modules:Object.freeze(topic.modules.map((module)=>Object.freeze(module)))});\nexport const COURSE_TOPICS=Object.freeze(${js(seo)}.map(freezeTopic));\nexport const COURSE_BY_ID=Object.freeze(Object.fromEntries(COURSE_TOPICS.map((topic)=>[topic.id,topic])));\nexport const COURSE_BY_SLUG=Object.freeze(Object.fromEntries(COURSE_TOPICS.map((topic)=>[topic.slug,topic])));\n`);

  const total = topics.reduce((n, t) => n + t.stages, 0);
  if (pages["sitemap.xml"]) files.set("sitemap.xml", sitemapWith(pages["sitemap.xml"], topics, SITE));
  if (pages["lab/index.html"]) files.set("lab/index.html", labIndex(pages["lab/index.html"], { topics, first: paths[0].courses, skills: skills.length, ideas }));
  Object.assign(report, { courses: topics.length, stages: total, skills: skills.length, questions: review.length, variants: challenge.length, topics, seo });
  return { files, report };
}
