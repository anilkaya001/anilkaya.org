import { existsSync } from "node:fs";
import path from "node:path";
import { mathsKey } from "./compose.mjs";
import { ROOT, courseDir, courseIds, filesOf, readText } from "./files.mjs";
import { loadMaths, saveMaths, setMissing } from "./maths-file.mjs";
import { formulaWidths, giveaways, newRules, plainRules } from "./rules.mjs";
import { eachInline, formulasOf, readCourse } from "./source.mjs";

const args = process.argv.slice(2), flags = new Set(args.filter((a) => a.startsWith("--"))), [name, only] = args.filter((a) => !a.startsWith("--"));
const known = ["--run", "--all", "--refs", "--quiet", "--help"];
if (!name || flags.has("--help") || [...flags].some((f) => !known.includes(f))) {
  console.log("node scripts/lab/check.mjs <course or folder> [module] [--run] [--all] [--refs]\n\n" +
    "  without a flag   grammar, ids, skills, formulas, words: under a second\n  --run            runs every python block that changed since proof.json (needs LAB_PYTHON)\n" +
    "  --run --all      runs all of them again\n  --refs           asks OpenAlex for the references that changed (with --all: for every one)\n\ncourses: " + courseIds().join(" "));
  process.exit(2);
}
const from = performance.now();
const dir = courseDir(name);
if (!dir) { console.error(`no course and no folder "${name}": ${courseIds().join(", ")}`); process.exit(2); }

const { course, problems } = readCourse(filesOf(dir), dir);
const notes = [];
const stages = course.modules.flatMap((module) => module.stages);
const chosen = only ? course.modules.filter((m) => m.id === only || path.basename(m.file) === only || path.basename(m.file, ".md") === only || m.id === `${course.id}-${only}`) : course.modules;
if (only && !chosen.length) { console.error(`${course.id} has no module "${only}": ${course.modules.map((m) => m.id).join(", ")}`); process.exit(2); }
const inHouse = path.dirname(dir) === path.join(ROOT, "courses");
for (const file of course.missing) (inHouse ? problems.push({ file: path.join(dir, file), line: 1, text: "this file is missing" }) : notes.push(`${file} is not in this folder yet`));
if (course.gap) (inHouse ? problems.push({ file: course.gap.file, line: 1, text: `module ${course.gap.place} without the one before it` }) : notes.push(`only ${course.modules.map((m) => m.place).join(", ")} of the modules are in this folder`));

const mine = new Set(chosen.map((m) => m.file));
const picked = chosen.flatMap((m) => m.stages);
const { isMoved, oldOf, pinned } = await import("./moved.mjs");
problems.push(...pinned(course));
const owed = [], advice = [];
for (const stage of picked) {
  problems.push(...plainRules(stage));
  if (isMoved(course.id, stage)) { owed.push(stage); continue; }
  const got = newRules(stage, oldOf(course.id, stage.id));
  problems.push(...got.problems); advice.push(...got.advice);
}
for (const skill of course.skills) for (const v of skill.variants) { problems.push(...plainRules(v)); const got = newRules(v); problems.push(...got.problems); advice.push(...got.advice); }
const poor = course.skills.filter((skill) => !skill.variants.length);
const told = giveaways([...picked.filter((stage) => !isMoved(course.id, stage)), ...(only ? [] : course.skills.flatMap((skill) => skill.variants))]);
advice.push(...told.advice); notes.push(...told.notes);

const mathsFile = path.join(dir, "maths.json"), maths = loadMaths(mathsFile);
if (maths.torn) notes.push("maths.json was torn by a merge and is whole again");
if (maths.lost) notes.push(`${maths.lost} formulas had lost letters in a merge and are set again`);
const all = [...stages, ...course.skills.flatMap((s) => s.variants)];
const wanted = all.flatMap((stage) => formulasOf(stage).map((f) => ({ ...f, file: stage.file })));
const set = await setMissing(maths, wanted, (f, text) => problems.push({ file: f.file, line: f.n, text }));
if (set.waiting) problems.push({ file: mathsFile, line: 1, text: `${set.waiting} formulas are not set yet, and this machine has no typesetter: npm ci --prefix scripts/lab/typeset, then run the check again` });
for (const stage of picked) { const got = formulaWidths(stage, maths, mathsKey); problems.push(...got.problems); if (!isMoved(course.id, stage)) advice.push(...got.advice); }
if (!problems.some((p) => /never closes|does not open/.test(p.text))) {
  const keep = new Set(wanted.map((f) => mathsKey(f.tex, f.display)));
  for (const key of Object.keys(maths.formulas)) if (!keep.has(key)) delete maths.formulas[key];
  if (wanted.length && !set.waiting && saveMaths(mathsFile, maths)) notes.push(`maths.json: ${Object.keys(maths.formulas).length} formulas, ${set.made} set now`);
}

if (!problems.length) {
  const { MODULE_CAP, weigh } = await import("./build.mjs"), kb = (n) => (n / 1024).toFixed(1);
  for (const module of chosen) {
    const weight = weigh({ ...course, maths }, module);
    if (weight > MODULE_CAP) problems.push({ file: module.file, line: 1, text: `${module.id} weighs ${kb(weight)} KB as a page loads it, and ${kb(MODULE_CAP)} is the most: say it shorter` });
    else if (weight > 0.85 * MODULE_CAP) notes.push(`${module.id} weighs ${kb(weight)} KB as a page loads it, ${kb(MODULE_CAP)} is the most`);
  }
}

const { checkLinks, checkFigures, checkSkill } = await import("./places.mjs");
for (const skill of course.skills) for (const id of skill.after || []) {
  if (id.startsWith(`${course.id}.`)) continue;
  const got = checkSkill(id);
  if (got.wrong) problems.push({ file: skill.file, line: skill.at.after, text: got.wrong }); else if (got.note) notes.push(`skills.md:${skill.at.after}: ${got.note}`);
}
for (const stage of picked) {
  eachInline(stage, (node) => { if (node.t === "a") { const got = checkLinks(node.href); if (got.wrong) problems.push({ file: stage.file, line: node.n, text: got.wrong }); else if (got.note) notes.push(`${path.basename(stage.file)}:${node.n}: ${got.note}`); } });
  if (stage.figure) { const note = checkFigures(stage.figure); if (note) notes.push(`${path.basename(stage.file)}:${stage.at.figure}: ${note}`); }
}

let proof = null;
if ((await import("./prove.mjs")).mend(dir, stages)) notes.push("proof.json was torn by a merge and is whole again");
if (flags.has("--run") || existsSync(path.join(dir, "proof.json"))) {
  const { hasPython, prove, stale } = await import("./prove.mjs");
  if (flags.has("--run")) {
    const until = (stage) => Math.min(Infinity, ...stages.filter((other) => other.file === stage.file && other.n > stage.n).map((other) => other.n));
    const held = new Set(picked.filter((stage) => hasPython(stage) && problems.some((p) => p.file === stage.file && p.line >= stage.n && p.line < until(stage) && /python|slider|a ``` block|never closes/.test(p.text))));
    if (held.size) notes.push(`${held.size} stages keep their python until their mistakes are repaired: ${[...held].slice(0, 4).map((stage) => stage.id).join(", ")}${held.size > 4 ? " …" : ""}`);
    proof = await prove({ course, stages: picked.filter((stage) => !held.has(stage)), every: stages, dir, all: flags.has("--all"), say: (stage, n, text) => problems.push({ file: stage.file, line: n, text }), note: (text) => notes.push(text) });
  } else {
    const old = stale(dir, picked);
    if (old.length) notes.push(`${old.length} of ${picked.length} stages have python that has not run as it stands: --run`);
  }
} else if (picked.some((s) => s.code || s.template || s.starter || s.checks?.length)) notes.push("no python has run yet: --run");

if (inHouse) {
  const { faults, loadFirst } = await import("./first-file.mjs"), late = faults({ ...course, first: loadFirst(dir, stages) }).filter((fault) => !only || mine.has(fault.file));
  if (late.length) notes.push(`${late.length} lessons wait for the first result of their code as it stands: node scripts/lab/first.mjs ${course.id}`);
}
if (flags.has("--run") && inHouse && !problems.length) {
  const { build } = await import("./build.mjs"), { loadSources } = await import("./load.mjs");
  try { build(loadSources().sources); } catch (error) {
    const names = (id) => new RegExp(`courses/${id}/|(?<![\\w-])${id}(?=[.:])`).test(error.message);
    if (names(course.id) || !courseIds().some(names)) problems.push({ file: path.join(dir, "course.md"), line: 1, text: `the generator refuses this course: ${error.message.replace(`${dir}/`, "")}` });
    else notes.push(`the generator refuses another course: ${error.message}`);
  }
}

const { checkRefs, unseen } = await import("./refs.mjs");
if (flags.has("--refs")) { const got = await checkRefs(course, { all: flags.has("--all") }); problems.push(...got.problems); notes.push(...got.notes); }
else if (course.refs.length) { const { loadProof } = await import("./prove.mjs"); const open = unseen(course, loadProof(dir)); if (open.length) notes.push(`${open.length} of ${course.refs.length} references were not looked up as they stand: --refs`); }

if (proof?.failed) problems.push({ file: path.join(dir, "proof.json"), line: 1, text: `${proof.waiting} python blocks were to run and none did: ${proof.failed}` });
const shown = problems.filter((p) => !only || mine.has(p.file) || /(course|skills|refs)\.md$|(maths|proof)\.json$/.test(p.file)).sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
const place = (p) => `${path.relative(process.cwd(), p.file).startsWith("..") ? path.basename(p.file) : path.relative(process.cwd(), p.file)}:${p.line}: ${p.text}`;
for (const p of shown) console.log(place(p));
if (!flags.has("--quiet")) { for (const p of advice) console.log(`  could be better  ${place(p)}`); for (const n of notes) console.log(`  note  ${n}`); }
if (owed.length) console.log(`  owed  ${owed.length} stages still have their old words: ${owed.slice(0, 4).map((s) => s.id).join(", ")}${owed.length > 4 ? " …" : ""}`);
if (poor.length) console.log(`  owed  ${poor.length} skills have no questions of their own: ${poor.slice(0, 3).map((s) => s.id).join(", ")}${poor.length > 3 ? " …" : ""}`);
console.log(`${shown.length ? `${shown.length} to repair` : "nothing to repair"}: ${chosen.length} modules, ${picked.length} stages, ${wanted.length} formulas${proof ? `, ${proof.ran} python blocks run, ${proof.kept} unchanged` : ""} in ${((performance.now() - from) / 1000).toFixed(1)} s`);
process.exit(shown.length ? 1 : 0);
