import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { COURSE_STAGE_POINTS } from "../shared/course-points.js";
import { COURSE_TOPICS, SITE_ORIGIN } from "../shared/course-seo.js";
import { cookie, getCookie, signSession, verifySession } from "../shared/session.js";
import { workerSource, expect } from "./lib/source-scan.mjs";
import { servedFiles } from "./lib/served-tree.mjs";
import { MODULE_CAP } from "../scripts/lab/build.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TEST_DIR, "..");
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");

function filesUnder(directory, predicate = () => true) {
  const out = [];
  const walk = (current) => {
    for (const name of readdirSync(path.join(ROOT, current))) {
      const relative = path.join(current, name);
      const stat = statSync(path.join(ROOT, relative));
      if (stat.isDirectory()) walk(relative);
      else if (predicate(relative)) out.push(relative);
    }
  };
  walk(directory);
  return out;
}

const context = { window: {}, console };
vm.createContext(context);
for (const file of ["assets/js/course-catalog.js", "assets/js/skill-catalog.js", "assets/js/stage-catalog.js"]) {
  vm.runInContext(read(file), context, { filename: file });
}

const legacyTopicIds = ["ols", "iv2sls", "did", "var", "panel", "logit", "gmm"];
const firstTopicIds = [...legacyTopicIds, "foundations", "mle", "forecast", "coint", "financial"];
const topicIds = [...context.window.TOPIC_META.map((topic) => topic.id)];
assert.deepEqual(topicIds.slice(0, firstTopicIds.length), firstTopicIds, "the twelve first courses keep their ids and their order: a new course only follows them");
assert.deepEqual(filesUnder("courses", (file) => path.basename(file) === "course.md").map((file) => file.split(path.sep)[1]).sort(), [...topicIds].sort(), "every folder in courses/ is a course of the catalogue");
assert.deepEqual(COURSE_TOPICS.map((topic) => topic.id), topicIds, "SEO course ids drifted");
assert.equal(new Set(COURSE_TOPICS.map((topic) => topic.slug)).size, topicIds.length, "course slugs must be unique");

const seoById = Object.fromEntries(COURSE_TOPICS.map((topic) => [topic.id, topic]));

const defaults = { read: 5, code: 10, interactive: 10, conceptlab: 10, codechallenge: 20, case: 15, match: 15, quiz: 15, truefalse: 10, fillblank: 15, numeric: 20, multi: 20 };
const knownTypes = new Set(Object.keys(defaults));

for (const meta of context.window.TOPIC_META) {
  const course = JSON.parse(read(`assets/data/courses/${meta.id}.json`));
  const seo = seoById[meta.id];
  assert(seo, `${meta.id}: missing search metadata`);
  assert.equal(meta.slug, seo.slug, `${meta.id}: browser slug drifted`);
  assert.equal(meta.num, seo.number, `${meta.id}: browser course number drifted`);
  assert.equal(meta.title, seo.name, `${meta.id}: browser course name drifted`);
  assert.equal(meta.blurb, seo.description, `${meta.id}: browser course description drifted`);
  assert.equal(meta.level, seo.level, `${meta.id}: browser course level drifted`);
  assert.equal(course.title, seo.name, `${meta.id}: visible H1 and search name drifted`);
  assert.equal(seo.pageTitle, `${seo.name} — Econometrics Lab`, `${meta.id}: page title drifted`);
  assert.equal(course.modules.length, meta.modules, `${meta.id}: module count metadata drifted`);
  assert.deepEqual(
    JSON.parse(JSON.stringify(course.modules.map(({ title, summary }) => ({ title, summary })))),
    seo.modules.map(({ title, summary }) => ({ title, summary })),
    `${meta.id}: crawlable module outline drifted`,
  );
  const stages = course.modules.flatMap((module) => module.stages);
  assert.equal(stages.length, meta.stages, `${meta.id}: stage count metadata drifted`);

  const points = [];
  for (const [index, stage] of stages.entries()) {
    const label = `${meta.id} stage ${index}`;
    assert(knownTypes.has(stage.type), `${label}: unknown type ${stage.type}`);
    assert(typeof stage.title === "string" && stage.title.trim(), `${label}: missing title`);
    if (stage.points != null) assert(Number.isSafeInteger(stage.points) && stage.points >= 0, `${label}: invalid points`);
    points.push(stage.points ?? defaults[stage.type]);

    if (stage.type === "read") assert(typeof stage.html === "string" && stage.html.trim(), `${label}: read.html missing`);
    if (stage.type === "code") assert(typeof stage.code === "string" && stage.code.trim(), `${label}: code.code missing`);
    if (stage.type === "interactive") {
      assert(Array.isArray(stage.params) && stage.params.length, `${label}: interactive params missing`);
      assert.equal(typeof stage.template, "string", `${label}: interactive template missing`);
      for (const param of stage.params) {
        assert(typeof param.name === "string" && /^\w+$/.test(param.name), `${label}: param name invalid`);
        for (const field of ["min", "max", "step", "value"]) assert(Number.isFinite(param[field]), `${label}: param ${field} invalid`);
        assert(param.min < param.max && param.step > 0 && param.value >= param.min && param.value <= param.max, `${label}: param bounds invalid`);
        assert(stage.template.includes(`{{${param.name}}}`), `${label}: template omits ${param.name}`);
      }
    }
    if (stage.type === "conceptlab") {
      assert(stage.param && ["min", "max", "step", "value"].every((field) => Number.isFinite(stage.param[field])), `${label}: concept lab control missing`);
      assert(typeof stage.insight === "string" && stage.insight.trim(), `${label}: concept lab insight missing`);
    }
    if (stage.type === "codechallenge") {
      assert(typeof stage.starter === "string" && stage.starter.trim(), `${label}: starter code missing`);
      assert(typeof stage.tests === "string" && /assert\b/.test(stage.tests), `${label}: deterministic grader missing`);
      assert(Array.isArray(stage.hints) && stage.hints.length >= 1 && stage.hints.length <= 3, `${label}: one to three hints, each a bigger push`);
    }
    if (stage.type === "case") assert(Array.isArray(stage.steps) && stage.steps.length >= 2, `${label}: case decisions missing`);
    if (stage.type === "match") assert(Array.isArray(stage.pairs) && stage.pairs.length >= 3, `${label}: match pairs missing`);
    if (["quiz", "truefalse", "multi", "numeric", "fillblank"].includes(stage.type)) {
      assert(typeof stage.prompt === "string" && stage.prompt.trim(), `${label}: question prompt missing`);
    }
    if (stage.type === "quiz") {
      assert(Array.isArray(stage.choices) && stage.choices.length >= 2, `${label}: choices missing`);
      assert(Number.isInteger(stage.answer) && stage.answer >= 0 && stage.answer < stage.choices.length, `${label}: answer invalid`);
    }
    if (stage.type === "truefalse") assert.equal(typeof stage.answer, "boolean", `${label}: boolean answer invalid`);
    if (stage.type === "multi") {
      assert(Array.isArray(stage.choices) && stage.choices.length >= 2, `${label}: choices missing`);
      assert(Array.isArray(stage.answers) && stage.answers.length, `${label}: answers missing`);
      assert.equal(new Set(stage.answers).size, stage.answers.length, `${label}: duplicate answer index`);
      assert(stage.answers.every((answer) => Number.isInteger(answer) && answer >= 0 && answer < stage.choices.length), `${label}: answer index invalid`);
    }
    if (stage.type === "numeric") {
      assert(Number.isFinite(stage.answer), `${label}: numeric answer invalid`);
      assert(Number.isFinite(stage.tol) || Number.isFinite(stage.rtol), `${label}: numeric tolerance missing`);
      if (stage.tol != null) assert(Number.isFinite(stage.tol) && stage.tol >= 0, `${label}: absolute tolerance invalid`);
      if (stage.rtol != null) assert(Number.isFinite(stage.rtol) && stage.rtol >= 0, `${label}: relative tolerance invalid`);
    }
    if (stage.type === "fillblank") {
      assert.equal((String(stage.prompt).match(/___/g) || []).length, 1, `${label}: prompt needs exactly one blank`);
      assert(Array.isArray(stage.accept) && stage.accept.length && stage.accept.every((answer) => typeof answer === "string" && answer.trim()), `${label}: accept list invalid`);
    }
  }
  assert.deepEqual(points, COURSE_STAGE_POINTS[meta.id], `${meta.id}: server scoring manifest drifted`);
  assert.deepEqual(points, Array.from(context.window.COURSE_STAGE_POINTS[meta.id]), `${meta.id}: browser scoring manifest drifted`);

  const payloadFile = `assets/data/courses/${meta.id}.json`;
  assert(existsSync(path.join(ROOT, payloadFile)), `${meta.id}: generated course payload missing`);
  const payloadSource = read(payloadFile);
  const payload = JSON.parse(payloadSource);
  assert.equal(payload.schemaVersion, 2, `${meta.id}: unsupported payload schema`);
  assert.equal(payload.id, meta.id);
  assert.equal(payload.modules.length, meta.modules);
  const payloadStages = payload.modules.flatMap((module) => module.stages);
  assert.equal(payloadStages.length, meta.stages);
  const stageIds = payloadStages.map((stage) => stage.id);
  assert.equal(new Set(stageIds).size, stageIds.length, `${meta.id}: stage ids must be unique`);
  assert(stageIds.every((id) => /^[a-z0-9][a-z0-9-]{2,127}$/.test(id)), `${meta.id}: stage ids must be stable slugs`);
  for (const stage of payloadStages) {
    assert(Array.isArray(stage.skillIds) && stage.skillIds.length, `${stage.id}: skill links missing`);
    assert(Number.isInteger(stage.estimatedMinutes) && stage.estimatedMinutes > 0, `${stage.id}: estimated minutes missing`);
    assert(["core", "applied", "advanced"].includes(stage.difficulty), `${stage.id}: difficulty missing`);
    assert(Array.isArray(stage.prerequisiteStageIds), `${stage.id}: prerequisites missing`);
  }
  const manifest = JSON.parse(read(`assets/data/courses/${meta.id}/manifest.json`));
  assert.equal(manifest.totalStages, meta.stages, `${meta.id}: module manifest stage count drifted`);
  assert.deepEqual(seoById[meta.id].modules.map((module) => module.id), manifest.modules.map((module) => module.id), `${meta.id}: Worker module ids drifted from the manifest the page fetches`);
  for (const module of manifest.modules) {
    const moduleSource = read(`assets/data/courses/${meta.id}/${module.id}.json`);
    assert(gzipSync(moduleSource).byteLength <= MODULE_CAP, `${meta.id}/${module.id}: module exceeds its budget of ${MODULE_CAP} bytes compressed`);
  }
}
const stageTotal = context.window.TOPIC_META.reduce((sum, topic) => sum + topic.stages, 0);
assert(stageTotal >= 365, `the academy holds ${stageTotal} stages, no fewer than 365`);

{
  const lab = { window: {} };
  vm.createContext(lab);
  for (const file of ["assets/js/lab-core.js", "assets/js/project-catalog.js"]) vm.runInContext(read(file), lab, { filename: file });
  const packagesFor = (code) => Array.from(lab.window.Lab.packagesFor(code));
  const imported = (code) => code.split("\n").flatMap((line) => {
    const text = line.trim();
    if (text.startsWith("import ")) return text.slice(7).split(",").map((part) => part.trim().split(/\s+/)[0].split(".")[0]);
    const from = text.match(/^from\s+([A-Za-z_][\w.]*)\s+import\b/);
    return from ? [from[1].split(".")[0]] : [];
  });
  const executables = [];
  for (const meta of context.window.TOPIC_META) {
    for (const module of JSON.parse(read(`assets/data/courses/${meta.id}/manifest.json`)).modules) {
      for (const stage of JSON.parse(read(`assets/data/courses/${meta.id}/${module.id}.json`)).module.stages) {
        if (stage.type === "code") executables.push([stage.id, stage.code]);
        if (stage.type === "interactive") executables.push([stage.id, stage.template.replace(/\{\{(\w+)\}\}/g, (_, name) => String(stage.params.find((param) => param.name === name).value))]);
        if (stage.type === "codechallenge") executables.push([stage.id, `${stage.starter}\n\n# Deterministic local grader\n${stage.tests}`]);
      }
    }
  }
  for (const project of lab.window.PROJECT_CATALOG) executables.push([project.id, project.code]);
  assert(executables.length >= 139, `the lazy-loader scan found ${executables.length} executable cells, fewer than the 136 stages and 3 projects it began with`);
  const stdlib = new Set("math random warnings re itertools io json collections functools typing statistics sys time datetime textwrap".split(" "));
  const owner = { numpy: "numpy", pandas: "pandas", scipy: "scipy", statsmodels: "statsmodels", patsy: "patsy", matplotlib: "matplotlib", mpl_toolkits: "matplotlib", pylab: "matplotlib" };
  const order = ["numpy", "pandas", "scipy", "statsmodels", "patsy", "matplotlib"];
  const sets = new Map();
  for (const [id, code] of executables) {
    const need = packagesFor(code);
    assert.equal(need[0], "numpy", `${id}: NumPy must load before every run`);
    const expected = new Set(["numpy"]);
    for (const name of imported(code)) {
      if (name === "pyodide" || name === "numpy" || stdlib.has(name)) continue;
      const mapped = packagesFor(`import ${name}`);
      assert(mapped.length > 1, `${id}: imports ${name}, which the lazy Python loader does not map to a Pyodide package`);
      assert(mapped.every((pkg) => need.includes(pkg)), `${id}: imports ${name}, but ${mapped.join("+")} is not loaded before the run`);
      expected.add(owner[name]);
    }
    if (/(^|[^\w.])pd\./m.test(code)) { assert(need.includes("pandas"), `${id}: uses pd without loading pandas`); expected.add("pandas"); }
    if (/(^|[^\w.])plt\./m.test(code)) { assert(need.includes("matplotlib"), `${id}: uses plt without loading Matplotlib`); expected.add("matplotlib"); }
    if (/(^|[^\w.])matplotlib\./m.test(code)) expected.add("matplotlib");
    if (expected.has("statsmodels")) { expected.add("scipy"); expected.add("pandas"); }
    assert.deepEqual(need, order.filter((name) => expected.has(name)), `${id}: the lazy Python loader downloads more or less than the cell imports`);
    sets.set(need.join("+"), (sets.get(need.join("+")) || 0) + 1);
  }
  assert(sets.get("numpy") > 0, "no cell boots NumPy alone any more");
  assert.deepEqual(packagesFor("x = pd.Series([1])\nplt.plot(x)"), ["numpy", "pandas", "matplotlib"], "PREAMBLE globals must still load their packages");
  assert.deepEqual(packagesFor("def f():\n    import statsmodels.formula.api as smf"), ["numpy", "pandas", "scipy", "statsmodels"], "an indented statsmodels import must name the pandas and SciPy it installs");
  assert.deepEqual(packagesFor("from scipy import stats"), ["numpy", "scipy"], "from-imports must resolve");
  assert.deepEqual(packagesFor("from mpl_toolkits.mplot3d import Axes3D\nmy_pd.x = obj.plt.y"), ["numpy", "matplotlib"], "only bare globals count");
  assert.deepEqual(packagesFor("print(1)"), ["numpy"], "a plain run must boot NumPy only");
  assert.deepEqual(packagesFor("import numpy as np; import scipy.stats as st; import statsmodels.api as sm"), ["numpy", "pandas", "scipy", "statsmodels"], "imports after a semicolon must resolve");
  assert.deepEqual(packagesFor("if True: import pandas as pd"), ["numpy", "pandas"], "an import in a one-line block must resolve");
  assert.deepEqual(packagesFor("try:\n    import patsy\nexcept ImportError: import scipy"), ["numpy", "scipy", "patsy"], "an import after except must resolve");
  assert.deepEqual(packagesFor("# note: import scipy later\nx = 1  # then: import statsmodels"), ["numpy"], "an import inside a comment must not load anything");
  assert.deepEqual(packagesFor("import math\nimport warnings, itertools"), ["numpy"], "standard-library imports must not load a package");
}
assert(context.window.SKILL_CATALOG.length >= 84, `the academy holds ${context.window.SKILL_CATALOG.length} skills, no fewer than 84`);
assert.equal(new Set(context.window.SKILL_CATALOG.map((skill) => skill.id)).size, context.window.SKILL_CATALOG.length, "skill ids must be unique");

const placementBank = JSON.parse(read("assets/data/placement-bank.json"));
assert.equal(placementBank.schemaVersion, 1, "placement bank schema version drifted");
assert.equal(placementBank.questions.length, 15, "placement diagnostic must contain exactly 15 questions");
assert.equal(new Set(placementBank.questions.map((item) => item.id)).size, 15, "placement question ids must be unique");
assert.deepEqual(
  Object.fromEntries([...new Set(placementBank.questions.map((item) => item.type))].sort().map((type) => [
    type, placementBank.questions.filter((item) => item.type === type).length,
  ])),
  { boolean: 3, choice: 3, fill: 3, multi: 3, numeric: 3 },
  "placement bank must balance all five question formats",
);
assert.deepEqual(
  Object.fromEntries([...new Set(placementBank.questions.map((item) => item.difficulty))].sort().map((difficulty) => [
    difficulty, placementBank.questions.filter((item) => item.difficulty === difficulty).length,
  ])),
  { advanced: 5, applied: 5, foundation: 5 },
  "placement bank must balance all three difficulty bands",
);
assert.deepEqual(
  [...new Set(placementBank.questions.map((item) => item.topic))].sort(),
  [...legacyTopicIds].sort(),
  "placement bank must cover every course topic",
);
for (const item of placementBank.questions) {
  const label = `placement ${item.id}`;
  assert.match(item.id, /^[a-z0-9-]+$/, `${label}: id must be a stable slug`);
  assert(typeof item.prompt === "string" && item.prompt.trim(), `${label}: prompt missing`);
  assert(typeof item.explanation === "string" && item.explanation.trim(), `${label}: explanation missing`);
  assert(typeof item.topicTitle === "string" && item.topicTitle.trim(), `${label}: topic title missing`);
  if (item.type === "choice") {
    assert(Array.isArray(item.choices) && item.choices.length >= 2, `${label}: choices missing`);
    assert(Number.isInteger(item.answer) && item.answer >= 0 && item.answer < item.choices.length, `${label}: answer invalid`);
  } else if (item.type === "boolean") {
    assert.equal(typeof item.answer, "boolean", `${label}: boolean answer invalid`);
  } else if (item.type === "multi") {
    assert(Array.isArray(item.choices) && item.choices.length >= 2, `${label}: choices missing`);
    assert(Array.isArray(item.answers) && item.answers.length > 0, `${label}: answers missing`);
    assert.equal(new Set(item.answers).size, item.answers.length, `${label}: duplicate answer index`);
    assert(item.answers.every((answer) => Number.isInteger(answer) && answer >= 0 && answer < item.choices.length), `${label}: answer index invalid`);
  } else if (item.type === "numeric") {
    assert(Number.isFinite(item.answer), `${label}: numeric answer invalid`);
    assert(Number.isFinite(item.tolerance) && item.tolerance >= 0, `${label}: numeric tolerance invalid`);
  } else if (item.type === "fill") {
    assert.equal((item.prompt.match(/___/g) || []).length, 1, `${label}: prompt needs exactly one blank`);
    assert(Array.isArray(item.accept) && item.accept.length > 0 && item.accept.every((answer) => typeof answer === "string" && answer.trim()), `${label}: accepted answers missing`);
    assert(typeof item.displayAnswer === "string" && item.displayAnswer.trim(), `${label}: display answer missing`);
  } else {
    assert.fail(`${label}: unknown type ${item.type}`);
  }
}

const sitemap = read("sitemap.xml");
const sitemapURLs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert.deepEqual(sitemapURLs, [
  `${SITE_ORIGIN}/`,
  `${SITE_ORIGIN}/lab/`,
  ...COURSE_TOPICS.map((topic) => SITE_ORIGIN + topic.path),
  `${SITE_ORIGIN}/lab/projects/macro-forecasting-desk/`,
  `${SITE_ORIGIN}/lab/projects/fx-volatility-risk/`,
  `${SITE_ORIGIN}/lab/projects/factor-pricing-lab/`,
  `${SITE_ORIGIN}/lab/placement/`,
  `${SITE_ORIGIN}/lab/review/`,
], "sitemap must contain only final canonical pages");
for (const page of ["lab/placement/index.html", "lab/review/index.html"]) {
  const html = read(page);
  assert(!/<meta name="robots" content="[^"]*noindex/.test(html), `${page}: listed in the sitemap so must stay indexable`);
  assert(html.includes(`<link rel="canonical" href="${SITE_ORIGIN}/${page.replace(/index\.html$/, "")}">`), `${page}: canonical must match its sitemap entry`);
}
assert(!/<(?:priority|changefreq)>/.test(sitemap), "sitemap must not contain ignored priority/changefreq hints");
assert.match(read("articles/index.html"), /<meta name="robots" content="noindex,follow">/, "empty articles page must stay noindex");
assert(!sitemap.includes("/articles/"), "empty articles page must not be in the sitemap");

const labIndex = read("lab/index.html");
const labCourse = read("lab/course.html");
const labReview = read("lab/review/index.html");
const labPlacement = read("lab/placement/index.html");
const staticCourseLinks = [...labIndex.matchAll(/<a class="model-card" href="([^"]+)">/g)].map((match) => match[1]);
assert.deepEqual(staticCourseLinks, COURSE_TOPICS.map((topic) => topic.path), "static Lab links must exactly match canonical course paths");
for (const topic of COURSE_TOPICS) {
  assert(labIndex.includes(`href="${topic.path}"`), `${topic.id}: missing static crawlable Lab link`);
  assert(labIndex.includes(SITE_ORIGIN + topic.path), `${topic.id}: Lab JSON-LD URL drifted`);
}
assert(!labIndex.includes("/lab/course?m="), "Lab must not advertise legacy query-string course URLs");

const labBundle = read("assets/js/lab-suite.bundle.js");
for (const source of ["course-catalog", "skill-catalog", "stage-catalog", "mastery", "skill-mastery", "storage", "gamify", "auth"]) {
  assert(labBundle.includes(read(`assets/js/${source}.js`).trim()), `lab bundle must include ${source}.js`);
}
assert(labIndex.includes("/assets/js/lab-suite.bundle.js"), "Lab catalogue must load the shared lab bundle");
assert(labCourse.includes("/assets/js/lab-suite.bundle.js"), "Course shell must load the shared lab bundle");
for (const asset of ["lab-suite.bundle.js", "lab-review.js"]) {
  assert(labReview.includes(`/assets/js/${asset}`), `Daily review must load ${asset}`);
}
for (const heavyweight of ["lab-core.js", "pyodide.js"]) {
  assert(!labReview.includes(`/assets/js/${heavyweight}`), `Daily review must not load ${heavyweight}`);
  assert(!labPlacement.includes(`/assets/js/${heavyweight}`), `Placement diagnostic must not load ${heavyweight}`);
}
for (const asset of ["storage.js", "auth.js", "placement.js"]) {
  assert(labPlacement.includes(`/assets/js/${asset}`), `Placement diagnostic must load ${asset}`);
}
assert(labPlacement.includes('href="https://anilkaya.org/lab/placement/"'), "Placement diagnostic canonical drifted");
assert(labPlacement.includes('href="/lab/"'), "Placement diagnostic must retain a crawlable Lab fallback");
for (const page of [labIndex, labCourse, labReview, labPlacement]) assert(!/\/(?:courses|scripts\/lab)\/[\w-]+\/?[\w.-]*\.(?:md|json)/.test(page.replace(/\/assets\/data\/courses\//g, "")), "no page loads the lessons' source: it loads what the generator writes");

for (const file of ["index.html", "articles/index.html", "lab/index.html", "lab/course.html", "lab/review/index.html", "lab/placement/index.html"]) {
  assert(read(file).includes('<meta property="og:site_name" content="Anıl Kaya">'), `${file}: site name signal drifted`);
}
const homeGraphs = [...read("index.html").matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap((match) => JSON.parse(match[1])["@graph"] || []);
const website = homeGraphs.find((entry) => entry["@type"] === "WebSite");
assert.equal(website?.name, "Anıl Kaya", "homepage WebSite name drifted");

const version = read("assets/version.txt").trim();
assert.match(version, /^\d+$/, "asset version must be an integer");
const fontsVersion = read("assets/fonts-version.txt").trim();
assert.match(fontsVersion, /^\d+$/, "fonts version must be an integer");
assert(Number(fontsVersion) <= Number(version),
  "assets/fonts-version.txt is the asset version at which a font last changed, so it never runs ahead of assets/version.txt");
for (const token of ["assets/version.txt", "assets/fonts-version.txt"]) {
  assert(!read(".assetsignore").split(/\r?\n/).some((line) => line === token || line === "*.txt" || line === "assets/*.txt"),
    `.assetsignore must treat ${token} like the other version token: both ship in the static bundle under a one-hour _headers rule`);
}
assert.equal(labCourse.match(/<html[^>]+data-asset-version="(\d+)"/)?.[1], version, "course payload version must match asset version");
assert.equal(labReview.match(/<html[^>]+data-asset-version="(\d+)"/)?.[1], version, "review payload version must match asset version");
assert.equal(labPlacement.match(/<html[^>]+data-asset-version="(\d+)"/)?.[1], version, "placement payload version must match asset version");
const documents = [...filesUnder("articles", (file) => file.endsWith(".html")), ...filesUnder("lab", (file) => file.endsWith(".html")), "index.html", "404.html"];
const referenceFiles = [...documents, "assets/css/base.css", "assets/css/site.css"];
let referenceCount = 0;
let fontReferenceCount = 0;
for (const file of referenceFiles) {
  const source = read(file);
  const assetPattern = /["'(](\/assets\/[^"')?#]+\.(?:css|js|woff2))(?:\?v=(\d+))?/g;
  for (const match of source.matchAll(assetPattern)) {
    const font = match[1].endsWith(".woff2");
    const expected = font ? fontsVersion : version;
    if (font) fontReferenceCount++; else referenceCount++;
    assert.equal(match[2], expected, `${file}: ${match[1]} must use ?v=${expected} (${font ? "assets/fonts-version.txt" : "assets/version.txt"})`);
    assert(existsSync(path.join(ROOT, match[1].slice(1))), `${file}: missing ${match[1]}`);
  }
}
assert(referenceCount >= 40, "too few versioned asset references were checked");
assert(fontReferenceCount >= 14, "too few versioned font references were checked: six @font-face URLs and the Google Sans preloads");

for (const file of filesUnder("assets/js", (name) => name.endsWith(".js"))) {

  if (file === "assets/js/storage.js" || file === "assets/js/lab-suite.bundle.js") continue;
  assert(!read(file).includes("localStorage"), `${file}: access storage only through IEWTStorage`);
}

for (const file of filesUnder("assets/img", (name) => /^og.*\.png$/.test(name))) {
  const header = readFileSync(path.join(ROOT, file)).subarray(0, 26);
  assert.equal(header.readUInt32BE(16), 1200, `${file}: Open Graph width must be 1200`);
  assert.equal(header.readUInt32BE(20), 630, `${file}: Open Graph height must be 630`);
  assert.equal(header[25], 3, `${file}: run scripts/optimize-og-images.py — share cards must be palette PNGs`);
}

function clientHarness(seed = {}, fetchImpl = async () => { throw new Error("unexpected fetch"); }) {
  const values = new Map(Object.entries(seed));
  const listeners = new Map();
  const windowListeners = new Map();
  class ClientEvent {
    constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
  }
  class ClientCustomEvent extends ClientEvent {}
  const eventTarget = (registry) => ({
    addEventListener(type, listener) {
      if (!registry.has(type)) registry.set(type, []);
      registry.get(type).push(listener);
    },
    dispatchEvent(event) {
      for (const listener of registry.get(event.type) || []) listener(event);
      return true;
    },
  });
  const documentEvents = eventTarget(listeners);
  const windowEvents = eventTarget(windowListeners);
  const document = {
    ...documentEvents,
    body: { appendChild() {} },
    createElement() {
      return {
        className: "", textContent: "", _t: null,
        classList: { add() {}, remove() {} },
        setAttribute() {},
      };
    },
    querySelectorAll() { return []; },
  };
  const window = {
    ...windowEvents,
    TOPIC_META: [{ id: "ols", stages: 4 }],
  };
  const localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
  const sandbox = {
    window, document, localStorage,
    Event: ClientEvent, CustomEvent: ClientCustomEvent,
    fetch: fetchImpl, Response, Headers,
    location: { href: "" }, console,
    setTimeout, clearTimeout,
  };
  window.document = document;
  vm.createContext(sandbox);
  return { sandbox, window, document, values };
}

const plain = (value) => JSON.parse(JSON.stringify(value));
const runClient = (harness, file) => vm.runInContext(read(file), harness.sandbox, { filename: file });

{
  const harness = clientHarness({
    "iewt:progress": JSON.stringify({ ols: { done: [0] } }),
    "iewt:gamify": JSON.stringify({ points: 5, streak: 1, last: "2026-07-13" }),
  });
  runClient(harness, "assets/js/storage.js");
  const storage = harness.window.IEWTStorage;
  assert.deepEqual(plain(storage.progress()), { ols: { done: [0] } }, "legacy anonymous progress must migrate");
  storage.setMastery({
    "ols:ols-line-04": { level: 1, dueDay: "2026-07-14", attempts: 1, correct: 99, lastResult: true, lastAttemptId: "anon-1", updatedAt: 10 },
    "invalid item": { level: 99, dueDay: "never" },
  });
  storage.queueMasteryAttempt({ itemId: "ols:ols-line-04", attemptId: "anon-1", correct: true, hinted: false, day: "2026-07-13" });
  storage.setPlacement({
    band: "foundation", score: 3, total: 15, completedDay: "2026-07-13", recommendedTopic: "ols",
    responses: ["must-not-persist"],
  });
  storage.bindOwner("g_account_a", { announce: true });
  assert.deepEqual(plain(storage.progress()), { ols: { done: [0] } }, "first account must claim pre-sign-in progress");
  assert.equal(storage.mastery()["ols:ols-line-04"].level, 1, "first account must claim pre-sign-in mastery");
  assert.equal(storage.mastery()["ols:ols-line-04"].correct, 1, "mastery correctness cannot exceed attempts");
  assert.equal(storage.masteryOutbox().length, 1, "first account must claim queued review attempts");
  assert.deepEqual(plain(storage.placement()), {
    band: "foundation", score: 3, total: 15, completedDay: "2026-07-13", recommendedTopic: "ols",
  }, "first account must claim only the minimal sanitized placement result");
  storage.setProgress({ ols: { done: [0, 1] } });
  storage.setGamify({ points: 15, streak: 2, last: "2026-07-14" });
  storage.setSyncGeneration(3);
  storage.bindOwner(null, { claimAnonymous: false, announce: true });
  assert.deepEqual(plain(storage.progress()), {}, "signed-out scope must not expose account progress");
  assert.equal(storage.placement(), null, "signed-out scope must not expose account placement");
  storage.setProgress({ ols: { done: [2] } });
  storage.bindOwner("g_account_b", { announce: true });
  assert.deepEqual(plain(storage.progress()), { ols: { done: [2] } }, "second account must claim only current anonymous work");
  storage.bindOwner("g_account_a", { announce: true });
  assert.deepEqual(plain(storage.progress()), { ols: { done: [0, 1] } }, "returning account scope was contaminated");
  assert.equal(storage.mastery()["ols:ols-line-04"].lastAttemptId, "anon-1", "returning account mastery was contaminated");
  assert.equal(storage.syncGeneration(), 3, "returning account lost its reset generation");
  const envelope = JSON.parse(harness.values.get("iewt:progress:v2:user%3Ag_account_a"));
  assert.equal(envelope.owner, "user:g_account_a", "persisted progress must carry its explicit owner");
  assert(!harness.values.has("iewt:progress"), "account data must never remain in the unscoped legacy key");
  storage.setGuideWidth(57.5);
  storage.bindOwner("g_account_b", { announce: true });
  storage.setProgress({ ols: { done: [2, 3] } });
  storage.setGamify({ points: 25, streak: 3, last: "2026-07-14" });
  storage.resetLearning("g_account_a", { generation: 4, announce: false });
  assert.deepEqual(plain(storage.progress()), { ols: { done: [2, 3] } }, "resetting a captured owner cleared the active account");
  assert.equal(storage.syncGeneration(), 0, "owner generations must remain isolated");
  assert.equal(storage.syncGeneration("g_account_a"), 4, "captured owner generation was not advanced");
  storage.bindOwner("g_account_a", { announce: true });
  assert.deepEqual(plain(storage.progress()), {}, "owner reset must clear progress");
  assert.deepEqual(plain(storage.gamify()), { points: 0, streak: 0, last: null }, "owner reset must clear gamification");
  assert.deepEqual(plain(storage.mastery()), {}, "owner reset must clear mastery");
  assert.deepEqual(plain(storage.masteryOutbox()), [], "owner reset must clear queued review attempts");
  assert.equal(storage.placement(), null, "owner reset must clear the placement result");
  assert.equal(storage.guideWidth(), 57.5, "learning reset must preserve guide width");
}

{
  const harness = clientHarness();
  runClient(harness, "assets/js/storage.js");
  runClient(harness, "assets/js/gamify.js");
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const day = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  harness.window.IEWTStorage.setGamify({ points: 0, streak: 100000, last: day(yesterday) });
  assert.equal(harness.window.Gamify.touch().streak, 100000, "review activity overflowed the streak cap");
  harness.window.IEWTStorage.setGamify({ points: 0, streak: 100000, last: day(yesterday) });
  assert.equal(harness.window.Gamify.award(5).streak, 100000, "course activity overflowed the streak cap");
}

async function waitFor(predicate, message) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (predicate()) return;
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.fail(message);
}

{
  const calls = [];
  let progressSaved = false;
  const response = (value, status = 200) => new Response(JSON.stringify(value), {
    status, headers: { "Content-Type": "application/json" },
  });
  const fetchImpl = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, "https://example.test");
    const method = options.method || "GET";
    calls.push(`${method} ${url.pathname}`);
    if (url.pathname === "/api/v2/bootstrap" && method === "GET") return Promise.resolve(response({
      user: { id: "g_bootstrap_merge", name: "Bootstrap Learner", email: "" },
      progress: {}, stats: { points: 0, streak: 0, last: null }, mastery: {}, placement: null, generation: 0,
      stableProgress: {}, skillMastery: {}, preferences: {
        activePathId: "balanced", sessionMinutes: 20, weeklyGoalMinutes: 100,
      }, projects: {},
    }));
    if (url.pathname === "/api/progress" && method === "PUT") {
      progressSaved = true;
      return Promise.resolve(response({ ok: true, done: [0], generation: 0 }));
    }
    if (url.pathname === "/api/stats" && method === "GET" && progressSaved) {
      return Promise.resolve(response({ stats: { points: 5, streak: 0, last: null }, generation: 0 }));
    }
    if (url.pathname === "/api/v2/preferences" && method === "PUT") {
      return Promise.resolve(response({
        preferences: { activePathId: "balanced", sessionMinutes: 20, weeklyGoalMinutes: 100 },
        generation: 0,
      }));
    }
    return Promise.resolve(response({ error: { code: "not_found" } }, 404));
  };
  const harness = clientHarness({
    "iewt:progress": JSON.stringify({ ols: { done: [0] } }),
    "iewt:gamify": JSON.stringify({ points: 5, streak: 0, last: null }),
  }, fetchImpl);
  runClient(harness, "assets/js/course-catalog.js");
  runClient(harness, "assets/js/storage.js");
  runClient(harness, "assets/js/gamify.js");
  runClient(harness, "assets/js/auth.js");
  await harness.window.Auth.whenReady();
  assert.deepEqual(calls, [
    "GET /api/v2/bootstrap", "PUT /api/progress", "GET /api/stats", "PUT /api/v2/preferences",
  ], "bootstrap merge request shape drifted");
  assert.deepEqual(plain(harness.window.IEWTStorage.progress()), { ols: { done: [0] } }, "bootstrap merge lost offline progress");
  assert.equal(harness.window.Gamify.get().points, 5, "bootstrap merge left derived points stale");
}

{
  const owner = "user:g_mastery";
  const encoded = encodeURIComponent(owner);
  const itemId = "ols:ols-line-04";
  const queued = { itemId, attemptId: "replay-1", correct: true, hinted: false, day: "2026-07-14" };
  const seed = {
    [`iewt:mastery:v2:${encoded}`]: JSON.stringify({
      version: 2,
      owner,
      value: { [itemId]: { level: 1, dueDay: "2026-07-15", attempts: 1, correct: 1, lastResult: true, lastAttemptId: "replay-1", updatedAt: 10 } },
    }),
    [`iewt:mastery-outbox:v2:${encoded}`]: JSON.stringify({ version: 2, owner, value: [queued] }),
    [`iewt:sync:v2:${encoded}`]: JSON.stringify({ version: 2, owner, generation: 0 }),
  };
  const masteryPuts = [];
  const response = (value, status = 200) => new Response(JSON.stringify(value), {
    status, headers: { "Content-Type": "application/json" },
  });
  const fetchImpl = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, "https://example.test");
    const method = options.method || "GET";
    if (url.pathname === "/api/me") return Promise.resolve(response({ user: { id: "g_mastery", name: "Mastery Learner", email: "" } }));
    if (url.pathname === "/api/progress" && method === "GET") return Promise.resolve(response({ progress: {}, generation: 0 }));
    if (url.pathname === "/api/stats" && method === "GET") return Promise.resolve(response({ stats: { points: 0, streak: 0, last: null }, generation: 0 }));
    if (url.pathname === "/api/mastery" && method === "GET") return Promise.resolve(response({ mastery: {}, generation: 0 }));
    if (url.pathname === "/api/mastery" && method === "PUT") {
      const event = JSON.parse(options.body);
      masteryPuts.push({ event, headers: new Headers(options.headers) });
      const second = event.attemptId === "live-2";
      return Promise.resolve(response({
        ok: true,
        record: {
          level: second ? 2 : 1,
          dueDay: second ? "2026-07-18" : "2026-07-15",
          attempts: second ? 2 : 1,
          correct: second ? 2 : 1,
          lastResult: true,
          lastAttemptId: event.attemptId,
          updatedAt: second ? 20 : 10,
        },
        duplicate: false,
        generation: 0,
      }));
    }
    return Promise.resolve(response({ error: { code: "not_found" } }, 404));
  };

  const harness = clientHarness(seed, fetchImpl);
  runClient(harness, "assets/js/mastery.js");
  runClient(harness, "assets/js/storage.js");
  runClient(harness, "assets/js/gamify.js");
  runClient(harness, "assets/js/auth.js");
  const { IEWTStorage: storage, Auth } = harness.window;
  await Auth.whenReady();
  assert.equal(storage.owner(), "g_mastery", "mastery replay escaped its captured owner");
  assert.deepEqual(plain(storage.masteryOutbox()), [], "accepted offline mastery attempt remained queued");
  assert.equal(storage.mastery()[itemId].lastAttemptId, "replay-1", "accepted replay did not replace local mastery");
  assert.equal(masteryPuts.length, 1, "offline mastery replay count drifted");
  assert.equal(masteryPuts[0].headers.get("x-iewt-owner"), "g_mastery", "mastery replay omitted its verified owner");
  assert.equal(masteryPuts[0].headers.get("x-iewt-generation"), "0", "mastery replay omitted its reset generation");

  const live = await Auth.recordMasteryAttempt(itemId, {
    correct: true,
    hinted: false,
    attemptId: "live-2",
    day: "2026-07-15",
  });
  assert.equal(live.synced, true, "live mastery attempt did not synchronize");
  assert.equal(live.record.level, 2, "live mastery response was not persisted");
  assert.deepEqual(plain(storage.masteryOutbox()), [], "accepted live mastery attempt remained queued");
  assert.deepEqual(masteryPuts.map(({ event }) => event.attemptId), ["replay-1", "live-2"]);
}

{
  const owner = "user:g_limited";
  const encoded = encodeURIComponent(owner);
  const itemId = "ols:ols-line-04";
  const skillId = "ols.least-squares-geometry";
  const queuedMastery = { itemId, attemptId: "m-429", correct: true, hinted: false, day: "2026-07-14" };
  const queuedSkill = { attemptId: "s-429", skillId, itemId: `${skillId}:v1`, correct: true, hinted: false, day: "2026-07-14" };
  const seed = {
    [`iewt:mastery-outbox:v2:${encoded}`]: JSON.stringify({ version: 2, owner, value: [queuedMastery] }),
    [`iewt:skill-outbox:v3:${encoded}`]: JSON.stringify({ version: 3, owner, value: [queuedSkill] }),
    [`iewt:sync:v2:${encoded}`]: JSON.stringify({ version: 2, owner, generation: 0 }),
  };
  const answer = { status: 429, code: "rate_limited" };
  const puts = [];
  const response = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
  const fetchImpl = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, "https://example.test");
    const method = options.method || "GET";
    if (method === "PUT") {
      puts.push({ path: url.pathname, status: answer.status });
      if (answer.status !== 200) return Promise.resolve(response({ error: { code: answer.code, message: "x" } }, answer.status));
      const event = JSON.parse(options.body);
      if (url.pathname === "/api/mastery") return Promise.resolve(response({ ok: true, record: { level: 1, dueDay: "2026-07-15", attempts: 1, correct: 1, lastResult: true, lastAttemptId: event.attemptId, updatedAt: 10 }, duplicate: false, generation: 0 }));
      if (url.pathname === "/api/v2/attempt") return Promise.resolve(response({ ok: true, record: { level: 1, dueDay: "2026-07-15", attempts: 1, correct: 1, lastResult: true, lastAttemptId: event.attemptId, updatedAt: 10 }, duplicate: false, generation: 0 }));
      if (url.pathname === "/api/v2/progress") return Promise.resolve(response({ ok: true, courseId: event.courseId, done: [event.stageId], generation: 0 }));
      return Promise.resolve(response({ ok: true, generation: 0 }));
    }
    if (url.pathname === "/api/v2/bootstrap") return Promise.resolve(response({
      user: { id: "g_limited", name: "Limited Learner", email: "" },
      progress: {}, stats: { points: 0, streak: 0, last: null }, mastery: {}, placement: null, generation: 0,
      stableProgress: {}, skillMastery: {}, preferences: { activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 }, projects: {},
    }));
    return Promise.resolve(response({ error: { code: "not_found" } }, 404));
  };
  const boot = async (values) => {
    const harness = clientHarness(values, fetchImpl);
    for (const file of ["stage-catalog", "mastery", "skill-mastery", "storage", "gamify", "auth"]) runClient(harness, `assets/js/${file}.js`);
    await harness.window.Auth.whenReady();
    return harness;
  };
  const outboxes = (harness) => ({
    mastery: plain(harness.window.IEWTStorage.masteryOutbox()).map((event) => event.attemptId),
    skill: plain(harness.window.IEWTStorage.skillOutbox()).map((event) => event.attemptId),
  });

  const limited = await boot(seed);
  assert.deepEqual(outboxes(limited), { mastery: ["m-429"], skill: ["s-429"] }, "a 429 must leave the queued review and skill attempts in their outboxes");
  assert(puts.some((put) => put.path === "/api/mastery") && puts.some((put) => put.path === "/api/v2/attempt"), "the 429 case must actually have sent both attempts");

  const live = await limited.window.Auth.recordMasteryAttempt(itemId, { correct: true, hinted: false, attemptId: "m-live-429", day: "2026-07-15" });
  assert.equal(live.synced, false, "a 429 live review attempt must resolve unsynced, which the page words as saved on the device");
  assert(outboxes(limited).mastery.includes("m-live-429"), "a 429 live review attempt must stay queued for the next sync");
  const reviewSource = read("assets/js/lab-review.js");
  assert(reviewSource.includes("Saved on this device. Account sync will retry when the connection is available."),
    "the Daily Review words an unsynced attempt as saved on the device");

  assert.equal(await limited.window.Auth.pushStableProgress("ols", "ols-line-01"), false, "a 429 stage upload reports not synced");
  assert.deepEqual(plain(limited.window.IEWTStorage.stableProgress()), { ols: { done: ["ols-line-01"] } }, "a 429 stage upload must keep the stage on the device");

  answer.status = 400;
  answer.code = "invalid_mastery_attempt";
  const poisoned = await boot({ ...seed });
  assert.deepEqual(outboxes(poisoned), { mastery: [], skill: [] }, "a 400 answer still drops the attempt the Worker will never accept");

  answer.status = 200;
  answer.code = "";
  const relaxed = await boot(Object.fromEntries(limited.values));
  assert.deepEqual(outboxes(relaxed), { mastery: [], skill: [] }, "after the limiter relaxes the next sync flushes every attempt the 429 kept");
  assert(puts.some((put) => put.path === "/api/v2/progress" && put.status === 200), "after the limiter relaxes the next sync uploads the stage the 429 refused");
}

{
  const response = (value) => new Response(JSON.stringify(value), {
    status: 200, headers: { "Content-Type": "application/json" },
  });
  const harness = clientHarness({}, () => Promise.resolve(response({ user: null })));
  runClient(harness, "assets/js/storage.js");
  runClient(harness, "assets/js/gamify.js");
  runClient(harness, "assets/js/auth.js");
  await harness.window.Auth.whenReady();
  let resetSynced = null;
  harness.document.addEventListener("iewt:synced", (event) => {
    if (event.detail && event.detail.reset) resetSynced = event.detail;
  });
  await harness.window.Auth.resetProgress();
  assert.equal(resetSynced && resetSynced.masteryComplete, true, "anonymous reset sync event omitted mastery completion");
}

{
  const requests = [];
  let holdProgressPut = false, progressPutResolve = null;
  let deleteResolve = null, failDelete = false;
  const response = (value, status = 200) => new Response(JSON.stringify(value), {
    status, headers: { "Content-Type": "application/json" },
  });
  const fetchImpl = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, "https://example.test");
    const method = options.method || "GET";
    requests.push({ path: url.pathname, method, headers: new Headers(options.headers) });
    if (url.pathname === "/api/me") return Promise.resolve(response({ user: { id: "g_reset", name: "Reset Learner", email: "" } }));
    if (url.pathname === "/api/progress" && method === "GET") return Promise.resolve(response({ progress: {}, generation: 0 }));
    if (url.pathname === "/api/stats" && method === "GET") return Promise.resolve(response({ stats: { points: 0, streak: 0, last: null }, generation: 0 }));
    if (url.pathname === "/api/stats" && method === "PUT") return Promise.resolve(response({ ok: true, stats: { points: 0, streak: 0, last: null }, generation: 0 }));
    if (url.pathname === "/api/progress" && method === "PUT" && holdProgressPut) {
      return new Promise((resolve) => { progressPutResolve = resolve; });
    }
    if (url.pathname === "/api/progress" && method === "PUT") return Promise.resolve(response({ ok: true, done: [0], generation: 0 }));
    if (url.pathname === "/api/progress" && method === "DELETE") {
      if (failDelete) return Promise.resolve(response({ error: { code: "temporary" } }, 503));
      return new Promise((resolve) => { deleteResolve = resolve; });
    }
    return Promise.resolve(response({ error: { code: "not_found" } }, 404));
  };

  const harness = clientHarness({}, fetchImpl);
  runClient(harness, "assets/js/storage.js");
  runClient(harness, "assets/js/gamify.js");
  runClient(harness, "assets/js/auth.js");
  const { IEWTStorage: storage, Gamify, Auth } = harness.window;
  await Auth.whenReady();
  let resetSynced = null;
  harness.document.addEventListener("iewt:synced", (event) => {
    if (event.detail && event.detail.reset) resetSynced = event.detail;
  });
  assert.equal(storage.owner(), "g_reset", "authenticated storage owner was not bound");
  storage.setGuideWidth(61);
  storage.setProgress({ ols: { done: [0] } });
  storage.setMastery({ "ols:ols-line-04": { level: 2, dueDay: "2026-07-17", attempts: 2, correct: 2, lastResult: true, lastAttemptId: "seed-2", updatedAt: 20 } });
  storage.setPlacement({ band: "foundation", score: 3, total: 15, completedDay: "2026-07-13", recommendedTopic: "ols" });
  Gamify.merge({ points: 100, streak: 2, last: "2026-07-13" }, { progressComplete: false });
  assert.equal(Gamify.get().points, 100, "test setup did not establish a remote point floor");

  holdProgressPut = true;
  const staleWrite = Auth.pushProgress("ols", [0]);
  await waitFor(() => !!progressPutResolve, "progress PUT did not enter the mutation lane");
  const reset = Auth.resetProgress();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(plain(storage.progress()), { ols: { done: [0] } }, "reset cleared local progress before server success");
  progressPutResolve(response({ ok: true, done: [0], generation: 0 }));
  await staleWrite;
  await waitFor(() => !!deleteResolve, "DELETE did not wait behind the in-flight PUT");
  assert.deepEqual(plain(storage.progress()), { ols: { done: [0] } }, "pending DELETE cleared local progress early");
  const mutationRequests = requests.filter((request) => request.method !== "GET");
  assert.deepEqual(mutationRequests.map(({ method }) => method), ["PUT", "DELETE"], "reset mutation ordering drifted");
  assert(mutationRequests.every((request) => request.headers.get("x-iewt-owner") === "g_reset"), "mutations must declare their verified owner");
  assert.equal(mutationRequests[0].headers.get("x-iewt-generation"), "0", "progress PUT must carry its owner generation");
  assert.equal(mutationRequests[1].headers.get("x-iewt-generation"), null, "reset must not claim a stale generation");
  deleteResolve(response({ ok: true, progress: {}, stats: { points: 0, streak: 0, last: null }, generation: 1 }));
  await reset;
  assert.equal(resetSynced && resetSynced.masteryComplete, true, "reset sync event omitted mastery completion");
  assert.deepEqual(plain(storage.progress()), {}, "successful reset did not clear local progress");
  assert.deepEqual(plain(storage.mastery()), {}, "successful reset did not clear local mastery");
  assert.equal(storage.placement(), null, "successful reset did not clear local placement");
  assert.deepEqual(plain(Gamify.get()), { points: 0, streak: 0, last: null }, "reset did not clear gamification closure state");
  assert.equal(storage.syncGeneration(), 1, "successful reset did not retain the server generation");
  assert.equal(storage.guideWidth(), 61, "signed-in reset removed guide width");

  storage.setProgress({ ols: { done: [1] } });
  storage.setGamify({ points: 15, streak: 1, last: "2026-07-14" });
  storage.setMastery({ "ols:ols-line-04": { level: 1, dueDay: "2026-07-15", attempts: 1, correct: 1, lastResult: true, lastAttemptId: "preserve-1", updatedAt: 30 } });
  storage.setPlacement({ band: "applied", score: 9, total: 15, completedDay: "2026-07-14", recommendedTopic: "did" });
  failDelete = true;
  await assert.rejects(Auth.resetProgress(), /Nothing was removed from this device/);
  assert.deepEqual(plain(storage.progress()), { ols: { done: [1] } }, "failed server reset cleared local progress");
  assert.equal(storage.gamify().streak, 1, "failed server reset cleared local gamification");
  assert.equal(storage.mastery()["ols:ols-line-04"].lastAttemptId, "preserve-1", "failed server reset cleared local mastery");
  assert.equal(storage.placement().recommendedTopic, "did", "failed server reset cleared local placement");
  assert.equal(storage.guideWidth(), 61, "failed reset removed guide width");
}

{
  let deleteResolve = null;
  const response = (value, status = 200) => new Response(JSON.stringify(value), {
    status, headers: { "Content-Type": "application/json" },
  });
  const fetchImpl = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, "https://example.test");
    const method = options.method || "GET";
    if (url.pathname === "/api/me") return Promise.resolve(response({ user: { id: "g_captured", name: "Captured Learner", email: "" } }));
    if (url.pathname === "/api/progress" && method === "GET") return Promise.resolve(response({ progress: {}, generation: 0 }));
    if (url.pathname === "/api/stats" && method === "GET") return Promise.resolve(response({ stats: { points: 0, streak: 0, last: null }, generation: 0 }));
    if (url.pathname === "/api/progress" && method === "DELETE") return new Promise((resolve) => { deleteResolve = resolve; });
    return Promise.resolve(response({ error: { code: "not_found" } }, 404));
  };

  const harness = clientHarness({}, fetchImpl);
  runClient(harness, "assets/js/storage.js");
  runClient(harness, "assets/js/gamify.js");
  runClient(harness, "assets/js/auth.js");
  const { IEWTStorage: storage, Auth } = harness.window;
  await Auth.whenReady();
  storage.setProgress({ ols: { done: [0, 1] } });
  storage.setGamify({ points: 15, streak: 2, last: "2026-07-14" });
  const reset = Auth.resetProgress();
  await waitFor(() => !!deleteResolve, "captured-owner DELETE did not start");

  harness.values.set(storage.KEYS.activeOwner, "user:g_other");
  const external = new harness.sandbox.Event("storage");
  external.key = storage.KEYS.activeOwner;
  external.newValue = "user:g_other";
  harness.window.dispatchEvent(external);
  storage.setProgress({ ols: { done: [3] } });
  storage.setGamify({ points: 20, streak: 1, last: "2026-07-14" });

  deleteResolve(response({ ok: true, progress: {}, stats: { points: 0, streak: 0, last: null }, generation: 1 }));
  const result = await reset;
  assert.equal(result.active, false, "owner-switch reset incorrectly treated the captured account as active");
  assert.equal(Auth.status(), "account-changed", "reset success overwrote the account-changed state");
  assert.deepEqual(plain(storage.progress()), { ols: { done: [3] } }, "captured-owner reset cleared the new active scope");
  assert.equal(storage.gamify().points, 20, "captured-owner reset repainted the active gamification state");
  storage.bindOwner("g_captured", { claimAnonymous: false, announce: false });
  assert.deepEqual(plain(storage.progress()), {}, "captured owner retained progress after confirmed reset");
  assert.deepEqual(plain(storage.gamify()), { points: 0, streak: 0, last: null }, "captured owner retained gamification after confirmed reset");
  assert.equal(storage.syncGeneration(), 1, "captured owner did not retain the reset generation");
}

{
  const owner = "user:g_returning";
  const encoded = encodeURIComponent(owner);
  const seed = {
    [`iewt:progress:v2:${encoded}`]: JSON.stringify({ version: 2, owner, value: { ols: { done: [0, 1] } } }),
    [`iewt:gamify:v2:${encoded}`]: JSON.stringify({ version: 2, owner, value: { points: 15, streak: 2, last: "2026-07-13" } }),
    [`iewt:mastery:v2:${encoded}`]: JSON.stringify({ version: 2, owner, value: {
      "ols:ols-line-04": { level: 1, dueDay: "2026-07-14", attempts: 1, correct: 1, lastResult: true, lastAttemptId: "stale-review", updatedAt: 10 },
    } }),
    [`iewt:mastery-outbox:v2:${encoded}`]: JSON.stringify({ version: 2, owner, value: [
      { itemId: "ols:ols-line-04", attemptId: "stale-review", correct: true, hinted: false, day: "2026-07-13" },
    ] }),
    [`iewt:sync:v2:${encoded}`]: JSON.stringify({ version: 2, owner, generation: 0 }),
  };
  const mutations = [];
  const response = (value) => new Response(JSON.stringify(value), { status: 200, headers: { "Content-Type": "application/json" } });
  const fetchImpl = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, "https://example.test");
    const method = options.method || "GET";
    if (method === "PUT") mutations.push({ path: url.pathname, generation: new Headers(options.headers).get("x-iewt-generation") });
    if (url.pathname === "/api/v2/bootstrap") return Promise.resolve(response({
      user: { id: "g_returning", name: "Returning Learner", email: "" },
      progress: {}, stats: { points: 0, streak: 0, last: null }, mastery: {}, placement: null, generation: 2,
      stableProgress: {}, skillMastery: {}, preferences: {
        activePathId: "balanced", sessionMinutes: 20, weeklyGoalMinutes: 100,
      }, projects: {},
    }));
    if (url.pathname === "/api/me") return Promise.resolve(response({ user: { id: "g_returning", name: "Returning Learner", email: "" } }));
    if (url.pathname === "/api/progress" && method === "GET") return Promise.resolve(response({ progress: {}, generation: 2 }));
    if (url.pathname === "/api/stats" && method === "GET") return Promise.resolve(response({ stats: { points: 0, streak: 0, last: null }, generation: 2 }));
    if (url.pathname === "/api/mastery" && method === "GET") return Promise.resolve(response({ mastery: {}, generation: 2 }));
    return Promise.resolve(response({ ok: true, generation: 2 }));
  };

  const harness = clientHarness(seed, fetchImpl);
  runClient(harness, "assets/js/storage.js");
  runClient(harness, "assets/js/gamify.js");
  runClient(harness, "assets/js/auth.js");
  let remoteResetSynced = null;
  harness.document.addEventListener("iewt:synced", (event) => {
    if (event.detail && event.detail.remote && event.detail.reset) remoteResetSynced = event.detail;
  });
  await harness.window.Auth.whenReady();
  assert.deepEqual(plain(harness.window.IEWTStorage.progress()), {}, "newer generation merged stale progress");
  assert.deepEqual(plain(harness.window.Gamify.get()), { points: 0, streak: 0, last: null }, "newer generation merged stale rewards");
  assert.deepEqual(plain(harness.window.IEWTStorage.mastery()), {}, "newer generation retained stale mastery");
  assert.deepEqual(plain(harness.window.IEWTStorage.masteryOutbox()), [], "newer generation replayed a stale mastery attempt");
  assert.equal(remoteResetSynced && remoteResetSynced.masteryComplete, true, "remote reset sync event omitted mastery completion");
  assert.equal(harness.window.IEWTStorage.syncGeneration(), 2, "newer server generation was not persisted");
  assert.deepEqual(mutations, [], "pre-reset state was reuploaded after sign-in");
}

for (const file of ["lab/index.html", "lab/course.html", "lab/placement/index.html", "assets/js/lab-ui.js", "assets/js/lesson-redirect.js", "sitemap.xml"]) {
  assert(!read(file).includes("/lab/course.html"), `${file}: use canonical /lab/course URLs`);
}
assert(read("wrangler.toml").includes('run_worker_first = ["/*", "!/assets/*"]'),
  "the Worker must run before every route except /assets/*, which the edge serves asset-first");
{
  const headersFile = read("_headers");
  assert(!read(".assetsignore").split(/\r?\n/).some((line) => line === "_headers" || line === "_*"),
    ".assetsignore must not exclude _headers: the edge reads the asset policy from the static directory");
  assert(read(".gitignore").split(/\r?\n/).includes("!_headers"),
    ".gitignore must un-ignore _headers, which its _* rule would otherwise drop from the served tree");
  const rules = new Map();
  let current = null;
  for (const line of headersFile.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) {
      current = new Map();
      rules.set(line.trim(), current);
      continue;
    }
    assert(current, "_headers: a header line precedes any path");
    const [name, ...rest] = line.trim().split(":");
    current.set(name.trim(), rest.join(":").trim());
  }
  const workerText = workerSource();
  expect(workerText, /const SECURITY_HEADERS = \{/, { min: 1, max: 1, why: "the Worker declares its security headers once" });
  const securityHeaders = Object.fromEntries([...workerText.match(/const SECURITY_HEADERS = \{([^}]*)\}/)[1]
    .matchAll(/"([^"]+)":\s*"([^"]*)"/g)].map((match) => [match[1], match[2]]));
  assert(Object.keys(securityHeaders).length >= 7, "worker.js SECURITY_HEADERS could not be read");
  assert.deepEqual(Object.fromEntries(rules.get("/assets/*") || []), securityHeaders,
    "_headers must put exactly the Worker's security headers on every asset-first response");
  const immutable = "public, max-age=31536000, immutable";
  const hour = "public, max-age=3600";
  const policy = {
    "/assets/css/*": immutable, "/assets/js/*": immutable, "/assets/fonts/*": immutable,
    "/assets/img/*": hour, "/assets/data/*": hour, "/assets/version.txt": hour, "/assets/fonts-version.txt": hour,
  };
  for (const [pattern, value] of Object.entries(policy)) {
    assert.deepEqual(Object.fromEntries(rules.get(pattern) || []), { "Cache-Control": value },
      `_headers ${pattern} must carry exactly Cache-Control: ${value}`);
  }
  const typed = { "/assets/data/flows-speculation.json": "application/speculationrules+json" };
  for (const [file, type] of Object.entries(typed)) {
    assert.deepEqual(Object.fromEntries(rules.get(file) || []), { "Content-Type": type }, `_headers ${file} must carry exactly Content-Type: ${type}`);
    assert(existsSync(path.join(ROOT, file)), `_headers names ${file}, which is not in the tree`);
  }
  assert.deepEqual([...rules.keys()].sort(), ["/assets/*", ...Object.keys(policy), ...Object.keys(typed)].sort(),
    "_headers holds exactly the asset rules and one file's own type; any other response policy belongs in worker.js");
  const children = readdirSync(path.join(ROOT, "assets"))
    .map((name) => statSync(path.join(ROOT, "assets", name)).isDirectory() ? `/assets/${name}/*` : `/assets/${name}`).sort();
  assert.deepEqual(children, Object.keys(policy).sort(), "every entry under assets/ needs its own Cache-Control rule in _headers");
  assert(!/content-security-policy/i.test(headersFile), "_headers must not set a CSP: nothing under /assets/ is HTML");
  for (const line of headersFile.split(/\r?\n/)) assert(line.length <= 2000, "_headers lines are capped at 2,000 characters");
  assert(rules.size <= 100, "_headers is capped at 100 rules");
}
assert(read("wrangler.toml").includes('html_handling = "auto-trailing-slash"'), "HTML handling must be explicit");
{
  const ANCHORED = Object.freeze({
    "flows-desk-contract.mjs": { reason: "desk quotes are timed by the fixture's own asOf (quoteMs), never by the wall clock, and the " +
      "expiries a stored card lists are copied through to the page as labels and never compared with today",
      dates: ["2026-10-16", "2026-11-05", "2026-11-20", "2026-12-18"] },
    "flows-market-contract.mjs": { reason: "OI-change rows are published fixture fields the page prints, dated against the payload session",
      dates: ["2026-10-16", "2026-10-30"] },
    "flows-overview-contract.mjs": { reason: "a stored alert row's expiry is printed, not priced against today",
      dates: ["2026-10-16"] },
    "flows-unusual-contract.mjs": { reason: "the unusual fixture carries its own fixed dte, so the expiry is a label",
      dates: ["2026-10-16"] },
    "flows-worker-contract.mjs": { reason: "a stored engine structure with its published dte, and a lite card's stored " +
      "earnings dates, both served as written and never compared with today", dates: ["2026-10-16", "2026-09-29", "2026-10-20"] },
  });
  const today = new Date().toISOString().slice(0, 10);
  const horizon = new Date(Date.now() + 400 * 86400000).toISOString().slice(0, 10);
  const unanchored = [];
  for (const file of readdirSync(path.join(ROOT, "tests")).filter((f) => f.endsWith(".mjs"))) {
    const src = read(path.join("tests", file));
    if (!/\bstartWorker\(/.test(src)) continue;
    const allowed = new Set(ANCHORED[file] ? ANCHORED[file].dates : []);
    src.split("\n").forEach((line, i) => {
      for (const m of line.matchAll(/(?<![\d-])20\d\d-\d\d-\d\d(?!\d)/g)) {
        if (m[0] > today && m[0] <= horizon && !allowed.has(m[0])) unanchored.push(`${file}:${i + 1} ${m[0]}`);
      }
    });
  }
  assert.deepEqual(unanchored, [],
    "A SERVER SUITE HOLDS AN ISO DATE INSIDE THE NEXT 400 DAYS that is not anchored to a tape or session date: " +
    "workerd runs on the real clock and cannot be shifted, so a fixed expiry or session there starts failing on the " +
    "day the calendar reaches it, on a push that did not touch it (flows-strategy's 2026-10-16 expiry would have " +
    "broken every push from 2026-10-16 20:00 UTC). Build the date from the clock, as flows-strategy does, or, when " +
    "the suite really does date it by a fixture tape or session, add it to ANCHORED with that reason: " +
    unanchored.join(", "));
}
{
  const { compatibilityDate: supportedCompatibilityDate } = await import("workerd");
  const compat = (/^compatibility_date\s*=\s*"(\d{4}-\d{2}-\d{2})"/m.exec(read("wrangler.toml")) || [])[1];
  assert(compat && /^\d{4}-\d{2}-\d{2}$/.test(supportedCompatibilityDate) && compat <= supportedCompatibilityDate,
    `wrangler.toml compatibility_date ${compat} must not be later than ${supportedCompatibilityDate}, the newest date ` +
    "the pinned workerd supports: past it, wrangler dev silently runs every server suite on an older date than " +
    "production, so the tests stop describing the runtime that serves the site");
}
{
  const toml = read("wrangler.toml");
  const blocks = toml.split(/^\[\[ratelimits\]\]\s*$/m).slice(1).map((b) => b.split(/^\[/m)[0]);
  const askBlock = blocks.find((b) => /^name\s*=\s*"AI_ASK"\s*$/m.test(b));
  assert(askBlock, "wrangler.toml must declare the [[ratelimits]] binding AI_ASK: memberAllowed fails open " +
    "when env.AI_ASK is absent, so a renamed or dropped binding would turn the Ask flood brake off silently");
  const simple = /^simple\s*=\s*\{\s*limit\s*=\s*(\d+)\s*,\s*period\s*=\s*(\d+)\s*\}\s*$/m.exec(askBlock) || [];
  const period = (/^const ASK_FLOOD_PERIOD_S = (\d+);$/m.exec(read("worker.js")) || [])[1];
  assert(simple[1] === "10" && simple[2] === "60" && period === simple[2],
    `AI_ASK must be 10 questions per 60 s and ASK_FLOOD_PERIOD_S (the Retry-After) must equal its period; ` +
    `found limit ${simple[1]}, period ${simple[2]}, ASK_FLOOD_PERIOD_S ${period}`);
  const vendorBlock = blocks.find((b) => /^name\s*=\s*"MEMBER_VENDOR"\s*$/m.test(b));
  assert(vendorBlock, "wrangler.toml must declare the [[ratelimits]] binding MEMBER_VENDOR: memberAllowed fails open " +
    "when env.MEMBER_VENDOR is absent, so a renamed or dropped binding would let one member spend the shared feed budget silently");
  const vendorSimple = /^simple\s*=\s*\{\s*limit\s*=\s*(\d+)\s*,\s*period\s*=\s*(\d+)\s*\}\s*$/m.exec(vendorBlock) || [];
  const vendorPeriod = (/^const MEMBER_VENDOR_PERIOD_S = (\d+);$/m.exec(read("worker.js")) || [])[1];
  assert(vendorSimple[1] === "60" && vendorSimple[2] === "60" && vendorPeriod === vendorSimple[2],
    `MEMBER_VENDOR must be 60 vendor-spending reads per 60 s and MEMBER_VENDOR_PERIOD_S (the Retry-After) must equal its period; ` +
    `found limit ${vendorSimple[1]}, period ${vendorSimple[2]}, MEMBER_VENDOR_PERIOD_S ${vendorPeriod}`);
  const labBlock = blocks.find((b) => /^name\s*=\s*"LAB_WRITE"\s*$/m.test(b));
  assert(labBlock, "wrangler.toml must declare the [[ratelimits]] binding LAB_WRITE: memberAllowed fails open " +
    "when env.LAB_WRITE is absent, so a renamed or dropped binding would turn the Lab write limiter off silently");
  const labSimple = /^simple\s*=\s*\{\s*limit\s*=\s*(\d+)\s*,\s*period\s*=\s*(\d+)\s*\}\s*$/m.exec(labBlock) || [];
  const labPeriod = (/^const LAB_WRITE_PERIOD_S = (\d+);$/m.exec(read("worker.js")) || [])[1];
  assert(labSimple[1] === "30" && labSimple[2] === "60" && labPeriod === labSimple[2],
    `LAB_WRITE must be 30 Lab mutations per 60 s and LAB_WRITE_PERIOD_S (the Retry-After) must equal its period; ` +
    `found limit ${labSimple[1]}, period ${labSimple[2]}, LAB_WRITE_PERIOD_S ${labPeriod}`);
  const loginPeriod = (/^const LOGIN_PERIOD_S = (\d+);$/m.exec(read("worker.js")) || [])[1];
  for (const [name, limit] of [["LOGIN_IP", "10"], ["LOGIN_NAME", "20"]]) {
    const block = blocks.find((b) => new RegExp(`^name\\s*=\\s*"${name}"\\s*$`, "m").test(b));
    assert(block, `wrangler.toml must declare the [[ratelimits]] binding ${name}: memberAllowed fails open ` +
      "when it is absent, so a renamed or dropped binding would turn the sign-in brake off silently");
    const simple = /^simple\s*=\s*\{\s*limit\s*=\s*(\d+)\s*,\s*period\s*=\s*(\d+)\s*\}\s*$/m.exec(block) || [];
    assert(simple[1] === limit && simple[2] === "60" && loginPeriod === simple[2],
      `${name} must be ${limit} sign-in attempts per 60 s and LOGIN_PERIOD_S (the Retry-After) must equal its period; ` +
      `found limit ${simple[1]}, period ${simple[2]}, LOGIN_PERIOD_S ${loginPeriod}`);
  }
  const ids = blocks.map((b) => (/^namespace_id\s*=\s*"(\d+)"\s*$/m.exec(b) || [])[1]);
  assert(ids.every(Boolean) && new Set(ids).size === ids.length,
    "every [[ratelimits]] binding needs its own namespace_id: two bindings on one namespace share one counter");
}
{
  const credentialInUrl = [
    ["scripts/flows-ws-probe.mjs", /searchParams\.set\("token", token\)/],
    ["shared/flows-rt.js", /channels: Object\.freeze\(\["price:<T>"/],
  ].filter(([file, pattern]) => pattern.test(read(file))).map(([file]) => file);
  assert(credentialInUrl.length === 2,
    "the traces anchor no longer matches: the feed socket probe put the key in the socket URL's query and " +
    "RT_UPSTREAM named the socket channels a Worker upstream would open the same way; if neither holds any more, " +
    "retire this block with that reason rather than loosening it, found " + JSON.stringify(credentialInUrl));
  const tables = read("wrangler.toml").split(/^(?=\[)/m).map((chunk) => ({
    name: ((/^\[\[?([^\]]+)\]\]?\s*$/m.exec(chunk) || [])[1] || "").trim(),
    body: chunk.replace(/^[^\n]*\n?/, ""),
  }));
  const logs = tables.find((t) => t.name === "observability");
  const traces = tables.find((t) => t.name === "observability.traces");
  assert(logs && /^enabled\s*=\s*true\s*$/m.test(logs.body) && !/^traces\b/m.test(logs.body),
    "wrangler.toml keeps [observability] enabled = true (invocation logs stay on) and sets traces only in its own table");
  assert(traces && /^enabled\s*=\s*false\s*$/m.test(traces.body),
    "wrangler.toml must declare [observability.traces] enabled = false explicitly: Cloudflare has announced that " +
    "observability.enabled = true will switch on automatic tracing by default, and a fetch span records url.full " +
    "and url.query, so the feed key in a socket URL's query would be written into the account's trace store the " +
    "day the default lands; an explicit false holds the choice whatever the default becomes");
  assert(!/^(head_sampling_rate|persist)\s*=/m.test(traces.body),
    "[observability.traces] carries only the off switch: a sampling rate or persist beside it would read as half-enabled");
}
for (const file of ["assets/js/lab-ui.js", "assets/js/gamify.js"]) {
  assert(read(file).includes('document.readyState === "loading"'), `${file}: must initialize when DOMContentLoaded is delayed`);
}
assert.match(read("assets/js/lab-ui.js"), /\n  init\(\);\n\}\)\(\);/, "academy must initialize before delayed DOMContentLoaded");
assert.match(read("assets/js/gamify.js"), /\n  Gamify\.paint\(\);\n/, "gamification must paint before delayed DOMContentLoaded");

let diffBase = process.env.ASSET_DIFF_BASE || "";
if (!diffBase) {
  try { diffBase = execFileSync("git", ["rev-parse", "origin/main"], { cwd: ROOT, encoding: "utf8" }).trim(); } catch {   }
}
if (/^0+$/.test(diffBase)) {
  try { diffBase = execFileSync("git", ["rev-parse", "HEAD^"], { cwd: ROOT, encoding: "utf8" }).trim(); } catch { diffBase = ""; }
}

function tokenAt(revision, file) {
  return Number(execFileSync("git", ["show", `${revision}:${file}`], {
    cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  }).trim());
}

function assetVersionAt(revision) {
  try {
    return tokenAt(revision, "assets/version.txt");
  } catch {
    try {
      const names = execFileSync("git", ["ls-tree", "-r", "--name-only", revision], { cwd: ROOT, encoding: "utf8" })
        .trim().split("\n").filter((name) => name.endsWith(".html") || name === "assets/css/base.css");
      const found = new Set();
      for (const name of names) {
        const source = execFileSync("git", ["show", `${revision}:${name}`], { cwd: ROOT, encoding: "utf8" });
        for (const match of source.matchAll(/\?v=(\d+)/g)) found.add(Number(match[1]));
      }
      return found.size === 1 ? [...found][0] : null;
    } catch { return null; }
  }
}

function fontsVersionAt(revision) {
  try { return tokenAt(revision, "assets/fonts-version.txt"); } catch { return assetVersionAt(revision); }
}

const isBrowserAsset = (file) => /^assets\/(?:css|js|data)\//.test(file);
const isFontAsset = (file) => /^assets\/fonts\/(?!.*\.(?:md|txt)$)/.test(file);
for (const file of ["assets/css/base.css", "assets/js/site.js", "assets/data/review-bank.json"]) {
  assert(isBrowserAsset(file) && !isFontAsset(file), `${file} is versioned by assets/version.txt`);
}
for (const file of ["assets/fonts/GoogleSans-latin.woff2", "assets/fonts/GoogleSans-italic-latin.woff2"]) {
  assert(isFontAsset(file) && !isBrowserAsset(file), `${file} is versioned by assets/fonts-version.txt: an asset bump never re-downloads a font, and a font bump is tracked by its own token (the asset bump it also causes comes from base.css's rewritten @font-face URLs)`);
}
for (const file of ["assets/version.txt", "assets/fonts-version.txt", "assets/fonts/NOTICE.md", "assets/fonts/JBM-OFL.txt", "assets/fonts/GoogleSans-OFL.txt", "assets/img/og.png"]) {
  assert(!isBrowserAsset(file) && !isFontAsset(file), `${file} is not a versioned browser asset: no bump rule applies to it`);
}

if (diffBase) {
  const tracked = execFileSync("git", ["diff", "--name-only", diffBase, "--"], { cwd: ROOT, encoding: "utf8" });
  const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" });
  const changed = [...new Set((tracked + untracked).trim().split("\n").filter(Boolean))];

  if (changed.some(isBrowserAsset)) {
    const previous = assetVersionAt(diffBase);
    assert(Number.isInteger(previous), `could not verify asset version at ${diffBase}`);
    assert(Number(version) > previous, `browser assets changed without increasing version ${previous}`);
  }
  if (changed.some(isFontAsset)) {
    const previous = fontsVersionAt(diffBase);
    assert(Number.isInteger(previous), `could not verify fonts version at ${diffBase}`);
    assert(Number(fontsVersion) > previous, `fonts changed without increasing assets/fonts-version.txt from ${previous}`);
  }
}

{
  const fontPath = path.join(ROOT, "assets/fonts/JBM-latin.woff2");
  assert(existsSync(fontPath), "the mono webfont is committed");
  const buf = readFileSync(fontPath);
  assert.equal(buf.subarray(0, 4).toString("latin1"), "wOF2",
    "assets/fonts/JBM-latin.woff2 is a woff2 container");
  const header = buf.subarray(0, 512).toString("latin1");
  assert(header.includes("cmap") || buf.length > 8 * 1024,
    "the webfont carries a character map");

  const base = read("assets/css/base.css");
  const jbmBlock = base.slice(base.indexOf("JBM-latin.woff2"));
  const range = jbmBlock.slice(0, jbmBlock.indexOf("}"));
  assert(/U\+2212/.test(range),
    "base.css must declare U+2212 in the mono webfont's unicode-range, or every " +
    "minus sign on the site falls back to the system font");
  assert(/JBM-greek\.woff2/.test(base),
    "and the greek subset ships too — the Academy's notation is σ, β and ε, and " +
    "code that prints them must not change face mid-line");

  for (const face of ["GoogleSans-latin.woff2", "GoogleSans-greek.woff2", "GoogleSans-italic-latin.woff2", "GoogleSans-italic-greek.woff2"]) {
    const fp = path.join(ROOT, "assets/fonts", face);
    assert(existsSync(fp), `${face} is committed — the whole site is set in Google Sans`);
    const buf2 = readFileSync(fp);
    assert.equal(buf2.subarray(0, 4).toString("latin1"), "wOF2", `${face} is a woff2 container`);
    assert(buf2.subarray(0, 512).toString("latin1").includes("cmap") || buf2.length > 8 * 1024,
      `${face} carries a character map`);
  }
  assert(existsSync(path.join(ROOT, "assets/fonts/GoogleSans-OFL.txt")), "the Open Font License travels with the Google Sans files");
  const declares = (list, cp) => list.split(",").some((part) => {
    const m = part.trim().match(/^U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?$/);
    return m && parseInt(m[1], 16) <= cp && cp <= parseInt(m[2] || m[1], 16);
  });
  for (const face of ["GoogleSans-latin.woff2", "GoogleSans-italic-latin.woff2"]) {
    const sansLatin = base.slice(base.indexOf(face));
    const sansRange = (sansLatin.slice(0, sansLatin.indexOf("}")).match(/unicode-range:([^;]+);/) || [])[1] || "";
    assert(declares(sansRange, 0x2212),
      `base.css must declare U+2212 in the unicode-range of ${face}, or every minus sign ` +
      "on the site falls back to the system face");
    for (const cp of [0x11E, 0x11F, 0x130, 0x131, 0x15E, 0x15F, 0xD6, 0xF6, 0xDC, 0xFC, 0xC7, 0xE7]) {
      assert(declares(sansRange, cp), `and ${face} must declare U+${cp.toString(16).toUpperCase().padStart(4, "0")}: Turkish text may not change face mid-word`);
    }
    for (const cp of [0x2013, 0x2014, 0x2026, 0x2190, 0x2191, 0x2192, 0x2193, 0x2197, 0x25B2, 0x25CF, 0x2713, 0x2715, 0x2264, 0x2265, 0x2248, 0x221E]) {
      assert(declares(sansRange, cp), `and ${face} must declare U+${cp.toString(16).toUpperCase()}, a mark the interface prints`);
    }
    assert(!declares(sansRange, 0x3C3), `and ${face} leaves Greek to its own file`);
  }
  assert(!/Inter-|LM-|"Inter"|"Latin Modern"/.test(base), "base.css declares no face but Google Sans and JetBrains Mono");

  for (const block of base.match(/@font-face\s*\{[^}]*\}/g) || []) {
    const face = (block.match(/font-family:\s*"([^"]+)"/) || [])[1] || "a face";
    const file = (block.match(/([A-Za-z0-9-]+\.woff2)/) || [])[1] || "?";
    const list = (block.match(/unicode-range:([^;]+);/) || [])[1];
    if (!list) continue;
    for (const part of list.split(",")) {
      const m = part.trim().match(/^U\+([0-9A-Fa-f]+)-([0-9A-Fa-f]+)$/);
      if (!m) continue;
      assert(parseInt(m[1], 16) <= parseInt(m[2], 16),
        `${face} (${file}) declares ${part.trim()}, whose start is above its end — one ` +
        `malformed range invalidates the whole unicode-range descriptor, and the subset ` +
        `then claims every codepoint instead of its own`);
    }
  }

  const interGreek = base.slice(base.indexOf("GoogleSans-greek.woff2"));
  const greekRange = interGreek.slice(0, interGreek.indexOf("}"));
  assert(declares((greekRange.match(/unicode-range:([^;]+);/) || [])[1] || "", 0x393) && declares((greekRange.match(/unicode-range:([^;]+);/) || [])[1] || "", 0x394),
    "and the greek subset must declare U+0393 and U+0394 — the letters " +
    "\u0393 (the gamma regime) and \u0394 (every score move and open-interest change), " +
    "both of which Flows prints beside a figure");

  for (const face of ["Inter-latin.woff2", "Inter-greek.woff2", "LM-regular.woff2", "LM-bold.woff2", "LM-italic.woff2", "LM-bold-italic.woff2"]) {
    assert(!existsSync(path.join(ROOT, "assets/fonts", face)), `${face} is gone: no rule names its family any more`);
  }
  const flowsCss = read("assets/css/flows.css");
  assert(/--font-text:\s*"Google Sans", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;/.test(flowsCss) &&
    /--font-display:\s*"Google Sans", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;/.test(flowsCss),
    "flows.css must lead with the self-hosted Google Sans on every device, " +
    "with the system stack only as the fallback while it loads");
  assert(/--font-ui:\s*"Google Sans", system-ui/.test(base), "and base.css leads --font-ui with the same face for the landing page, the articles and the Lab");
  assert(/--font-figure:\s*var\(--font-text\)/.test(flowsCss),
    "and --font-figure must resolve through that stack — it is what the section's " +
    "figures, tickers, labels and axis text all resolve through");
  assert(/--font-ui:\s*var\(--font-figure\)/.test(flowsCss),
    "and --font-ui must resolve to the same family: the section is ONE face at " +
    "several weights, and a second family on pages this dense is a second thing " +
    "for a reader to parse");
  assert(!/var\(--font-mono\)/.test(flowsCss),
    "and nothing in Flows may reach for --font-mono: that token is the Academy's " +
    "JetBrains stack, and a Flows rule using it puts a second family back on the page");
  assert(!/var\(--font-serif\)/.test(flowsCss),
    "nor for --font-serif, for the same reason in the other direction: that is the " +
    "Academy's book face, and Flows left it");

  for (const file of filesUnder("assets/js", (f) => /flows-.*\.js$/.test(f))) {
    const src = read(file);
    const code = src
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    assert(!code.includes("σ"),
      `${file} must not emit σ. Distances are printed in ATR (the card) or ` +
      "SD (the desk) — two different denominators the one glyph used to hide");
  }
}

const assetIgnore = read(".assetsignore");
for (const entry of [
  ".*", ".wrangler/", "articles/_template/", ".dev.vars*", ".env*", "CNAME", "scripts/", "docs/", "server/", "/courses/",
]) {
  assert(assetIgnore.split(/\r?\n/).includes(entry), `.assetsignore must exclude ${entry}`);
}

const SERVED_PAGES = [
  "404.html", "LICENSE", "index.html", "robots.txt", "site.webmanifest", "sitemap.xml",
  "articles/index.html",
  "lab/challenge/index.html", "lab/course.html", "lab/index.html", "lab/lesson.html",
  "lab/placement/index.html", "lab/review/index.html",
  "lab/projects/factor-pricing-lab/index.html", "lab/projects/fx-volatility-risk/index.html",
  "lab/projects/macro-forecasting-desk/index.html",
];
const SERVED_ASSET_TOKENS = ["assets/version.txt", "assets/fonts-version.txt"];
const SERVED_ASSET_DIRS = ["assets/css/", "assets/js/", "assets/data/", "assets/fonts/", "assets/img/"];
{
  const served = servedFiles({ root: ROOT });
  const isAsset = (file) => file.startsWith("assets/");
  assert.deepEqual(served.filter((file) => !isAsset(file)), [...SERVED_PAGES].sort(),
    "the pages and root files in the static bundle must equal the declared list: a new top-level file, directory or page is either declared here or excluded in .assetsignore");
  const stray = served.filter(isAsset).filter((file) => !SERVED_ASSET_TOKENS.includes(file) && !SERVED_ASSET_DIRS.some((dir) => file.startsWith(dir)));
  assert.deepEqual(stray, [], "every served asset sits under css, js, data, fonts or img, or is one of the two version tokens");
  for (const dir of ["docs/", "server/", "shared/", "scripts/", "tests/", "migrations/", "courses/"]) {
    assert(!served.some((file) => file.startsWith(dir)), `${dir} must not be in the static bundle`);
  }
  assert(!served.includes("docs/uw-openapi.yaml"), "the 1 MB feed specification must not be uploaded or served");
  for (const token of SERVED_ASSET_TOKENS) assert(served.includes(token), `${token} must be served`);
  assert(served.some((file) => file.startsWith("assets/data/projects/")), "assets/data/projects is served by design");
  const payloads = filesUnder("assets/data/courses", (file) => file.endsWith(".json"));
  assert(payloads.length >= 77, `${payloads.length} course payloads stand in assets/data/courses`);
  assert.deepEqual(payloads.filter((file) => !served.includes(file)), [], "every course payload is served: an ignore line for the source folder that is not tied to the root (/courses/) hides them all");
}

const secret = "contract-test-secret-abcdefghijklmnopqrstuvwxyz";
const token = await signSession({ sub: "g_contract", exp: Date.now() + 60000 }, secret);
assert.equal((await verifySession(token, secret)).sub, "g_contract", "valid session rejected");
assert.equal(await verifySession(token, "wrong-secret"), null, "wrong secret accepted");
assert.equal(await verifySession("a.b", secret), null, "malformed session accepted");
const expired = await signSession({ sub: "g_contract", exp: Date.now() - 1 }, secret);
assert.equal(await verifySession(expired, secret), null, "expired session accepted");
assert.equal(getCookie(new Request("https://example.test", { headers: { Cookie: "session=%" } }), "session"), null, "malformed cookie must fail closed");
assert(cookie("session", "a.b", { maxAge: 10 }).includes("Max-Age=10"), "cookie max-age missing");

{
  const HOME_PATH = /\/home\/[a-z_][a-z0-9_-]*\/[A-Za-z0-9._-]+/;

  const scanned = execFileSync("git", ["ls-files", "-z", "--", "*.js", "*.mjs"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 8 << 20 })
    .split("\0")
    .filter((f) => f && !f.includes("node_modules"));

  let checkedFiles = 0;
  for (const file of scanned) {
    if (!existsSync(path.join(ROOT, file))) continue;
    checkedFiles++;
    const hit = HOME_PATH.exec(read(file));
    assert(
      hit === null,
      `${file} hardcodes an absolute path (${hit && hit[0]}). Every scratch probe that ` +
      `has escaped into this public repo did exactly this. Resolve paths relative to the ` +
      `file — import.meta.url, or a ROOT computed from it — or do not commit the file.`,
    );
  }
  assert(checkedFiles > 40, `the absolute-path scan found only ${checkedFiles} files to read`);
}

{
  const DOC_KEY = /(?:document\.addEventListener|onDoc)\(\s*["'`]key(?:down|press|up)["'`]/;

  const BARE = /\.key\s*[!=]==\s*"([ -~])"/g;
  const jsFiles = execFileSync("git", ["ls-files", "-z", "--", "assets/js/*.js"],
    { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);
  const htmlFiles = execFileSync("git", ["ls-files", "-z", "--", "*.html"],
    { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);
  const SHELL = "shared/flows-pages.js";
  const BAR = "assets/js/flows-bar.js";
  const OWNERS = ["assets/js/flows-ui.js", BAR];
  const shell = read(SHELL);
  assert(shell.includes(BAR),
    `${SHELL} no longer emits the bar. Either it moved, and this scan is now reading the ` +
    `wrong file, or the bar is gone and the keys it owns with it.`);
  const documents = [
    { where: SHELL, loads: (file) => shell.includes(file) },
    ...htmlFiles
      .filter((page) => read(page).includes(BAR))
      .map((page) => ({ where: page, loads: (file) => read(page).includes(file) })),
  ];
  const listeners = jsFiles.filter((file) => DOC_KEY.test(read(file)));
  assert(OWNERS.every((file) => listeners.includes(file)),
    "the scan found no document-level key listener in the kernel or in the bar, so it is not reading " +
    "the two files that own the slash and the question mark and would pass by seeing nothing");
  const contested = [];
  for (const file of listeners) {
    if (OWNERS.includes(file)) continue;
    const keys = [...read(file).matchAll(BARE)].map((m) => m[1]);
    if (!keys.length) continue;
    const shared = documents.filter((doc) => doc.loads(file)).map((doc) => doc.where);
    if (shared.length) contested.push(`${file} binds ${keys.join(", ")} — shared with the bar by ${shared.join(", ")}`);
  }
  assert.deepEqual(contested, [],
    `a file sharing a document with the bar binds a bare printable key: ${contested.join("; ")}. ` +
    `The slash and the question mark belong to the bar on every Flows page, so a second handler ` +
    `would answer the same keystroke with no error.`);
}

{
  const flowsJs = readdirSync(path.join(ROOT, "assets/js"))
    .filter((f) => f.startsWith("flows-") && f.endsWith(".js") && !f.endsWith(".bundle.js"))
    .map((f) => path.join("assets/js", f));

  const LEAD = /el\("strong",\s*null,([\s\S]{0,240}?)\)\s*\)/g;
  const STR = /"((?:[^"\\]|\\.)*)"/g;
  const JOINED = /"((?:[^"\\\n]|\\.)*)"\s*\+/g;
  const WORDS = /^(Nothing to report|Unavailable|Not in this (feed|list)|Unreadable|Pending|Quiet)\b/;
  const offenders = [];
  let found = 0;
  for (const file of flowsJs) {
    const src = readFileSync(path.join(ROOT, file), "utf8");
    const leads = [];
    for (const m of src.matchAll(LEAD)) for (const lit of m[1].matchAll(STR)) leads.push(lit[1]);
    for (const lit of src.matchAll(JOINED)) leads.push(lit[1]);
    for (const lit of src.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) if (/^\S[^—]*? — /.test(lit[1]) && !leads.includes(lit[1])) leads.push(lit[1]);
    for (const raw of leads) {
      const text = JSON.parse(`"${raw}"`);

      if (!WORDS.test(text)) continue;
      found += 1;
      if (/[.!?]\s*$/.test(text)) offenders.push(`${file}: ${JSON.stringify(text)}`);
    }
  }
  assert(found >= 4,
    `the scan found ${found} silence lead-ins, so it is matching nothing and would pass by ` +
    `seeing nothing — the pattern has drifted from what the renderers emit`);
  assert.deepEqual(offenders, [],
    `a silence lead-in ends its sentence, and every reason that follows one starts lowercase: ` +
    `${offenders.join("; ")}. The reason is reproduced verbatim by design, so the lead-in is ` +
    `what has to give — use an em dash.`);
}

{
  const { FLOWS_PAGES } = await import("../shared/flows-pages.js");
  const { UA_BANNED_CLAIMS } = await import("../shared/flows-unusual.js");
  const uaHtml = FLOWS_PAGES.unusualPage({ username: "contract" });
  const refusalProse = [
    ...uaHtml.matchAll(/<p class="flows-lede">[\s\S]*?<\/p>/g),
    ...uaHtml.matchAll(/<section[^>]*id="uaBasisPanel"[\s\S]*?<\/section>/g),
  ].map((x) => x[0]).join("\n");
  const stray = [];
  for (const hit of uaHtml.matchAll(new RegExp(UA_BANNED_CLAIMS.source, "ig"))) {
    const around = uaHtml.slice(Math.max(0, hit.index - 60), hit.index + 60);
    if (!refusalProse.includes(around.slice(10, -10))) {
      stray.push(hit[0] + ": " + around.replace(/\s+/g, " "));
    }
  }
  assert.equal(stray.length, 0,
    "the unusual page names a transaction only where it is refusing to call it one. " +
    "This is SHARED markup: shell(), rail(), topbar() and dock() are served here too, " +
    "and their COMMENTS are served with them. " + stray.slice(0, 2).join(" | "));
}

let globalCount = 0;
{
  const handbook = read("docs/handbook.md");
  const paragraph = handbook.match(/production globals are\s+deliberate:([\s\S]*?)The rail's browser/);
  assert(paragraph, "docs/handbook.md no longer states the production global allowlist where this check reads it");
  const allowed = new Set([...paragraph[1].matchAll(/`([A-Za-z_$][\w$]*)`/g)].map((m) => m[1]));
  assert(allowed.size >= 14, `the allowlist read from docs/handbook.md has ${allowed.size} names, so the pattern has drifted`);
  const UI_FILE = path.join("assets", "js", "flows-ui.js");
  const REGEX_BEFORE = /[(,=:[!&|?{};+\-*%<>~^]/;
  const BEFORE_OPERAND = /^(return|typeof|case|do|else|in|instanceof|new|of|throw|void|delete|yield|await)$/;
  const HEAD = /^(if|while|for|with)$/;
  const afterWord = (word, before) => before === "." ? "a" : HEAD.test(word) ? "k" : BEFORE_OPERAND.test(word) ? "(" : "a";
  const stepOp = (src, i) => (src[i] === "+" && src[i + 1] === "+") || (src[i] === "-" && src[i + 1] === "-");
  const WORD = /^[A-Za-z_$][\w$]*/;
  const skipQuoted = (src, i) => {
    const q = src[i];
    for (i++; i < src.length; i++) {
      if (src[i] === "\\") { i++; continue; }
      if (src[i] === q) return i + 1;
      if (q === "`" && src[i] === "$" && src[i + 1] === "{") i = skipNested(src, i + 2) - 1;
    }
    return i;
  };
  const skipRegex = (src, i) => {
    let inClass = false;
    for (i++; i < src.length && src[i] !== "\n"; i++) {
      if (src[i] === "\\") { i++; continue; }
      if (src[i] === "[") inClass = true;
      else if (src[i] === "]") inClass = false;
      else if (src[i] === "/" && !inClass) { i++; break; }
    }
    while (i < src.length && /[a-z]/.test(src[i])) i++;
    return i;
  };
  const skipTrivia = (src, i, prev) => {
    const c = src[i];
    if (c === "\"" || c === "'" || c === "`") return skipQuoted(src, i);
    if (c === "/" && src[i + 1] === "/") { const n = src.indexOf("\n", i); return n < 0 ? src.length : n; }
    if (c === "/" && src[i + 1] === "*") { const n = src.indexOf("*/", i + 2); return n < 0 ? src.length : n + 2; }
    if (c === "/" && (!prev || REGEX_BEFORE.test(prev))) return skipRegex(src, i);
    return -1;
  };
  function skipNested(src, i) {
    let depth = 1, prev = "{";
    const heads = [];
    while (i < src.length) {
      const next = skipTrivia(src, i, prev);
      if (next >= 0) { i = next; prev = "a"; continue; }
      const c = src[i];
      if (/[A-Za-z_$]/.test(c)) { const word = src.slice(i).match(WORD)[0]; i += word.length; prev = afterWord(word, prev); continue; }
      if (stepOp(src, i)) { i += 2; prev = "a"; continue; }
      if (c === "(") { depth++; heads.push(prev === "k"); }
      else if (c === "{" || c === "[") depth++;
      else if (c === ")") { if (--depth === 0) return i + 1; prev = heads.pop() ? "(" : ")"; i++; continue; }
      else if (c === "}" || c === "]") { if (--depth === 0) return i + 1; }
      if (!/\s/.test(c)) prev = c;
      i++;
    }
    return i;
  }
  const declarators = (src, at) => {
    const names = [];
    let destructured = false;
    let depth = 0, prev = "", expect = true, i = at;
    const heads = [];
    while (i < src.length) {
      const c = src[i];
      if (depth === 0 && expect && !/\s/.test(c)) {
        if (c === "{" || c === "[") destructured = true;
        const id = src.slice(i).match(WORD);
        if (id) { names.push(id[0]); i += id[0].length; prev = "a"; expect = false; continue; }
        expect = false;
      }
      const next = skipTrivia(src, i, prev);
      if (next >= 0) { i = next; prev = "a"; continue; }
      if (/[A-Za-z_$]/.test(c)) { const word = src.slice(i).match(WORD)[0]; i += word.length; prev = afterWord(word, prev); continue; }
      if (stepOp(src, i)) { i += 2; prev = "a"; continue; }
      if (c === "(") { depth++; heads.push(prev === "k"); }
      else if (c === "{" || c === "[") depth++;
      else if (c === ")") { depth--; prev = heads.pop() ? "(" : ")"; i++; continue; }
      else if (c === "}" || c === "]") depth--;
      else if (depth === 0 && c === ";") break;
      else if (depth === 0 && c === ",") expect = true;
      else if (depth === 0 && c === "\n" && !/[,=+\-*/%&|^?:.([{<>!~]/.test(prev) &&
        /^\S/.test(src.slice(i + 1)) && !/^[,.?:)\]}=+\-*/%&|^<>]/.test(src.slice(i + 1))) break;
      if (!/\s/.test(c)) prev = c;
      i++;
    }
    return { names, destructured };
  };
  const topLevel = (src) => {
    const declarations = [];
    let depth = 0, prev = "", i = 0, newline = false;
    const heads = [];
    while (i < src.length) {
      const next = skipTrivia(src, i, prev);
      if (next >= 0) { i = next; prev = "a"; newline = false; continue; }
      const c = src[i];
      if (c === "\n") newline = true;
      if (/[A-Za-z_$]/.test(c)) {
        const word = src.slice(i).match(WORD)[0];
        let end = i + word.length;
        const startOfStatement = prev === "" || prev === ";" || prev === "}" ||
          (newline && !/[,=+\-*/%&|^?:.([{<>!~]/.test(prev));
        const declares = prev !== "." && (/^(var|let|const)$/.test(word) || (startOfStatement && /^(class|function|async)$/.test(word)));
        if (depth === 0 && declares) {
          if (word === "async") {
            const fn = src.slice(end).match(/^\s+function\b/);
            if (fn) end += fn[0].length;
          }
          if (word !== "async" || end > i + word.length) declarations.push({ keyword: word === "async" ? "function" : word, at: end });
        }
        i = end;
        prev = afterWord(word, prev);
        newline = false;
        continue;
      }
      if (stepOp(src, i)) { i += 2; prev = "a"; newline = false; continue; }
      if (c === "(") { depth++; heads.push(prev === "k"); }
      else if (c === "{" || c === "[") depth++;
      else if (c === ")") { depth--; prev = heads.pop() ? "(" : ")"; newline = false; i++; continue; }
      else if (c === "}" || c === "]") depth--;
      if (!/\s/.test(c)) { prev = c; newline = false; }
      i++;
    }
    return { declarations, depth };
  };
  const globalsCreatedBy = (file, src) => {
    const created = [], outright = [], hooks = [];
    for (const m of src.matchAll(/(?<![\w$.])(?:(\+\+|--)[ \t]*)?(window|globalThis|self)\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*["'`]([^"'`]+)["'`]\s*\])(?:\s*((?:\|\||&&|\?\?|\*\*|<<|>>>?|[-+*/%&|^])?=(?![=>]))|[ \t]*(\+\+|--))?/g)) {
      if (!m[1] && !m[5] && !m[6]) continue;
      const name = m[3] || m[4];
      if (m[2] === "globalThis" && /^__[A-Za-z]+Test$/.test(name)) {
        const before = src.slice(Math.max(0, m.index - 80), m.index);
        if (/if \(typeof document === "undefined"\) \{\s*$/.test(before)) { hooks.push(name); continue; }
        outright.push(`${file}: the test hook ${name} is bound where a page has a document`);
        continue;
      }
      if (m[2] === "window" && name === "fetch" && file === UI_FILE) continue;
      created.push({ name, how: `${m[2]}.${name}` });
    }
    for (const m of src.matchAll(/(?<![\w$.])(Object|Reflect)\s*\.\s*(assign|defineProperty|defineProperties|set)\s*\(\s*(window|globalThis|self)\s*[,)]/g)) {
      outright.push(`${file}: ${m[1]}.${m[2]}(${m[3]}, ...) creates globals the scan cannot name`);
    }
    const top = topLevel(src);
    if (top.depth !== 0) outright.push(`${file}: the scan lost its place (depth ${top.depth} at the end), so it cannot vouch for this file`);
    for (const { keyword, at } of top.declarations) {
      if (keyword === "var" || keyword === "let" || keyword === "const") {
        const { names, destructured } = declarators(src, at);
        if (destructured) outright.push(`${file}: a top-level destructuring ${keyword} hides the globals it creates`);
        for (const name of names) created.push({ name, how: `top-level ${name}` });
      } else {
        const id = src.slice(at).match(/^\s*\*?\s*([A-Za-z_$][\w$]*)/);
        if (id) created.push({ name: id[1], how: `top-level ${id[1]}` });
      }
    }
    return { created, outright, hooks };
  };
  const offenders = [];
  const seen = new Set();
  let hooks = 0;
  for (const file of filesUnder("assets/js", (f) => f.endsWith(".js"))) {
    const { created, outright, hooks: bound } = globalsCreatedBy(file, read(file));
    offenders.push(...outright);
    hooks += bound.length;
    for (const { name, how } of created) {
      seen.add(name);
      if (!allowed.has(name)) offenders.push(`${file}: ${how}`);
    }
  }
  assert.deepEqual(offenders, [],
    `every global a script under assets/js creates is on the handbook's allowlist (Design and accessibility ` +
    `invariants); list a deliberate one there or keep it inside the script's IIFE: ${offenders.join("; ")}`);
  const stale = [...allowed].filter((name) => !seen.has(name));
  assert.deepEqual(stale, [],
    `every name on the handbook's allowlist is still created by a script, so the list is not a budget for a ` +
    `global that is gone: ${stale.join(", ")}`);
  assert(hooks >= 2, `the scan saw ${hooks} document-free test hooks; it should see the desk's and the placement's`);
  const elsewhere = path.join("assets", "js", "x.js");
  const flagged = (file, src) => {
    const { created, outright } = globalsCreatedBy(file, src);
    return outright.length + created.filter(({ name }) => !allowed.has(name)).length;
  };
  for (const src of [
    "window.Foo = {};", "window.Foo ||= {};", "window.Foo ??= {};", "window.Foo &&= {};",
    "globalThis[\"Foo\"] ||= 1;", "self.Foo = 1;", "window.fetch = function () {};",
    "Object.assign(window, { Foo });", "Object.defineProperty(globalThis, \"Foo\", { value: 1 });",
    "Object.defineProperties(self, { Foo: { value: 1 } });",
    "const { Foo } = bar;", "let [Foo] = bar;", "let a = 1, Foo = 2;", "const a = f(1, [2, 3]), Foo = `${1, 2}`;",
    "var a = /[,]/g, Foo;", "  const Foo = 1;", "foo()\nconst Foo = 1", "function Foo() {}",
    "async function Foo() {}", "class Foo {}", "function *Foo() {}", "function* Foo() {}",
    "window.Foo += 1;", "self[\"Foo\"] |= 1;", "globalThis.Foo **= 2;",
    "window.Foo++;", "--self[\"Foo\"];", "globalThis.Foo--;", "++window.Foo;", "x = window.Foo++ + 1;",
    "Reflect.set(window, \"Foo\", 1);", "Reflect.defineProperty(globalThis, \"Foo\", {});", "Reflect.set(self, \"Foo\", 1);",
    "if (x) var Foo = 1;", "if (x) a(); else var Foo = 1;", "foo: var Foo = 1;", "if (x)\n  var Foo = 1;",
    "(function () { return /\"/.test(x); })();\nconst Foo = 1;\n(function () { return /\"/; })();",
    "(function () { if (a) /\"/.test(b); })();\nconst Foo = 1;\n(function () { if (c) /\"/.test(d); })();",
    "(function () { while (a) /\"/.test(b); })();\nlet Foo = 1;\n(function () { for (;;) /\"/.test(d); })();",
    "(function () { return i++ / 2; })();\nconst Foo = 1;\n(function () { return j-- / 2; })();",
    "i++\nconst Foo = 1;",
    "(function () { return typeof /'/; })();\nlet Foo = 1;\n(function () { return void /'/; })();", "if (typeof document !== \"undefined\") { globalThis.__FooTest = 1; }",
  ]) assert(flagged(elsewhere, src) > 0, `the global scan misses ${JSON.stringify(src)}`);
  for (const src of [
    "(function () { const Foo = 1; window.Lab = {}; })();", "x = function Foo() {};",
    "for (let Foo = 0; Foo < 1; Foo++) {}", "Object.assign(window.FlowsUI, { Foo: 1 });",
    "window.FlowsUI ||= {};",
    "(function () { return /[(]/.test(x); })();", "(function () { return /\"/.test(x); })();",
    "(function () { if (a) return /[{]/; else return /[\\]]/; })();",
    "(function () { if (a) /[(]/.test(b); })();", "(function () { while (x) /[{]/.test(y); })();",
    "(function () { for (const k of xs) /[\"]/.test(k); })();", "(function () { if ((a)) /[(]/.test(b); })();",
    "(function () { return f(a) / 2; })();", "(function () { return (a + b) / 2; })();", "(function () { return i++ / 2; })();",
    "(function () { return --i / 2; })();", "(function () { window.FlowsUI.count++; return window.FlowsUI.n--; })();",
    "(function () { window.FlowsUI\n++x; })();", "(function () { const t = x ++ ; return t; })();",
    "(function () { Reflect.set(window.FlowsUI, \"Foo\", 1); })();", "x.var = 1; x.const = 2;",
    "(function () { const s = `${typeof /[(]/}`; return s; })();",
    "(function () { const a = b / c / d; return a; })();", "(function () { return x.of / 2; })();",
    "if (typeof document === \"undefined\") {\n  globalThis.__FooTest = 1;\n}",
  ]) assert.equal(flagged(elsewhere, src), 0, `the global scan flags ${JSON.stringify(src)}, which creates no unlisted global`);
  assert.equal(flagged(path.join("assets", "js", "flows-ui.js"), "window.fetch = function () {};"), 0,
    "the fetch wrapper is admitted in flows-ui.js");
  assert(!existsSync(path.join(ROOT, "assets/js/flows-cursor.js")),
    "flows-cursor.js is deleted rather than orphaned: no page emitted it, and FlowsCursor was an undocumented global");
  globalCount = seen.size;
}

console.log(`✓ contracts: ${topicIds.length} curricula, ${referenceCount} versioned assets at ?v=${version}, ${fontReferenceCount} font references at ?v=${fontsVersion}, ${globalCount} globals on the AGENTS.md allowlist, session hardening`);
