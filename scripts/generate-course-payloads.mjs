import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "./lab/build.mjs";
import { ROOT } from "./lab/files.mjs";
import { FOLDER, faults, heldFiles } from "./lab/first-file.mjs";
import { loadSources } from "./lab/load.mjs";
import { siteLists } from "./lab/pages.mjs";

const check = process.argv.includes("--check"), later = process.argv.includes("--owed");
const { sources, problems } = loadSources();
if (problems.length) {
  for (const p of problems.slice(0, 40)) console.error(`${path.relative(ROOT, p.file)}:${p.line}: ${p.text}`);
  console.error(`${problems.length} mistakes in courses/: node scripts/lab/check.mjs <course> says more`);
  process.exit(1);
}
const lacking = sources.courses.map((course) => ({ id: course.id, list: faults(course, { look: sources.look }) })).filter(({ list }) => list.length);
if (lacking.length) {
  for (const { list } of lacking) for (const p of list.slice(0, 12)) console.error(`${path.relative(ROOT, p.file)}:${p.line}: ${p.text}`);
  console.error(`${lacking.reduce((n, { list }) => n + list.length, 0)} first results are missing or older than their lesson. ${lacking.map(({ id }) => `node scripts/lab/first.mjs ${id}`).join(" ; ")}`);
  if (check || !later) { console.error("Nothing was written. With --owed they are written without one, and nothing old is shown."); process.exit(1); }
}
const { files, report } = build(sources);
const at = (file) => path.join(ROOT, file), read = (file) => readFileSync(at(file), "utf8");
const differs = (file) => !existsSync(at(file)) || read(file) !== files.get(file);
const write = (file) => { mkdirSync(path.dirname(at(file)), { recursive: true }); writeFileSync(at(file), files.get(file)); };
const changed = [];
if (!check && differs("shared/course-seo.js")) { changed.push("shared/course-seo.js"); write("shared/course-seo.js"); }
for (const [file, text] of await siteLists(report.seo, read)) files.set(file, text);
const held = new Set(sources.courses.flatMap((course) => Object.values(course.first?.stages || {}).flatMap((entry) => heldFiles(entry).map(([name]) => `${FOLDER(course.id)}/${name}`))));
const under = (dir) => (existsSync(at(dir)) ? readdirSync(at(dir)).flatMap((name) => (statSync(at(`${dir}/${name}`)).isDirectory() ? under(`${dir}/${name}`) : [`${dir}/${name}`])) : []);
const old = ["assets/data/courses", "assets/data/review-bank", "assets/data/challenge-bank"].flatMap(under).filter((file) => !files.has(file) && !held.has(file));
changed.push(...[...files.keys()].filter(differs));
if (check) {
  for (const file of [...changed, ...old]) console.error(`${file} is not what courses/ generates`);
  if (changed.length || old.length) { console.error("node scripts/generate-course-payloads.mjs writes it"); process.exit(1); }
} else {
  changed.forEach(write);
  for (const file of old) rmSync(at(file));
}
const heavy = [...report.modules].sort((a, b) => b.gz - a.gz)[0];
console.log(`${check ? "Checked" : "Generated"} ${report.courses} courses, ${report.stages} stages, ${report.skills} skills, ${report.questions} review items, and ${report.variants} challenge variants; ${changed.length} files changed. Heaviest module ${heavy.course}/${heavy.module}: ${heavy.gz} bytes compressed. Banks: review ${report.review.gz}, challenge ${report.challenge.gz}.`);
for (const note of report.notes) console.log(`note: ${note}`);
