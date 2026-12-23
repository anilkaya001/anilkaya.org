import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { signSession } from "../shared/session.js";
import { FIXTURES, ROOT, Rewriter, courseOf, folder, grown, labD1, lineOf, madeUp, planted, press, scratch } from "./lib/lab-press.mjs";
import { readBank } from "./lib/banks.mjs";
import { WRONG } from "./lib/lab-wrong.mjs";

const from = performance.now();
let checks = 0;
const ok = (value, message) => { checks++; assert.ok(value, message); };
const same = (a, b, message) => { checks++; assert.deepEqual(a, b, message); };
const clean = (found, message) => { checks++; assert.deepEqual(found, [], message); };
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");
const json = (file) => JSON.parse(read(file));
const P = await press();

const list = (value) => (Array.isArray(value) ? value : [value]);
const firstChange = (a, b) => { const x = a.split("\n"), y = b.split("\n"); let i = 0; while (i < y.length && x[i] === y[i]) i++; return i + 1; };
function table(press, only = null) {
  const { dir, files } = madeUp(), wrong = [];
  const whole = press.readCourse(files, dir);
  if (whole.problems.length) wrong.push(`the course that is right: ${whole.problems[0].text}`);
  for (const row of WRONG) {
    if (only && !only.includes(row.what)) continue;
    const file = path.join(dir, row.in), text = files[file] ?? "", next = row.from ? text.replace(row.from, () => row.to) : row.to;
    if (row.from && (next === text || (typeof row.from === "string" && text.split(row.from).length !== 2))) { wrong.push(`${row.what}: the edit does not apply once`); continue; }
    const got = press.readCourse({ ...files, [file]: next }, dir).problems, says = list(row.says);
    const line = row.at ? lineOf(next, row.at) : row.from ? firstChange(text, next) : 1;
    if (got.length !== says.length) wrong.push(`${row.what}: ${says.length} reasons were due, here are ${got.length}: ${got.map((p) => p.text).join(" / ")}`);
    else if (!says.every((re) => got.some((p) => re.test(p.text)))) wrong.push(`${row.what}: refused for another reason: ${got.map((p) => p.text).join(" / ")}`);
    else { const own = got.find((p) => says[0].test(p.text)); if (path.basename(own.file) !== row.in || own.line !== line) wrong.push(`${row.what}: said at ${path.basename(own.file)}:${own.line}, not ${row.in}:${line}`); }
  }
  return wrong;
}

clean(table(P), "every wrong file is refused for its own reason, at its own line, and the right one is not");
ok(WRONG.length >= 95, `${WRONG.length} ways to write a lesson wrongly`);

const RULES = [
  ["a sentence of 27 words", "read", "On none.", `${"On none of the four days that were written down did the shop sell the number of loaves that the mean would have you believe it sold"}.`, /27 words/],
  ["we", "read", "On none.", "We say on none.", /\bwe\b/i],
  ["a word that sells", "read", "On none.", "Obviously on none.", /obviously/i],
  ["an American ending", "read", "On none.", "Minimize the cost.", /minimise/i],
  ["an exclamation mark", "read", "On none.", "On none!", /exclamation/],
  ["an em dash", "read", "On none.", "On none \u2014 not one.", /em dash/],
  ["a hyphen for a minus", "read", "On none.", "The change was -3 loaves.", /minus/],
  ["a number without its zero", "read", "On none.", "The change was .5 loaves.", /zero/],
  ["thousands without a comma", "read", "On none.", "It sold 12000 loaves.", /comma/],
  ["no statement", "read", "::: statement The mean pays least", "::: example The mean pays least", /statement block is missing/],
  ["nothing to use it for", "read", /::: pitfall One day[\s\S]*?:::\n\n::: practice What to write[\s\S]*?:::\n/, "The cost is [@student1908].\n", /example, a pitfall or a practice/],
  ["a choice without its reason", "quiz", " :: The mean uses every day, and one of them changed.", "", /this choice has no reason/],
  ["a challenge without its solution", "codechallenge", /```python solution[\s\S]*?```\n/, "", /needs a ```python solution/],
  ["random numbers without a seed", "code", "np.random.default_rng(4)", "np.random.default_rng()", /without a seed/],
  ["a library nobody imported", "code", "import numpy as np\n\nrng", "rng", /never imports it: import numpy/],
  ["a line of 77 characters", "code", "print(f\"mean {y.mean():.2f}\")", `# ${"x".repeat(75)}\nprint(f"mean {y.mean():.2f}")`, /a line of 77 characters: 76 is the most/],
  ["a dial that starts between two steps", "interactive", "5 to 95 by 5 | 85", "5 to 95 by 5 | 87", /no step from 5 by 5/],
  ["a dial that never arrives", "interactive", "5 to 95 by 5 | 85", "5 to 94 by 5 | 85", /never reaches 94/],
  ["a formula in a title", "read", "| One number for many people", "| One number $\\hat y$ for many people", /a title is plain words/],
  ["a long line of python that is only shown", "read", "On none.", `On none.\n\n\`\`\`python\nprint("${"x".repeat(70)}")\n\`\`\`\n\n`, /a line of 79 characters: 76 is the most/],
  ["a question put to the reader", "code", "print(f\"mean {y.mean():.2f}\")", "name = input(\"Who are you? \")\nprint(f\"mean {y.mean():.2f}\")", /input\(\) asks a reader who cannot answer/],
  ["an address in the code", "code", "print(f\"mean {y.mean():.2f}\")", "print(\"https://example.org/loaves.csv\")", /reaches for the network/],
  ["an old name on a new question", "quiz", "minutes: 3\n", "minutes: 3\nvariant: old-name\n", /variant: is for questions that were moved/],
  ["a new lesson with a heading", "read", "minutes: 7\n", "minutes: 7\nheading: Another title\n", /heading: is for lessons that were moved/],
];
const SPREAD_RULES = [
  ["a match with three pairs", "match", "$n$ => how many people were asked\n", "", /four to six pairs, here are 3/],
  ["answers parted with a comma", "fillblank", "accept: standard error | the standard error | sampling error", "accept: standard error, sampling error", /parts its answers with \|/],
  ["a number nobody computed", "numeric", /```python check[\s\S]*?```\n/, "", /check block that computes answer/],
];
function rules(press) {
  const { dir, files } = madeUp(), wrong = [];
  const judge = (all) => press.readCourse(all, dir).course.modules.flatMap((m) => m.stages).flatMap((stage) => [...press.plainRules(stage), ...press.newRules(stage).problems].map((p) => ({ ...p, type: stage.type })));
  const base = judge(files);
  if (base.length) wrong.push(`the lessons that are right: ${base[0].text}`);
  for (const [rows, name] of [[RULES, "01-madeup-mean.md"], [SPREAD_RULES, "02-madeup-spread.md"]]) for (const [what, type, a, b, says] of rows) {
    const file = path.join(dir, name), next = files[file].replace(a, () => b);
    if (next === files[file]) { wrong.push(`${what}: the edit does not apply`); continue; }
    const got = judge({ ...files, [file]: next });
    if (got.length !== 1) wrong.push(`${what}: one reason was due, here are ${got.length}: ${got.map((p) => p.text).join(" / ")}`);
    else if (!says.test(got[0].text) || got[0].type !== type) wrong.push(`${what}: refused for another reason: ${got[0].text}`);
  }
  return wrong;
}
clean(rules(P), "a new lesson keeps every rule of the words, the code and the questions");

const { sources, problems } = P.loadSources();
clean(problems.map((p) => `${path.relative(ROOT, p.file)}:${p.line}: ${p.text}`), "every course reads without a mistake");
const COURSES = sources.courses, stagesOf = (course) => course.modules.flatMap((module) => module.stages);
{
  const frozen = read("scripts/lab/moved.json"), rows = Object.entries(JSON.parse(frozen).stages);
  same(createHash("sha256").update(frozen).digest("hex"), "fce40a02f62997ef107619a319fe8a6dcf4554fb800b535218aa7096ec4fd0ca", "the list of the first 365 lessons is itself frozen: it was written from the payloads at 918590a1 and nothing changes it");
  same(rows.length, 365, "it holds every lesson of the first edition");
  clean(COURSES.flatMap((course) => P.pinned(course).map((p) => `${path.basename(p.file)}:${p.line}: ${p.text}`)), "id, type, place, module and points of the first 365 are what they were, and so are skills, minutes, level and words where nobody wrote anew");
  const { COURSE_STAGE_BY_ID } = await import(pathToFileURL(path.join(ROOT, "shared/stage-manifest.js")).href);
  clean(rows.filter(([key, row]) => { const now = COURSE_STAGE_BY_ID[key]; return !now || now.type !== row.type || now.index !== row.place || now.moduleId !== row.module || now.points !== row.points; }).map(([key]) => key), "the Worker's list says the same of all 365");
  const old = COURSES.flatMap((course) => stagesOf(course).filter((stage) => P.isMoved(course.id, stage)));
  console.log(`  ${old.length} of 365 lessons still have the words of the first edition`);
}

const outline = (d) => {
  const xs = [];
  for (const [, command, numbers] of d.matchAll(/([MLQTHVCSZ])([^MLQTHVCSZ]*)/g)) { const v = (numbers.match(/-?\d+(?:\.\d+)?/g) || []).map(Number); if ("MLQTCS".includes(command)) for (let i = 0; i < v.length; i += 2) xs.push(v[i]); else if (command === "H") xs.push(...v); }
  return Math.max(...xs);
};
function formulas(press, course, maths) {
  const wrong = [], used = new Set(), glyphs = new Set();
  for (const stage of [...course.modules.flatMap((m) => m.stages), ...course.skills.flatMap((skill) => skill.variants)]) for (const f of press.formulasOf(stage)) {
    const key = press.mathsKey(f.tex, f.display), made = maths.formulas[key];
    used.add(key);
    if (!made) { wrong.push(`${path.basename(stage.file)}:${f.n}: maths.json has no ${f.tex}`); continue; }
    if (made.w <= 0 || !made.said?.trim()) wrong.push(`${f.tex} has no width or nothing to say`);
    if (f.display && made.w > press.WIDEST) wrong.push(`${path.basename(stage.file)}:${f.n}: a phone cannot show ${f.tex}`);
  }
  for (const [key, f] of Object.entries(maths.formulas)) {
    if (!used.has(key)) wrong.push(`nobody uses the formula ${key}`);
    if (!press.nested(f.svg)) wrong.push(`the drawing of ${key} is not well nested: a browser drops what follows`);
    const own = press.glyphsIn(f.svg);
    for (const id of own) { glyphs.add(id); if (!maths.glyphs[id]) wrong.push(`${key} draws with ${id}, which has no outline`); }
    if ((f.svg.match(/<use /g) || []).length === 1 && !/ (?:x|y|transform)="/.test(f.svg.replace(/^<g transform="scale\(1 -1\)">/, "")) && own.length === 1 && !/<path/.test(f.svg)) {
      const reach = outline(maths.glyphs[own[0]]), wide = f.w * 1000;
      if (wide < reach - 1 || wide > reach + 220) wrong.push(`the lone letter ${key} is ${wide} wide and its outline ends at ${reach}`);
    }
    if (/\b(?:blank|empty(?! set)|ohms?|\w*newtons?|quotation mark|triangle|metric|imaginary|asterisk|[Ll]amda|normal [A-Z]|sans serif|slash)\b/.test(f.said)) wrong.push(`${key} is said "${f.said}"`);
  }
  for (const id of Object.keys(maths.glyphs)) if (!glyphs.has(id)) wrong.push(`nobody draws with ${id}`);
  if (Object.keys(maths.formulas).length && maths.by !== press.BY) wrong.push(`maths.json was set by "${maths.by}"`);
  return wrong;
}
const everywhere = (list, message) => clean(COURSES.flatMap((course) => list(course, P.loadProof(course.dir), stagesOf(course)).map((row) => `${course.id}: ${row}`)), message);
everywhere((course) => formulas(P, course, course.maths), "every formula stands in maths.json, set by this press, as wide as itself, with words for those who listen, and nothing else stands there");
everywhere((course, proof, stages) => P.stale(course.dir, stages).map((stage) => stage.id), "every python block ran as it stands: LAB_PYTHON=... node scripts/lab/check.mjs <course> --run");
everywhere((course, proof, stages) => { const own = new Set(stages.map((stage) => stage.id)); return Object.entries(proof.stages).filter(([id, row]) => !own.has(id) || row.bad || row.ms > P.TOO_SLOW).map(([id]) => id); }, "proof.json proves only lessons that exist, and nothing in it failed or ran too long");
everywhere((course, proof) => P.unseen(course, proof).map((ref) => ref.key), "every reference was looked up as it stands: node scripts/lab/check.mjs <course> --refs");

const spoiled = (press, stages, course) => stages.filter((stage) => !press.isMoved(course, stage)).flatMap((stage) => [...press.plainRules(stage), ...press.newRules(stage, press.oldOf(course, stage.id)).problems]).map((p) => `${path.basename(p.file)}:${p.line}: ${p.text}`);
everywhere((course, proof, stages) => spoiled(P, [...stages, ...course.skills.flatMap((skill) => skill.variants)], course.id), "every lesson that was written anew keeps the rules");
{
  const dir = path.join(FIXTURES, "exemplar/iv2sls"), { course, problems } = P.readCourse(folder(dir), dir), stages = stagesOf(course);
  clean(problems, "the exemplar reads without a mistake");
  same(stages.length, 11, "all eleven of its lessons");
  clean(spoiled(P, [...stages, ...course.skills.flatMap((skill) => skill.variants)], "exemplar"), "and goes through the check without a word");
  clean(formulas(P, course, P.loadMaths(path.join(dir, "maths.json"))), "its formulas stand");
  clean([...P.stale(dir, stages).map((stage) => stage.id), ...P.unseen(course, P.loadProof(dir)).map((ref) => ref.key)], "its python ran and its references were looked up");
}
function crossed(press) {
  const wrong = [], { dir, files } = madeUp(), { course } = press.readCourse(files, dir), text = files[path.join(dir, "maths.json")], bent = text.replaceAll("</svg></g>", "</g></svg>");
  if (bent === text || formulas(press, course, press.readMaths(text)).length) wrong.push("the made-up course has no stretched arrow, or its formulas do not stand");
  if (!formulas(press, course, JSON.parse(bent)).some((row) => /not well nested/.test(row))) wrong.push("a drawing whose frames are crossed passes, and a browser drops what follows them");
  if (press.writeMaths(press.readMaths(bent.replace(", frames 2", ""))) !== text) wrong.push("a file of the press that crossed its frames is not put right when it is read");
  return wrong;
}
clean(crossed(P), "every drawing is well nested, and an older file is put right when it is read");

const COMPOSED = [
  ["A **mean** is *one* number and `y < 3`.", "<p>A <strong>mean</strong> is <em>one</em> number and <code>y &lt; 3</code>.</p>", "A mean is one number and y < 3."],
  ["5 < 6 & \\*not slanted\\*, \\$3 and \\[x\\].", "<p>5 &lt; 6 &amp; *not slanted*, $3 and [x].</p>", "5 < 6 & *not slanted*, $3 and [x]."],
  ["- one\n- two\n\n1. first\n2. second", "<ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol>", "one two first second"],
  ["| A | B |\n|:--|--:|\n| 1 | 2 |", '<div class="tablewrap"><table><thead><tr><th scope="col">A</th><th scope="col" class="is-right">B</th></tr></thead><tbody><tr><td>1</td><td class="is-right">2</td></tr></tbody></table></div>', "A B 1 2"],
  ["## A\n\nwords\n\n### B", "<h3>A</h3><p>words</p><h4>B</h4>", "A words B"],
  ["::: statement A claim\nIt holds.\n:::", '<section class="bk bk--statement"><h3 class="bk__t">A claim</h3><p>It holds.</p></section>', "A claim It holds."],
  ["## A\n\n::: pitfall A trap\nIt fails.\n:::", '<h3>A</h3><section class="bk bk--pitfall"><h4 class="bk__t">A trap</h4><p>It fails.</p></section>', "A A trap It fails."],
  ["::: proof Why\nBecause.\n:::", '<details class="bk bk--proof"><summary>Why</summary><p>Because.</p></details>', "Why Because."],
  ["See [this](/lab/ols/#ols-line-01), [that](/lab/none/) and [there](https://example.org/).", '<p>See <a href="/lab/ols/#s0">this</a>, that and <a href="https://example.org/" rel="noopener">there</a>.</p>', "See this, that and there."],
  ["Known [@a1; @b2].", '<p>Known <a class="cite" href="https://doi.org/10.1/a" data-ref="a1" rel="noopener" aria-label="Reference 1: A and B, 1990">[1]</a><a class="cite" href="https://doi.org/10.1/b" data-ref="b2" rel="noopener" aria-label="Reference 2: C, 2001">[2]</a>.</p>', "Known ."],
  ["An interval of 95 % holds.", "<p>An interval of 95\u00a0% holds.</p>", "An interval of 95\u00a0% holds."],
  ["Is it 5 %? Or 3 per cent!", "<p>Is it 5\u00a0%? Or 3\u00a0per cent!</p>", "Is it 5\u00a0%? Or 3\u00a0per cent!"],
  ["```text\na < b\n```", "<pre><code>a &lt; b</code></pre>", "a < b"],
  ["Let $x$ be.", '<p>Let <span class="mx" role="img" aria-label="x" style="width:0.5em;vertical-align:-0.1em"><svg viewBox="0 0 500 500" aria-hidden="true" focusable="false"><g><use href="#mI-1D465"/></g></svg></span> be.</p>', "Let x be."],
];
const SAID = [
  ["\\hat\\beta", "β̂"], ["\\bar y", "ȳ"], ["x_{it}^2", "xᵢₜ²"], ["10^{-3}", "10⁻³"], ["\\beta_{2SLS}", "β_2SLS"], ["\\se = s/\\sqrt{n}", "se = s/√n"], ["\\sqrt{25}", "√25"], ["\\sqrt{3^2 + 3^2}", "√(3² + 3²)"],
  ["\\frac{1}{2n}", "1/(2n)"], ["\\frac{a+b}{c+d}", "(a + b)/(c + d)"], ["\\frac{\\Cov(z,y)}{\\Cov(z,x)}", "Cov(z, y)/Cov(z, x)"], ["\\beta=-1", "β = −1"], ["a-b", "a − b"], ["2\\log x", "2 log x"], ["\\sum_{i=1}^{n} y_i", "Σᵢ₌₁ⁿ yᵢ"],
  ["H_0: \\beta = 0", "H₀: β = 0"], ["\\E[y \\mid x]", "E[y | x]"], ["x_i \\iid \\N(0, 1)", "xᵢ ~ iid N(0, 1)"], ["\\hat\\beta \\pto \\beta", "β̂ →ᵖ β"], ["e^{x\\beta}", "e^(xβ)"], ["X'X", "X′X"], ["1{,}000", "1,000"], ["\\pm 1.96", "±1.96"], ["\\sigma = \\se \\cdot \\sqrt{n}", "σ = se · √n"],
];
function composed(press) {
  const wrong = [], refs = new Map([["a1", { number: 1, short: "A and B, 1990", href: "https://doi.org/10.1/a" }], ["b2", { number: 2, short: "C, 2001", href: "https://doi.org/10.1/b" }]]);
  const maths = press.lookup({ glyphs: { "mI-1D465": "M0 0" }, formulas: { "i:x": { w: 0.5, d: -0.1, box: "0 0 500 500", svg: '<g><use href="#mI-1D465"/></g>', said: "x" } } });
  const link = (href) => (href === "/lab/none/" ? null : href === "/lab/ols/#ols-line-01" ? "/lab/ols/#s0" : href);
  for (const [text, html, plain] of COMPOSED) {
    const said = [], list = press.readBlocks(press.linesOf(text), (n, words) => said.push(words));
    let got;
    try { got = press.composer({ maths, refs, link }).blocks(list); } catch (error) { got = error.message; }
    if (said.length || got !== html) wrong.push(`${JSON.stringify(text)} became ${said[0] || got}`);
    else if (press.plain(list) !== plain) wrong.push(`${JSON.stringify(text)} is said ${JSON.stringify(press.plain(list))}`);
  }
  for (const [tex, plain] of SAID) { let got; try { got = press.plainMaths(tex); } catch (error) { got = error.message; } if (got !== plain.normalize("NFC")) wrong.push(`${tex} is said ${got}, not ${plain}`); }
  try { press.composer({ maths }).blocks(press.readBlocks(press.linesOf("Let $y$ be."), () => {})); wrong.push("a formula that was never set is let through"); } catch (error) { if (!/maths\.json/.test(error.message)) wrong.push(`a formula that was never set: ${error.message}`); }
  return wrong;
}
clean(composed(P), "Markdown becomes the page's markup and a line of plain text, and a formula nobody set is refused");

const written = async (press, from) => { const made = press.build(from); for (const [file, text] of await press.siteLists(made.report.seo, read)) made.files.set(file, text); return made; };
const today = await written(P, sources), later = await written(P, grown(P, sources));
clean([...today.files].filter(([file, text]) => !existsSync(path.join(ROOT, file)) || read(file) !== text).map(([file]) => file), "what the generator writes from courses/ is what stands in the tree: node scripts/generate-course-payloads.mjs");
same(today.report.stages, COURSES.reduce((n, course) => n + stagesOf(course).length, 0), "the total is counted");
ok(today.report.courses >= 12 && today.report.stages >= 365 && today.report.skills >= 84 && today.report.questions >= 106 && today.report.variants >= 252, "and nothing has shrunk below the first edition");

const inWindow = (files, names) => { const context = { window: {} }; vm.createContext(context); for (const name of names) vm.runInContext(files.get(`assets/js/${name}.js`), context); return JSON.parse(JSON.stringify(context.window)); };
const module = async (text) => import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`);
const LISTS = /^(?:assets\/js\/|shared\/|assets\/data\/(?:skill-graph|review-bank|challenge-bank)\.json$|sitemap\.xml$|404\.html$|lab\/index\.html$)/;
async function appending(before, after, site = "https://anilkaya.org") {
  const wrong = [], hold = (value, message) => { if (!value) wrong.push(message); }, A = before.files, B = after.files;
  const own = (file) => file.startsWith("assets/data/courses/madeup") || /^assets\/data\/courses\/ols(?:\/manifest|\/ols-appended)?\.json$/.test(file);
  const asked = (text) => JSON.parse(text).questions || JSON.parse(text).items || [], longer = (file, text) => /^assets\/data\/(?:review|challenge)-bank\/ols\.json$/.test(file) && asked(text).length > 0 && asked(text).every((q, i) => JSON.stringify(q) === JSON.stringify(asked(B.get(file))[i]));
  hold([...A].every(([file, text]) => LISTS.test(file) || own(file) || longer(file, text) || B.get(file) === text), "a payload of an old lesson changed");
  const part = (file) => { const [, bank, id] = /^assets\/data\/((?:review|challenge)-bank)\/([\w-]+)\.json$/.exec(file) || []; return Boolean(bank) && !A.has(`assets/data/${bank}/ols.json`) && Object.values(JSON.parse(B.get(`assets/data/${bank}.json`)).courses || []).some((course) => (course.id || course) === id) || file.endsWith("-bank/madeup.json"); };
  hold([...B.keys()].filter((file) => !A.has(file)).every((file) => own(file) || part(file)), "a file nobody asked for");
  for (const file of ["manifest", "madeup-mean", "madeup-spread"]) hold(B.has(`assets/data/courses/madeup/${file}.json`), `the new course has no ${file}`);
  const names = ["course-catalog", "skill-catalog", "skill-notes", "stage-catalog", "review-catalog"], x = inWindow(A, names), y = inWindow(B, names);
  hold(y.TOPIC_META.length === x.TOPIC_META.length + 1 && y.TOPIC_META.at(-1).slug === "a-made-up-course" && y.TOPIC_META.at(-1).stages === 12, "the catalogue does not end with the new course");
  const counts = { stages: 0, modules: 0, ways: "", times: "" };
  hold(x.TOPIC_META.every((topic, i) => JSON.stringify({ ...topic, ...counts }) === JSON.stringify({ ...y.TOPIC_META[i], ...counts }) && y.TOPIC_META[i].ways.startsWith(topic.ways) && y.TOPIC_META[i].times.startsWith(topic.times)), "an old course changed in the catalogue");
  const orders = Object.fromEntries(y.SKILL_CATALOG.map((skill) => [skill.id, skill.order]));
  hold(y.TOPIC_META.every(({ id, ways, times, stages }) => { const lessons = JSON.parse(B.get(`assets/data/courses/${id}.json`)).modules.flatMap((module) => module.stages); return lessons.length === stages && lessons.map((s) => orders[s.skillIds[0]].toString(36)).join("") === ways && lessons.map((s) => s.estimatedMinutes.toString(36)).join("") === times; }), "the sky is told another star or another length for a lesson");
  hold(y.TOPIC_BY_ID.ols.stages === x.TOPIC_BY_ID.ols.stages + 2 && y.TOPIC_BY_ID.ols.modules === x.TOPIC_BY_ID.ols.modules + 1, "the appended module is not counted");
  for (const [id, list] of Object.entries(x.COURSE_STAGE_IDS)) {
    hold(list.every((stage, i) => y.COURSE_STAGE_IDS[id][i] === stage), `${id}: an old lesson lost its place`);
    hold(x.COURSE_STAGE_POINTS[id].every((n, i) => y.COURSE_STAGE_POINTS[id][i] === n), `${id}: an old lesson pays other points`);
  }
  hold(x.SKILL_CATALOG.every((skill, i) => JSON.stringify(skill) === JSON.stringify(y.SKILL_CATALOG[i])) && y.SKILL_CATALOG.length === x.SKILL_CATALOG.length + 2, "the skills are not the old ones and two more");
  hold(["practice", "diagnostic"].every((field) => y.Lab.notes[field].length === y.SKILL_CATALOG.length && x.Lab.notes[field].every((text, i) => text === y.Lab.notes[field][i])), "an old skill is described in other words, or a new one in none");
  hold(x.REVIEW_ITEMS.every((item) => { const now = y.REVIEW_ITEMS.find((other) => other.id === item.id); return JSON.stringify(now) === JSON.stringify(item); }), "an old question of the review changed");
  const [p, q] = await Promise.all([A, B].map((files) => module(files.get("shared/course-points.js"))));
  const progress = Object.fromEntries(Object.entries(x.COURSE_STAGE_IDS).map(([id, list]) => [id, { done: list.map((_, i) => i).filter((i) => i % 2 === 0) }]));
  hold(p.pointsForProgress(progress) > 0 && p.pointsForProgress(progress) === q.pointsForProgress(progress), "an old learner's points changed");
  hold(p.pointsForProgress({ ...progress, madeup: { done: [0, 1] } }) === p.pointsForProgress(progress) && q.pointsForProgress({ ...progress, madeup: { done: [0, 1] } }) === p.pointsForProgress(progress) + 15, "the new course pays nothing, or the old list pays for it");
  const locs = (files) => [...files.get("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]), m = locs(A), n = locs(B);
  hold(n.filter((url) => url !== `${site}/lab/a-made-up-course/`).join() === m.join() && n.indexOf(`${site}/lab/a-made-up-course/`) === m.indexOf(`${site}/lab/${x.TOPIC_META.at(-1).slug}/`) + 1, "the sitemap is not the old one and one more, after the last course");
  const page = B.get("lab/index.html"), list = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(page)[1])["@graph"].find((node) => node.mainEntity).mainEntity.itemListElement;
  hold(B.get("404.html").includes('<a href="/lab/a-made-up-course/"') && !A.get("404.html").includes("a-made-up-course"), "the line of all pages does not hold the new course");
  hold(list.length === y.TOPIC_META.length && list.at(-1).position === list.length && list.at(-1).item.name === "A Made-Up Course & Its Mean", "search engines do not hear of the new course");
  hold([...page.matchAll(/<a class="model-card" href="\/lab\/([^"/]+)\/"/g)].map((row) => row[1]).join() === y.TOPIC_META.map((topic) => topic.slug).join(), "the Lab's page has no row for the new course");
  const totals = [after.report.stages, after.report.skills, after.report.courses], said = page.slice(page.indexOf("<main"));
  hold(!new RegExp(`\\b${before.report.stages}\\b`).test(said) && totals[0] === before.report.stages + 14 && said.includes(String(totals[0])) && said.includes(`${totals[1]} `), "the Lab's page still says the old totals");
  return wrong;
}
clean(await appending(today, later), "a module and a whole course are appended: payloads, catalogues, places, points, questions, sitemap and page");

const SCRIPTS = new Set(readdirSync(path.join(ROOT, "assets/js")).filter((name) => name.endsWith(".js") && !name.startsWith("flows-")).map((name) => name.slice(0, -3)));
const PAGES = ["index.html", "404.html", "articles/index.html", ...readdirSync(path.join(ROOT, "lab"), { recursive: true }).filter((name) => name.endsWith(".html")).map((name) => `lab/${name}`)];
const loads = (source) => [...source.matchAll(/["'`/]([\w-]+(?:\.bundle)?)(?:\.js)?(?=["'`?])/g)].map((m) => m[1]).filter((name) => SCRIPTS.has(name));
function carried(press, made, from, changed = {}) {
  const wrong = [], text = (file) => changed[file] ?? made.files.get(file) ?? read(file), own = new Map(from.courses.flatMap((course) => course.skills.map((skill) => [skill.id, skill]))), known = new Map();
  const { SKILL_CATALOG: stars, Lab: { notes } } = inWindow(made.files, ["skill-catalog", "skill-notes"]);
  if (Object.keys(notes).join() !== "practice,diagnostic") wrong.push(`the notes hold ${Object.keys(notes)}, and the page reads practice and diagnostic`);
  for (const [field, column] of Object.entries(notes)) if (column.length !== own.size || stars.some((star, i) => column[i] !== press.dressed(own.get(star.id)[field]))) wrong.push(`a star is given the ${field} of another`);
  const sentences = [...own.values()].flatMap((skill) => ["practice", "diagnostic", "risk"].map((field) => [`the ${field} of ${skill.id}`, JSON.stringify(press.dressed(skill[field])).slice(1, -1)]));
  const held = (source) => { if (!known.has(source)) known.set(source, sentences.filter(([, words]) => source.includes(words)).map(([what]) => what)); return known.get(source); };
  for (const page of PAGES) {
    const found = new Set(), next = [text(page)];
    while (next.length) for (const name of loads(next.pop())) if (!found.has(name)) { found.add(name); next.push(text(`assets/js/${name}.js`)); }
    if (found.has("skill-notes") !== (page === "lab/index.html")) wrong.push(`${page} ${found.has("skill-notes") ? "loads the notes and never shows them" : "never asks for the notes"}`);
    for (const name of found) if (name !== "skill-notes" && held(text(`assets/js/${name}.js`)).length) wrong.push(`${page} downloads ${held(text(`assets/js/${name}.js`)).length} sentences in ${name}.js, the first is ${held(text(`assets/js/${name}.js`))[0]}`);
  }
  return wrong;
}
clean(carried(P, today, sources), "what a skill teaches, how it is looked at and how it fails travel to the Lab's front page alone, each to its own star");
for (const [what, file, edit] of [
  ["a lesson page that brings the notes", "lab/course.html", (text) => text.replace("</head>", '<script src="/assets/js/skill-notes.js" defer></script></head>')],
  ["a lesson's script that fetches them later", "assets/js/lab-course.js", (text) => `${text}\nload("skill-notes");`],
  ["a sentence written into a script of every page", "assets/js/site.js", (text) => `${text}\n${JSON.stringify(sources.courses[0].skills[0].risk)};`],
  ["a front page that never asks", "assets/js/lab-ui.js", (text) => text.replace("/skill-notes.js", "/skill-notes.txt")],
]) { const next = edit(read(file)); ok(next !== read(file) && carried(P, today, sources, { [file]: next }).length > 0, `the planted build "${what}" passes`); }
{
  const made = JSON.parse(later.files.get("assets/data/courses/madeup/madeup-mean.json")).module, [read, dial, code, challenge, quiz] = made.stages;
  same(made.stages.map((stage) => stage.type), ["read", "interactive", "code", "codechallenge", "quiz"], "the payload holds the lessons in their order");
  ok(Object.keys(made.glyphs).length > 5 && Object.keys(made.glyphs).every((id) => JSON.stringify(made.stages).includes(`#${id}`)), "the outlines of its formulas travel with it, and no others");
  same(made.refs, [{ key: "student1908", n: 1, authors: "Student", year: 1908, title: "The Probable Error of a Mean", where: "Biometrika 6(1)", href: "https://doi.org/10.1093/biomet/6.1.1" }], "and its references");
  same(read.figure, { film: "madeup", picture: "balance" }, "a read names its picture");
  {
    const { dir, files } = madeUp(), file = path.join(dir, "01-madeup-mean.md"), got = P.readCourse({ ...files, [file]: files[file].replace("figure: madeup/balance", "figure: madeup-hands/two-pans") }, dir);
    same([got.problems, got.course.modules[0].stages[0].figure], [[], { film: "madeup-hands", picture: "two-pans" }], "in a film whose name has a hyphen too");
  }
  ok(read.html.includes('href="/lab/ordinary-least-squares/#s0"') && read.html.includes('<span class="mx__n">(1)</span>') && read.html.includes('data-eq="cost" aria-label="Formula 1">(1)</a>'), "a link opens the lesson it names, and a formula is numbered and referred to");
  ok(dial.after.startsWith("<p>The mean moves a quarter") && dial.params[0].value === 85, "a dial has its words for afterwards");
  ok(!JSON.stringify(made).includes("assert abs(y.mean() - 20)"), "a check block is never shown");
  ok(challenge.solution.includes("y.std(ddof=1)") && challenge.success.startsWith("A mean of 25") && challenge.hints.length === 2 && challenge.hintsHtml[0] === "The mean is <code>y.mean()</code>.", "a challenge has its solution, its praise and its hints");
  same(quiz.why.length, 3, "every choice has its reason");
  ok(quiz.whyHtml[1].includes('class="mx"') && !("choicesHtml" in quiz) && !("hintHtml" in quiz), "and markup stands only where there is a formula");
  ok(code.prerequisiteStageIds[0] === dial.id, "a lesson rests on the one before it");
  const bank = readBank("review", (file) => later.files.get(file)), asked = bank.items.find((item) => item.id === "madeup:madeup-mean-quiz");
  ok(asked.prompt.endsWith("What happens to ȳ?") && asked.promptHtml.includes('class="mx"') && asked.why[asked.choices.indexOf(quiz.choices[1])] === "The sum falls by 80, and 80/4 = 20." && asked.choices[asked.answer] === quiz.choices[quiz.answer] && [...asked.choices].sort().join() === [...quiz.choices].sort().join(), "the review bank deals the choices anew, each with its own reason, says a formula in plain text and carries its markup beside it");
  clean(bank.items.filter((item) => [...JSON.stringify(item).matchAll(/href=\\"#(m[\w-]+)/g)].some((m) => !bank.glyphs?.[m[1]])).map((item) => item.id), "with every outline it draws with");
  const three = readBank("challenge", (file) => later.files.get(file)).items.filter((item) => item.skillId === "madeup.mean");
  same(three.map((item) => [item.id, item.answer]), [["madeup.mean:v1", 1], ["madeup.mean:v2", 0], ["madeup.mean:v3", 2]], "a skill asks its own three questions");
  same(JSON.parse(later.files.get("assets/data/skill-graph.json")).skills.slice(-2), [{ id: "madeup.mean", courseId: "madeup", prerequisiteSkillIds: ["ols.least-squares-geometry"] }, { id: "madeup.spread", courseId: "madeup", prerequisiteSkillIds: ["madeup.mean"] }], "and rests on what it says it rests on");
}
{
  const split = P.build({ ...grown(P, sources), bankCap: 2000 }), whole = later.files, from = (files) => (file) => files.get(file);
  for (const name of ["review", "challenge"]) {
    const index = JSON.parse(split.files.get(`assets/data/${name}-bank.json`)), a = readBank(name, from(split.files)), b = readBank(name, from(whole));
    same(index.courses, later.report.topics.map((topic) => topic.id), `${name}: a heavy bank becomes a list of courses`);
    same([a.schemaVersion, a.items], [b.schemaVersion, b.items], `${name}: its parts hold the same questions in the same order`);
    same(Object.keys(a.glyphs || {}).sort(), Object.keys(b.glyphs || {}).sort(), `${name}: and the same outlines`);
  }
  const refused = (change, says, message) => { checks++; assert.throws(() => P.build(change), says, message); };
  refused({ ...sources, cap: 2000 }, /is \d+ bytes compressed, 2000 is the most/, "a module above its cap is refused by name");
  const made = courseOf(P), weighed = made.modules.map((module) => P.weigh(made, module) - later.report.modules.find((row) => row.module === module.id).gz);
  ok(weighed.length === 2 && weighed.every((off) => Math.abs(off) < 80), `the check weighs a module as the generator does: ${weighed} bytes apart`);
  const bare = grown(P, sources); bare.courses.at(-1).maths = { formulas: {}, glyphs: {} };
  refused(bare, /01-madeup-mean\.md:8: .*maths\.json/, "a formula that is not in maths.json is refused with its file and line");
  const twice = grown(P, sources); twice.courses.at(-1).card.num = "01";
  refused(twice, /two courses have the number 01/, "two courses with one number are refused");
  const lost = grown(P, sources); lost.courses.at(-1).card.prerequisites = ["nowhere"];
  refused(lost, /there is no such course/, "a course that needs a course that is not there is refused");
}

const SECRET = "lab-source-session-secret-abcdefghijklmnopqrstuvwxyz", ORIGIN = "https://anilkaya.org", OWNER = "g_old_learner";
globalThis.HTMLRewriter = Rewriter;
async function workerOf(files) {
  const root = scratch("worker");
  for (const name of ["worker.js", "server", "shared"]) cpSync(path.join(ROOT, name), path.join(root, name), { recursive: true });
  writeFileSync(path.join(root, "package.json"), '{"type":"module"}');
  if (files) for (const [file, text] of files) if (file.startsWith("shared/")) writeFileSync(path.join(root, file), text);
  return (await import(pathToFileURL(path.join(root, "worker.js")).href)).default;
}
function site(worker, D1) {
  const env = { DB: D1, SESSION_SECRET: SECRET, ASSETS: { fetch: async (request) => { const at = new URL(request.url).pathname; return at === "/lab/course" ? new Response(read("lab/course.html"), { headers: { "Content-Type": "text/html; charset=utf-8" } }) : new Response("none", { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }); } } };
  return async (at, { method = "GET", body, signed = false } = {}) => {
    const headers = { Origin: ORIGIN, "Sec-Fetch-Site": "same-origin", ...(body ? { "Content-Type": "application/json" } : {}) };
    if (signed) Object.assign(headers, { cookie: `session=${await signSession({ sub: OWNER, email: "t@example.com", name: "T", exp: Date.now() + 600000 }, SECRET)}`, "X-IEWT-Owner": OWNER, "X-IEWT-Generation": "0" });
    const late = [], answer = await worker.fetch(new Request(ORIGIN + at, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" }), env, { waitUntil: (p) => late.push(Promise.resolve(p).catch(() => {})) });
    const text = await answer.text();
    await Promise.all(late);
    return { status: answer.status, to: answer.headers.get("Location"), text, json: () => JSON.parse(text) };
  };
}
{
  const { D1, db } = labD1(), before = site(await workerOf(null), D1), after = site(await workerOf(later.files), D1), address = "/lab/a-made-up-course/";
  const told = [], fell = console.error; console.error = (...words) => told.push(words.join(" "));
  same([(await before(address)).status, (await after("/lab/a-course-nobody-wrote/")).status], [404, 404], "an address without a course is not found");
  const page = await after(address), ld = JSON.parse(/<script[^>]*id="courseStructuredData"[^>]*>([\s\S]*?)<\/script>/.exec(page.text)[1]);
  same(page.status, 200, "the Worker serves the new course's page");
  ok(page.text.includes("<title>A Made-Up Course &amp; Its Mean — Econometrics Lab</title>") && page.text.includes(`<link rel="canonical" href="${ORIGIN}${address}"`), "under its own title and address");
  ok(page.text.includes("/assets/data/courses/madeup/manifest.json") && page.text.includes("/assets/data/courses/madeup/madeup-mean.json"), "with its first module on the way");
  ok(page.text.includes("1 · The mean") && page.text.includes("How far a mean may be off, and why more days help slowly.") && page.text.includes('href="/lab/ordinary-least-squares/"'), "its modules and the other courses in words");
  same([ld["@graph"][0].name, ld["@graph"][0].educationalLevel, ld["@graph"][1].itemListElement[2].item], ["A Made-Up Course & Its Mean", "Beginner", ORIGIN + address], "and what a search engine reads");
  const old = await after("/lab/course?m=madeup"), slash = await after(address.slice(0, -1));
  same([old.status, new URL(old.to, ORIGIN).pathname, slash.status, new URL(slash.to, ORIGIN).pathname], [308, address, 308, address], "its short forms lead there");
  ok((await after("/lab/ordinary-least-squares/")).text.includes("A module that came later"), "a module that came later stands on the old course's page");

  const say = (send, courseId, stageId) => send("/api/v2/progress", { method: "PUT", signed: true, body: { courseId, stageId, complete: true } });
  db.exec(`INSERT INTO users (id, email, name, created_at, signed_in_at) VALUES ('${OWNER}', 't@example.com', 'T', 1790380000000, 1790380000000)`);
  for (const id of ["ols-line-01", "ols-line-04", "ols-assumptions-05"]) same((await say(before, "ols", id)).status, 200, `the old Worker takes ${id}`);
  same((await say(before, "madeup", "madeup-mean-idea")).status, 400, "and knows no lesson of the new course");
  const boot = async (send) => { const got = (await send("/api/v2/bootstrap", { signed: true })).json(); for (const course of Object.values(got.stableProgress)) course.done.sort(); return [got.progress, got.stableProgress, got.stats.points]; };
  const was = await boot(before);
  same(was, [{ ols: { done: [0, 3, 19] } }, { ols: { done: ["ols-assumptions-05", "ols-line-01", "ols-line-04"] } }, 40], "an old learner has three lessons and forty points");
  same(await boot(after), was, "and has them still when the academy has grown");
  same((await say(after, "madeup", "madeup-mean-idea")).status, 200, "the new Worker takes a lesson of the new course");
  same((await say(after, "ols", "ols-appended-truth")).status, 200, "and one of the appended module");
  const last = JSON.parse(later.files.get("assets/data/courses/ols/manifest.json")).totalStages - 1;
  same(await boot(after), [{ ols: { done: [0, 3, 19, last] }, madeup: { done: [0] } }, { ols: { done: ["ols-appended-truth", "ols-assumptions-05", "ols-line-01", "ols-line-04"] }, madeup: { done: ["madeup-mean-idea"] } }, 55], "and pays for both on top of what was there");
  console.error = fell;
  clean(told, "nothing failed on the way");
}
{
  const learner = (files, values) => {
    const kept = new Map(Object.entries(values)), events = { addEventListener() {}, dispatchEvent() { return true; } };
    const node = () => ({ className: "", textContent: "", classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, append() {}, appendChild() {} });
    const window = { ...events }, box = { window, document: { ...events, body: node(), createElement: node, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null }, localStorage: { getItem: (key) => (kept.has(key) ? kept.get(key) : null), setItem: (key, value) => { kept.set(key, String(value)); }, removeItem: (key) => { kept.delete(key); } }, Event: class { constructor(type) { this.type = type; } }, CustomEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } }, setTimeout, clearTimeout, console };
    window.document = box.document; vm.createContext(box);
    for (const name of ["course-catalog", "skill-catalog", "stage-catalog", "mastery", "skill-mastery", "storage", "gamify"]) vm.runInContext(files.get(`assets/js/${name}.js`) ?? read(`assets/js/${name}.js`), box);
    return { storage: window.IEWTStorage, points: () => window.Gamify.get().points, kept };
  };
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const first = learner(today.files, {});
  first.storage.setProgress({ ols: { done: [0, 3, 19] }, gmm: { done: [32] } });
  const had = [plain(first.storage.progress()), first.points()], next = learner(later.files, Object.fromEntries(first.kept));
  ok(had[1] > 0, "a reader has points before the academy grows");
  same([plain(next.storage.progress()), next.points()], had, "what a browser holds is read the same after it has grown");
  next.storage.setProgress({ ...plain(next.storage.progress()), madeup: { done: [0, 11, 12] } });
  same(plain(next.storage.progress()).madeup, { done: [0, 11] }, "a lesson of the new course is kept, and one that does not exist is not");
  same(next.points(), had[1] + 5 + 15, "and paid");
}

const RATES = {
  "01-madeup-mean.md": [
    ["hint: The mean is `y.mean()`.", "hint: The mean is `y.mean()`, and it falls by 84 %."], ["success: A mean of 25 with an error of 21 has hardly been measured.", "success: An error of 84 % of the mean: it has hardly been measured."],
    ["What happens to $\\bar y$?", "The sum falls by 80 %. What happens to $\\bar y$?"], ["It falls to 5. ::", "It falls by 80 %. ::"], ["The median was 4.5 before and after.", "The median moves by 0 per cent, before and after."], ["hint: How much does the sum change?", "hint: The sum falls by 80 %, and the mean?"],
  ],
  "skills.md": [
    ["What do you report first?", "One day brought 88 % of them. What do you report first?"], ["The mean is hardly measured at all. ::", "The error is 84 % of the mean. ::"], ["One standard error is nearly as large as the mean.", "One standard error is 84 % of the mean."],
    ["hint: Divide the first number by the second.", "hint: Is an error of 84 % small?"], ["far from convincing.", "far from the 10 % that would convince."],
  ],
};
const PARTED = /\d (?:%|per cent)(?![\p{L}\p{N}])/u, BOUND = /\d\u00a0(?:%|per cent)(?![\p{L}\p{N}])/gu, SHOWN = new Set(["title", "prompt", "lead", "choices", "why", "hint", "hints", "explain", "success", "left", "right", "steps", "pairs", "items", "stages", "modules", "module"]);
const shown = (value) => (typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(shown) : value && typeof value === "object" ? Object.entries(value).flatMap(([key, own]) => (SHOWN.has(key) ? shown(own) : [])) : []);
const textsOf = (files) => [...files].filter(([file]) => /^assets\/data\/(?:courses\/[^/]+|(?:review|challenge)-bank(?:\/[^/]+)?)\.json$/.test(file)).flatMap(([file, text]) => shown(JSON.parse(text)).map((words) => [file, words]));
const parted = (files) => textsOf(files).filter(([, words]) => PARTED.test(words)).map(([file, words]) => `${path.basename(file)}: ${words.slice(0, 80)}`);
function bound(press) {
  const { dir, files } = madeUp(), next = { ...files }, wrong = [];
  for (const [name, edits] of Object.entries(RATES)) for (const [from, to] of edits) { const file = path.join(dir, name), text = next[file].replace(from, () => to); if (text === next[file]) wrong.push(`the edit does not apply: ${from}`); next[file] = text; }
  const { course, problems } = press.readCourse(next, dir), own = [];
  course.maths = press.loadMaths(path.join(dir, "maths.json"));
  if (problems.length) wrong.push(problems[0].text);
  const made = press.build({ ...sources, courses: [...sources.courses, course] }).files;
  for (const [, words] of textsOf(made)) own.push(...(words.match(BOUND) || []));
  if (own.length < 11) wrong.push(`${own.length} numbers hold their sign`);
  return [...wrong, ...parted(made)];
}
clean(parted(today.files), "a number and its per cent sign stand on one line in every title, question, choice, reason, hint and answer of the academy");
clean(bound(P), "and where a lesson has its first one: in a choice, a reason, a hint, a word of praise and the questions of a skill");

const PINS = [
  ["an old lesson that is gone", "ols", "01-ols-line.md", /=== truefalse \| ols-line-05 [\s\S]*$/, "", /ols-line-05 is gone/],
  ["two old lessons that changed places", "ols", "01-ols-line.md", /(=== quiz \| ols-line-04 [\s\S]*?)(=== truefalse \| ols-line-05 [\s\S]*)$/, "$2\n$1", /ols-line-05 was lesson 5 of its course and is 4 now/],
  ["a new lesson between old ones", "ols", "01-ols-line.md", /(?==== truefalse \| ols-line-05 )/, "=== truefalse | ols-line-new | New\nskills: ols.least-squares-geometry\nminutes: 2\n\nIt fits.\n\nanswer: true\nhint: Does it?\nexplain: It does.\n\n", /ols-line-new is new and stands in ols-line/],
  ["an old lesson of another type", "ols", "01-ols-line.md", /=== quiz \| ols-line-04 /, "=== multi | ols-line-04 ", /ols-line-04 is a quiz and stays one/],
  ["other points for an old lesson", "ols", "01-ols-line.md", /(=== quiz \| ols-line-04 [^\n]*\n)/, "$1points: 30\n", /ols-line-04 pays 15 points/],
  ["an old name that is gone", "foundations", "04-asymptotics.md", /variant: [^\n]*\n/, "", /variant: foundations-asymptotics-\S+ stays/],
];
function pins(press) {
  const wrong = [];
  for (const [what, id, name, from, to, says] of PINS) {
    const dir = path.join(ROOT, "courses", id), files = folder(dir), file = path.join(dir, name), next = files[file].replace(from, to);
    if (next === files[file]) { wrong.push(`${what}: the edit does not apply`); continue; }
    const got = press.pinned(press.readCourse({ ...files, [file]: next }, dir).course);
    if (!got.some((p) => says.test(p.text))) wrong.push(`${what}: ${got.map((p) => p.text).join(" / ") || "nobody noticed"}`);
  }
  const still = COURSES.flatMap((course) => stagesOf(course).filter((stage) => press.isMoved(course.id, stage)).map((stage) => [course, stage]))[0];
  if (still) {
    const [course, stage] = still, files = folder(course.dir), next = files[stage.file].replace(new RegExp(`(=== \\w+ \\| ${stage.id} [\\s\\S]*?minutes: )\\d+`), "$183"), got = press.pinned(press.readCourse({ ...files, [stage.file]: next }, course.dir).course);
    if (!got.some((p) => /still has its old words, so its skills, minutes and level stay/.test(p.text))) wrong.push(`other minutes under the old words of ${stage.id}: ${got.map((p) => p.text).join(" / ") || "nobody noticed"}`);
  }
  return wrong;
}
clean(pins(P), "an old lesson cannot go, move, change its type, its points or its name, and nothing new stands between the old");

{
  const dir = scratch("refs"), text = readFileSync(path.join(FIXTURES, "madeup/refs.md"), "utf8").trim();
  const known = { "10.1093/biomet/6.1.1": { title: "THE PROBABLE ERROR OF A MEAN", publication_year: 1908, authorships: [{ author: { display_name: "Student" } }] } };
  const asked = [], ask = async (url) => { asked.push(url); const work = known[decodeURIComponent(/doi:([^?]+)/.exec(url)[1])]; return work === "down" ? { ok: false, status: 503 } : work ? { ok: true, status: 200, json: async () => work } : { ok: false, status: 404 }; };
  const look = async (row) => { const { refs } = P.readRefs(row, "refs.md"); return P.checkRefs({ dir, refs, refsFile: "refs.md" }, { ask, all: true }); };
  const good = await look(text);
  same(good.problems, [], "a work that exists under its title and year is found");
  ok(/^https:\/\/api\.openalex\.org\/works\/doi:10\.1093%2Fbiomet%2F6\.1\.1\?select=/.test(asked[0]) && !/mailto|key|@/.test(asked[0]), "the question names the work and nobody else");
  same(P.unseen({ refs: P.readRefs(text, "refs.md").refs }, P.loadProof(dir)), [], "and it is remembered");
  same(P.unseen({ refs: P.readRefs(text.replace("Probable", "Possible"), "refs.md").refs }, P.loadProof(dir)).length, 1, "until its row changes");
  for (const [what, row, says] of [
    ["another work's DOI", text.replace("The Probable Error of a Mean", "Weak Instruments in Practice"), /is "THE PROBABLE ERROR OF A MEAN" \(1908\)/],
    ["a year two away", text.replace("1908 | The", "1910 | The"), /OpenAlex says 1908, refs\.md 1910/],
    ["a DOI nobody gave", text.replace("6.1.1", "6.1.9"), /knows no work with the DOI/],
  ]) { const got = await look(row); same([got.problems.length, got.problems[0]?.line, says.test(got.problems[0]?.text)], [1, 1, true], `${what} is refused`); }
  known["10.1093/biomet/6.1.1"] = { ...known["10.1093/biomet/6.1.1"], is_retracted: true };
  ok(/retracted/.test((await look(text)).problems[0].text), "a retracted work is refused");
}
{
  const at = path.join(scratch("check"), "madeup"), run = (...args) => { const got = spawnSync(process.execPath, [path.join(ROOT, "scripts/lab/check.mjs"), at, ...args], { encoding: "utf8", env: { ...process.env, LAB_PYTHON: "" } }); return { status: got.status, out: got.stdout + got.stderr }; };
  cpSync(path.join(FIXTURES, "madeup"), at, { recursive: true });
  const kept = readFileSync(path.join(at, "maths.json"), "utf8"), right = run();
  same([right.status, /nothing to repair: 2 modules, 12 stages, 43 formulas/.test(right.out)], [0, true], `check.mjs is silent about a course that is right: ${right.out}`);
  same(readFileSync(path.join(at, "maths.json"), "utf8"), kept, "and leaves its formulas as they were");
  ok(/no python here|LAB_PYTHON/.test(run("--run", "--all").out), "without the lab's Python it says what is missing and where it is looked for");
  const file = path.join(at, "01-madeup-mean.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("On none.", "We find none!"));
  const wrong = run("madeup-mean");
  same([wrong.status, /01-madeup-mean\.md:16: "We": the reader is you/.test(wrong.out), /01-madeup-mean\.md:16: no exclamation marks/.test(wrong.out), /2 to repair: 1 modules, 5 stages/.test(wrong.out)], [1, true, true, true], `and names file, line and reason when it is not: ${wrong.out}`);
}

function mended(press) {
  const wrong = [], dir = scratch("torn"), at = path.join(dir, "madeup"), whole = (name) => readFileSync(path.join(FIXTURES, "madeup", name), "utf8");
  cpSync(path.join(FIXTURES, "madeup"), at, { recursive: true });
  const tear = (name, sides) => {
    const files = sides.map((text, i) => { const file = path.join(dir, `${name}.${i}`); writeFileSync(file, text); return file; });
    const got = spawnSync("git", ["merge-file", "-p", ...files], { encoding: "utf8" }).stdout;
    if (!/^<{7} /m.test(got)) wrong.push(`the merge of ${name} did not tear`);
    writeFileSync(path.join(at, name), got);
  };
  const { course } = press.readCourse(folder(at), at), stages = course.modules.flatMap((module) => module.stages);
  const maths = whole("maths.json"), lines = maths.split("\n"), k = lines.findIndex((row) => row.startsWith('"i:')) + 2, without = (...gone) => lines.filter((_, i) => !gone.includes(i)).join("\n");
  tear("maths.json", [without(k), without(k, k + 1), without(k + 1)]);
  if (press.writeMaths(press.loadMaths(path.join(at, "maths.json"))) !== maths) wrong.push("a torn maths.json does not hold the formulas of both sides");
  const letter = lines.find((row) => row.startsWith('"mN-') && lines.filter((other) => other.includes(`#${row.split('"')[1]}\\"`)).length === 1).split('"')[1], poor = press.readMaths(lines.filter((row) => !row.startsWith(`"${letter}":`)).join("\n").replace(/,\n\}/, "\n}"));
  const full = press.readMaths(maths), gone = Object.keys(full.formulas).filter((key) => !Object.hasOwn(poor.formulas, key));
  if (poor.lost !== 1 || gone.length !== 1 || !full.formulas[gone[0]].svg.includes(`#${letter}"`)) wrong.push(`a formula whose letter ${letter} a merge took is still held as drawn`);
  if (full.lost) wrong.push("a whole maths.json has lost letters");
  const proof = whole("proof.json"), now = /"madeup-mean-code":\{"h":"(\w+)"/.exec(proof)[1], other = (h) => proof.replace(now, h);
  for (const sides of [[proof, other("0".repeat(20)), other("1".repeat(20))], [other("1".repeat(20)), other("0".repeat(20)), proof]]) {
    tear("proof.json", sides);
    if (!press.mend(at, stages) || readFileSync(path.join(at, "proof.json"), "utf8") !== proof) wrong.push("a torn proof.json does not keep the run of the code that stands");
  }
  if (press.mend(at, stages)) wrong.push("a whole proof.json is mended");
  return wrong;
}
clean(mended(P), "two branches that each add a formula or a run are put together by the next check");

function tells(press) {
  const asked = (n, place, words) => Array.from({ length: n }, (_, i) => ({ file: "a.md", choices: [0, 1, 2, 3].map((k) => ({ n: 10 * i + k, right: k === place(i), c: [{ t: "text", v: Array(k === place(i) ? words : 4).fill("w").join(" ") }] })) }));
  const said = (stages) => { const { notes, advice } = press.giveaways(stages); return [notes.map((note) => /(\d+ of \d+)/.exec(note)[1]), advice.map((row) => row.line)]; };
  const wrong = [], hold = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${what}: ${JSON.stringify(got)}`); };
  hold(said(asked(12, () => 1, 9)), [["12 of 12", "12 of 12"], [1, 11, 21, 31, 41]], "twelve questions whose right answer is long and stands second");
  hold(said(asked(12, (i) => i % 4, 4)), [[], []], "twelve that give nothing away");
  hold(said(asked(12, (i) => i % 4, 5)), [["12 of 12"], []], "one word longer each time");
  hold(said(asked(7, () => 1, 9)), [[], []], "seven are too few to count");
  return wrong;
}
clean(tells(P), "a course whose right answers are the longest, or stand in one place, is told so");

const QUOTED = [
  ["She said \"converged\". It's (\"nearly\") done.", "She said \u201cconverged\u201d. It\u2019s (\u201cnearly\u201d) done."], ["the firms' errors, A's shops, Hedges' g", "the firms\u2019 errors, A\u2019s shops, Hedges\u2019 g"], ["they can't, you're, we'll", "they can\u2019t, you\u2019re, we\u2019ll"],
  ["call it 'the bell' or '1' in the '90s", "call it \u2018the bell\u2019 or \u20181\u2019 in the \u201990s"], ["X'X and z'u and y' stay", "X'X and z'u and y' stay"], ["groupby('entity') stays", "groupby('entity') stays"], ["D'Amour wrote", "D\u2019Amour wrote"], ["\"*slanted* words\" and **\"bold\"**", "\u201cslanted words\u201d and \u201cbold\u201d"],
  ["\"$x$ moves\", $x$'s place, `C('a')`'s \"b\"", "\u201cx moves\u201d, x\u2019s place, C('a')\u2019s \u201cb\u201d"],
];
const quotes = (press) => QUOTED.flatMap(([was, now]) => { const got = press.plain(press.readInline([{ s: was, n: 1 }], (n, text) => { throw new Error(text); })); return got === now ? [] : [`${was}: ${got}`]; });
clean(quotes(P), "typed quotes and apostrophes are set as a printer sets them, and primes and code stay as typed");

const HEARD = [
  ["\\Delta y_t", "normal triangle y sub t", "cap Delta y sub t"], ["\\hat\\Omega", "ohms hat", "cap Omega hat"], ["\\norm{x}", "the metric of x", "the norm of x"], ["P_{im}", "cap P sub imaginary", "cap P sub i m"],
  ["\\theta^*", "theta raised to the asterisk power", "theta star"], ["\\hat\\beta_*", "beta hat sub asterisk", "beta hat sub star"], ["\\partial f/\\partial x", "partial differential f of slash partial differential x", "partial f divided by partial x"], ["\\lambda, \\qquad \\Lambda", "lamda, empty normal cap Lamda", "lambda, cap Lambda"],
  ["H = G'WG", "H equals G prime cap W G", "cap H equals cap G prime cap W cap G"], ["F(q) - f(q)", "F of q minus f of q", "cap F of q minus f of q"], ["G'G", "G prime of G", "cap G prime cap G"], ["F'(x)", "F prime of x", "cap F prime of x"], ["\\beta_{FE}", "beta sub F of cap E", "beta sub cap F cap E"],
  ["95\\% \\text{ of } x", "95 divided by of x", "95 percent of x"], ["5\\% / 2", "5 percent divided by 2", "5 percent divided by 2"], ["\\$5", "normal dollars 5", "dollars 5"],
  ["\\chi^2(m - k)", "chi squared times open paren m minus k close paren", "chi squared of open paren m minus k close paren"], ["y &= a \\\\ &\\quad + b \\\\ &\\quad - c", "3 lines Line 1: y equals a Line 2: positive b Line 3: negative c", "3 lines. Line 1: y equals a. Line 2: plus b. Line 3: minus c"],
  ["\\text{the late wave's effect}", "the late wave prime s effect", "the late wave's effect"], ["X's", "cap X prime s", "cap X prime s"], ["\\emptyset", "the empty set", "the empty set"],
];
const spokenRight = (press) => HEARD.filter(([tex, was, now]) => press.spoken(tex, was) !== now || press.spoken(tex, now) !== now).map(([tex, was]) => `${tex}: "${was}" is said "${press.spoken(tex, was)}"`);
clean(spokenRight(P), "what the speech engine says of a letter becomes what a teacher says");
same([P.drawable("5\\% + \\text{5\\% of R\\&D, \\$2}"), P.drawable("\\textit{a\\_b}")], ["5\\% + \\text{5% of R&D, \\$2}", "\\textit{a_b}"], "a sign that TeX wants behind a backslash is drawn without it in the words of a formula, where the setter would print the backslash");

const PROOFS = [
  ["another number in a check block", "assert abs(y.mean() - 20) < 3 * se", "assert abs(y.mean() - 20) < 2 * se", "madeup-mean-code"], ["another seed", "default_rng(4)", "default_rng(5)", "madeup-mean-code"], ["another reach of a dial", "5 to 95 by 5", "5 to 90 by 5", "madeup-mean-dial"],
  ["another test", "atol=1e-3", "atol=1e-2", "madeup-mean-challenge"], ["another solution", "se = y.std(ddof=1) / np.sqrt(len(y))\n```\n\nhint", "se = y.std(ddof=1) / len(y) ** 0.5\n```\n\nhint", "madeup-mean-challenge"],
];
function proofs(press) {
  const { dir, files } = madeUp(), wrong = [], file = path.join(dir, "01-madeup-mean.md"), open = (all) => press.stale(dir, press.readCourse(all, dir).course.modules.flatMap((m) => m.stages)).map((stage) => stage.id);
  if (open(files).length) wrong.push(`nothing changed and ${open(files)} is not proved`);
  for (const [what, a, b, id] of PROOFS) { const next = files[file].replace(a, () => b), got = next === files[file] ? ["the edit does not apply"] : open({ ...files, [file]: next }); if (got.join() !== id) wrong.push(`${what}: ${got.join() || "nobody noticed"}`); }
  return wrong;
}
clean(proofs(P), "a proof goes stale with the code, the test, the check or the dial it proves, and with nothing else");
const grows = async (press) => { try { return await appending(today, await written(press, grown(press, sources))); } catch (error) { return [error.message]; } };
const parts = (press) => { const got = press.build({ ...grown(press, sources), bankCap: 2000 }).files, a = readBank("challenge", (file) => got.get(file)), b = readBank("challenge", (file) => later.files.get(file)); return JSON.stringify(a.items) === JSON.stringify(b.items) ? [] : ["the parts of a split bank do not hold the whole"]; };
const apart = (press) => { const from = grown(press, sources); return carried(press, press.build(from), from); };
const equal = async (press) => { let got; try { got = (await written(press, grown(press, sources))).files; } catch (error) { return [error.message]; } return [...later.files].filter(([file, text]) => got.get(file) !== text).map(([file]) => file); };
const capped = (press) => { try { press.build({ ...sources, cap: 2000 }); return ["a module above its cap is let through"]; } catch { return []; } };
const looked = async (press) => {
  const wrong = [], work = { title: "The Probable Error of a Mean", publication_year: 1908, authorships: [] }, ref = press.readRefs(readFileSync(path.join(FIXTURES, "madeup/refs.md"), "utf8"), "refs.md").refs[0];
  if (press.judgeRef(ref, work).wrong.length) wrong.push("the right work is refused");
  if (press.judgeRef(ref, { ...work, title: "The probable error of a mean1" }).note.length) wrong.push("the mark of a footnote behind a title makes it another title");
  if (!press.judgeRef(ref, { ...work, title: "Weak Instruments in Practice" }).wrong.length) wrong.push("another title is let through");
  if (!press.judgeRef(ref, { ...work, publication_year: 1931 }).wrong.length) wrong.push("another year is let through");
  return wrong;
};
const WIDE = { m: 25, d: 21, i: 19 };
function widths(press) {
  const maths = { formulas: Object.fromEntries(Object.entries(WIDE).map(([k, w]) => [press.mathsKey(k, false), { w }])) }, wrong = [];
  const got = (tex) => { const { problems, advice } = press.formulaWidths({ file: "a.md", n: 1, body: [{ t: "p", c: [{ t: "m", tex, n: 7 }] }] }, maths, press.mathsKey); return [problems.map((p) => p.line), advice.map((p) => p.line)]; };
  for (const [tex, want] of [["m", [[], [7]]], ["d", [[], [7]]], ["i", [[], []]]]) if (JSON.stringify(got(tex)) !== JSON.stringify(want)) wrong.push(`a formula of ${WIDE[tex]} em in a line of text: ${JSON.stringify(got(tex))}`);
  maths.formulas[press.mathsKey("m", false)].w = 30;
  if (got("m")[0].length !== 1) wrong.push("a formula of 30 em in a line of text is let through");
  return wrong;
}
clean(widths(P), "a formula in a line of text is as wide as a phone can print, or it is said");

const fine = { ok: true, ms: 10, out: "mean 25", figs: [], slip: "" }, late = { ok: false, late: true, error: "it ran longer than 40 s", out: "", figs: [], ms: 40000 }, drawn = (n) => Array.from({ length: n }, () => "{}");
const DIAL = { id: "a", file: "a.md", type: "interactive", params: [{ name: "a", min: 0, max: 1, step: 0.1, value: 0.5, n: 1 }, { name: "b", min: 0, max: 2, step: 1, value: 1, n: 2 }], template: { v: "print(1/({{a}} + {{b}}))", n: 3 }, checks: [] };
const CODE = { id: "a", file: "a.md", type: "code", params: [], code: { v: "print(1)", n: 3 }, checks: [] }, TASK = { id: "a", file: "a.md", type: "codechallenge", params: [], starter: { v: "k = 0", n: 1 }, tests: { v: "assert k", n: 5 }, solution: { v: "k = 1", n: 9 }, checks: [] };
const RUNS = [
  ["a block that prints one line", CODE, () => fine, null, null],
  ["a block that never ends", CODE, () => late, /the code stops: it ran longer than 40 s/, null],
  ["a megabyte of lines", CODE, () => ({ ...fine, out: "forty characters that say very little here\n".repeat(25000).trim() }), /prints 25,000 lines and 1,\d\d\d,\d\d\d characters: 60 lines/, null],
  ["sixty lines", CODE, () => ({ ...fine, out: Array(60).fill("a line").join("\n") }), null, null],
  ["two figures", CODE, () => ({ ...fine, figs: drawn(2) }), /draws 2 figures: one is the most/, null],
  ["a package the lab does not have", CODE, () => ({ ...fine, ok: false, error: "Traceback\nModuleNotFoundError: No module named 'sklearn'\nThe module is not included.\nSee https://pyodide.org for more details." }), /the lab has no package sklearn/, null],
  ["a warning in the print", CODE, () => ({ ...fine, out: "<exec>:3: RuntimeWarning: invalid value\nratio nan" }), null, /Python warns the reader: RuntimeWarning: invalid value/],
  ["a figure of a megabyte", CODE, () => ({ ...fine, figs: ["x".repeat(1024 * 1024)] }), null, /the figure weighs 1,024 KB/],
  ["a dial that fails only at one end", DIAL, (code) => (/1\/\(0.5 \+ 2\)/.test(code) ? { ...fine, ok: false, error: "ValueError: too far" } : fine), /the code stops with b at the right end \(2\): ValueError: too far/, null],
  ["a dial that fails only in a corner", DIAL, (code) => (/1\/\(0 \+ 0\)/.test(code) ? { ...fine, ok: false, error: "ZeroDivisionError: division by zero" } : fine), /the code stops with a at 0 and b at 0: ZeroDivisionError/, null],
  ["a dial that draws twice at one end", DIAL, (code) => (/1\/\(1 \+ 1\)/.test(code) ? { ...fine, figs: drawn(2) } : fine), /draws 2 figures with a at the right end \(1\): one is the most/, null],
  ["a dial that falls silent at one end", DIAL, (code) => (/1\/\(0 \+ 1\)/.test(code) ? { ...fine, out: "" } : fine), /prints nothing and draws nothing with a at the left end \(0\)/, null],
  ["a task that is right", TASK, (code) => (/k = 1/.test(code) ? fine : { ...fine, ok: false, error: "AssertionError: k" }), null, null],
  ["a starter that never ends", TASK, (code) => (/k = 1/.test(code) ? fine : late), /the starter never comes to an end/, null],
  ["a solution with two figures", TASK, (code) => (/k = 1/.test(code) ? { ...fine, figs: drawn(2) } : { ...fine, ok: false, error: "AssertionError: k" }), /draws 2 figures in the solution/, null],
];
async function runner(press) {
  const wrong = [];
  for (const [what, stage, answer, says, tells] of RUNS) {
    const said = [], told = [], py = { run: async (space, code) => answer(code), drop: async () => {} }, { entry } = await press.proveStage(py, stage, (own, n, text) => said.push(text), (text) => told.push(text));
    if (says ? !(said.length === 1 && says.test(said[0]) && entry.bad) : said.length || entry.bad) wrong.push(`${what}: ${said.join(" / ") || "nobody noticed"}`);
    if (tells ? !told.some((text) => tells.test(text)) : told.length) wrong.push(`${what}: ${told.join(" / ") || "nobody was told"}`);
  }
  return wrong;
}
clean(await runner(P), "a block is refused when it never ends, prints without end, draws twice or fails at any end of a dial, and the reader's own Python says so");

function swapped(press) {
  const root = scratch("swapped"), at = path.join(root, "ols"), file = path.join(at, "01-ols-line.md");
  cpSync(path.join(ROOT, "courses/ols"), at, { recursive: true });
  const [head, one, two, ...rest] = readFileSync(file, "utf8").split("\n=== ");
  if (press.loadCourse("ols", root).problems.length) return ["the course as it stands is refused"];
  writeFileSync(file, [head, two, one, ...rest].join("\n=== "));
  return press.loadCourse("ols", root).problems.filter((p) => /was lesson \d+ of its course and is \d+ now/.test(p.text)).length === 2 ? [] : ["the generator writes two old lessons in each other's place"];
}
clean(swapped(P), "the generator itself refuses an old lesson that changed its place");

{
  const bare = scratch("bare"), at = path.join(bare, "madeup"), tool = path.join(bare, "scripts/lab");
  cpSync(path.join(ROOT, "scripts/lab"), tool, { recursive: true, filter: (file) => !/[\\/]typeset$/.test(file) });
  for (const name of ["courses", "assets", "lab", "shared", "sitemap.xml", "scripts/build-lab-home.mjs", "scripts/build-site-lists.mjs"]) symlinkSync(path.join(ROOT, name), path.join(bare, name));
  cpSync(path.join(FIXTURES, "madeup"), at, { recursive: true });
  const run = (...args) => { const got = spawnSync(process.execPath, [path.join(tool, "check.mjs"), at, ...args], { encoding: "utf8", env: { ...process.env, LAB_PYTHON: "" } }); return { status: got.status, out: got.stdout + got.stderr }; };
  const none = run("--run", "--all");
  same([none.status, /python blocks were to run and none did: LAB_PYTHON is not set/.test(none.out)], [1, true], `asked to run and without a Python, the check fails and says so: ${none.out}`);
  const file = path.join(at, "01-madeup-mean.md"), kept = readFileSync(path.join(at, "maths.json"), "utf8");
  writeFileSync(file, readFileSync(file, "utf8").replace("On none.", "On none of $k_{77}$."));
  const poor = run();
  same([poor.status, /1 formulas are not set yet, and this machine has no typesetter: npm ci --prefix/.test(poor.out), /\n\s+at /.test(poor.out)], [1, true, false], `without the typesetter a new formula is named with its cure and nothing falls over: ${poor.out}`);
  writeFileSync(path.join(at, "maths.json"), kept.replace(/"by":"[^"]*"/, '"by":"an older press"'));
  const older = readFileSync(path.join(at, "maths.json"), "utf8");
  run();
  same(readFileSync(path.join(at, "maths.json"), "utf8"), older, "and formulas that cannot be set again are left as they stand");
}
const PLANTED = [
  ["a per cent sign swallows a formula", "markdown.mjs", [["if (comment(s) >= 0) say(lines[k].n, PERCENT);", ""]], (q) => table(q, ["a per cent sign in a displayed formula"])],
  ["a link without its slash is printed", "markdown.mjs", [[" || (/^[a-z][\\w.-]{3,}$/i.test(link[1]) && /\\p{L}{3}/u.test(inner))", ""]], (q) => table(q, ["a link to a bare name"])],
  ["a choice may stand twice", "source.mjs", [["    apart(stage.choices, say);\n", ""]], (q) => table(q, ["one choice twice"])],
  ["a capital is not understood", "source.mjs", [["say(row.n, `${m[1]}: is written in small letters, ${name}:`);", ""]], (q) => table(q, ["a setting with a capital", "a hint with a capital"])],
  ["the letters F, G and H are said small", "spoken.mjs", [["/(?<!\\bcap )\\b([FGH])\\b(?!['’-])/g", "/(?<!\\bcap )\\b([Q])\\b(?!['’-])/g"]], spokenRight],
  ["a wide formula in a line of text", "rules.mjs", [["least: 12", "least: 1"]], widths],
  ["a megabyte is proved", "prove.mjs", [["LETTERS = 6000", "LETTERS = 6e9"], ["LINES = 60", "LINES = 6e9"]], runner],
  ["the corners of two dials are not tried", "prove.mjs", [["if (stage.params.length > 1) {", "if (false) {"]], runner],
  ["the other ends of a dial are not looked at", "prove.mjs", [['else { drawn(r, stage.template.n, entry.at ? ` ${said}` : "");', 'else { if (!entry.at) drawn(r, stage.template.n, "");']], runner],
  ["a starter may run for ever", "prove.mjs", [["else if (first.late) bad(", "else if (false) bad("]], runner],
  ["the last line of Python's error is taken for its reason", "prove.mjs", [["said = rows.filter((row) => /^[\\w.]*(?:Error|Exception|Interrupt|Exit|Warning)\\b/.test(row)).pop() || rows.pop()", "said = rows.pop()"]], runner],
  ["the generator does not look at the old places", "load.mjs", [["  problems.push(...pinned(course));\n", ""]], swapped],
  ["two right answers pass", "source.mjs", [['if (type === "quiz" && right !== 1)', 'if (type === "quiz" && right < 1)']], (q) => table(q, ["two right answers in a quiz"])],
  ["one id twice in a course passes", "source.mjs", [["if (ids.has(stage.id) && ids.get(stage.id).file !== stage.file) problems.push(", "if (false) problems.push("]], (q) => table(q, ["one id for two lessons of a course"])],
  ["an unknown key is glued to the line above", "source.mjs", [["const keyOf = (row) => KEY.exec(row.s);", "const keyOf = (row) => { const m = KEY.exec(row.s); return m && ALL_KEYS.has(m[1]) ? m : null; };"]], (q) => table(q, ["a key nobody knows"])],
  ["a work nobody cites or lists passes", "source.mjs", [["for (const [key, at] of cited) if (!defined.has(key))", "for (const [key, at] of cited) if (false)"]], (q) => table(q, ["a work cited and not listed"])],
  ["a check block is shown to the reader", "source.mjs", [['const shown = blocks.filter((b) => !(b.t === "pre" && b.lang === "python" && b.role === "check"));', "const shown = blocks;"]], equal],
  ["a short row of a table passes", "markdown.mjs", [["if (own.length !== head.length) say(", "if (own.length > head.length) say("]], (q) => table(q, ["a table with a short row"])],
  ["the reason of a mistake is one line off", "source.mjs", [["map((s, i) => ({ s, n: i + 1 }))", "map((s, i) => ({ s, n: i }))"]], (q) => table(q, ["raw HTML"])],
  ["angle brackets are not escaped", "compose.mjs", [['.replace(/[&<>"]/g', '.replace(/[&"]/g']], composed],
  ["a link to a course that does not stand is a link", "compose.mjs", [["      if (!to) return render(node.c);\n", ""]], composed],
  ["a formula nobody set leaves a hole", "compose.mjs", [["if (!made) throw new ComposeError(`the formula ${tex} is not in maths.json: run node scripts/lab/check.mjs on this course`);", 'if (!made) return "";']], composed],
  ["a per cent sign parts from its number in a choice", "compose.mjs", [["export const plain = (value) => typo(strip(", "export const plain = (value) => strip(typo("]], bound],
  ["a per cent sign parts from its number in a question", "compose.mjs", [["(%|per cent)(?![\\p{L}\\p{N}])/gu", "(%|per cent)(?=$|[\\s.,;:)])/gu"]], composed],
  ["one over two n loses its brackets", "plain-maths.mjs", [["return TOKEN.test(flat) ? flat : `(${flat})`;", "return /\\s/.test(flat) ? `(${flat})` : flat;"]], composed],
  ["a minus between two letters loses its spaces", "plain-maths.mjs", [['const BINARY = new Set([..."+−', 'const BINARY = new Set([..."+']], composed],
  ["sentences of 27 words pass", "words.mjs", [["LONGEST = 26", "LONGEST = 27"]], rules],
  ["a hyphen passes for a minus", "words.mjs", [["  if (minus) wrong.push(", "  if (false) wrong.push("]], rules],
  ["lines of 80 characters pass", "rules.mjs", [["CODE_WIDE = 76", "CODE_WIDE = 80"]], rules],
  ["a choice without a reason passes", "rules.mjs", [["if (!c.why) say(c.n,", "if (false) say(c.n,"]], rules],
  ["an old lesson may change its place", "moved.mjs", [["else if (!strangers && got.place !== row.place)", "else if (false)"]], pins],
  ["an old question may lose its name", "moved.mjs", [["if ((stage.variant || null) !== (row.variant || null))", "if (false)"]], pins],
  ["old points may change", "moved.mjs", [["!== row.points && stage.type === row.type) say(", "!== row.points && false) say("]], pins],
  ["a new course stands first", "build.mjs", [["a.card.num.localeCompare(b.card.num)", "b.card.num.localeCompare(a.card.num)"]], grows],
  ["the outlines stay at home", "build.mjs", [["if (used.size) module.glyphs =", "if (false) module.glyphs ="]], equal],
  ["a link lands one lesson late", "build.mjs", [["let at = 0; places.set(", "let at = 1; places.set("]], equal],
  ["written questions of a skill are ignored", "build.mjs", [["if (!skill.variants.length) {", "if (true) {"]], equal],
  ["a split bank forgets a course", "build.mjs", [["    for (const course of courses) files.set(`assets/data/${name}-bank/", "    for (const course of courses) files.set(`assets/data/${name}-bank/"], ["json(pack(rows.filter((row) => row.course === course)))", "json(pack(rows.filter((row) => row.course === course).slice(1)))"]], parts],
  ["no module is too heavy", "build.mjs", [["if (weight > cap) throw", "if (false) throw"]], capped],
  ["the sitemap grows at its end", "pages.mjs", [["end = from < 0 ? -1 : out.indexOf(\"</url>\", from);", "end = out.lastIndexOf(\"</url>\");"]], grows],
  ["the Lab's page is forgotten", "build.mjs", [['if (pages["lab/index.html"]) files.set("lab/index.html", labIndex(pages["lab/index.html"], { topics,', 'if (pages["lab/index.html"]) files.set("lab/index.html", labIndex(pages["lab/index.html"], { topics: topics.slice(0, 12),']], grows],
  ["a lesson leads to the star beside its own", "build.mjs", [["skillById.get(e.skillIds[0]).order)", "skillById.get(e.skillIds[0]).order + 1)"]], grows],
  ["the sentences travel in the catalogue again", "build.mjs", [["skills.map(({ practice, diagnostic, risk, ...star }) => star)", "skills"]], apart],
  ["one of the three sentences stays behind", "build.mjs", [["({ practice, diagnostic, risk, ...star })", "({ practice, diagnostic, ...star })"]], apart],
  ["the bundle takes the notes along", "build.mjs", [['"skill-catalog", "stage-catalog", "mastery"', '"skill-catalog", "skill-notes", "stage-catalog", "mastery"']], apart],
  ["every star says what its neighbour teaches", "build.mjs", [["practice: skills.map((s) => s.practice)", "practice: [...skills.slice(1), skills[0]].map((s) => s.practice)"]], apart],
  ["a check block may change unseen", "prove.mjs", [["stage.solution?.v, checks,", "stage.solution?.v,"]], proofs],
  ["the reach of a dial may change unseen", "prove.mjs", [["[name, min, max, step, value]", "[name]"]], proofs],
  ["a crossed frame passes", "maths-file.mjs", [["if (open.pop() !== m[2]) return false;", "open.pop();"]], crossed],
  ["an older file stays crossed", "maths-file.mjs", [['if (!nested(f.svg)) f.svg =', "if (false) f.svg ="]], crossed],
  ["a torn proof takes the last side", "prove.mjs", [["if (own) proof.stages[stage.id] = own;", ""]], mended],
  ["a right answer that is always the longest, unseen", "rules.mjs", [["asked.filter((q) => q.long > 0)", "asked.filter((q) => q.long > 99)"]], tells],
  ["a prime set as an apostrophe", "compose.mjs", [["(before || !open)) return \"'\";", "false) return \"'\";"]], quotes],
  ["a quotation that never closes", "compose.mjs", [["(OPENS.test(tail.at(-1) || \"\") ? \"\\u201c\" : \"\\u201d\")", "\"\\u201c\""]], quotes],
  ["a difference is a normal triangle", "spoken.mjs", [["[/\\bnormal triangle\\b/g, \"cap Delta\"], ", ""]], spokenRight],
  ["a prime in a formula is a word's", "spoken.mjs", [["tex.matchAll(/\\\\text(?:rm|bf|it)?\\{([^{}]*)\\}/g)", "[[tex, tex]]"]], spokenRight],
  ["a formula that lost a letter in a merge stays", "maths-file.mjs", [["for (const key of lost) delete maths.formulas[key];", ""]], mended],
  ["a torn maths.json keeps its outlines alone", "maths-file.mjs", [['formulas: Object.fromEntries(rows.filter(([, value]) => typeof value === "object"))', "formulas: {}"]], mended],
  ["any title will do", "refs.mjs", [['else if (same === "other") wrong.push(', 'else if (same === "never") wrong.push(']], looked],
  ["any year will do", "refs.mjs", [["Math.abs(year - ref.year) > 1 ? wrong : note", "false ? wrong : note"]], looked],
];
for (const [what, file, edits, battery] of PLANTED) {
  const found = await battery(await planted(file, edits));
  checks++;
  assert.ok(found.length > 0, `the planted build "${what}" passes everything`);
}
console.log(`✓ lab-source: ${checks} checks, ${PLANTED.length} planted wrong builds caught, ${today.report.courses} courses, ${today.report.stages} lessons, ${today.report.skills} skills, in ${Math.round(performance.now() - from)} ms`);
