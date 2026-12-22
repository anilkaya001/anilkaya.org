import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "./lab/build.mjs";
import { ROOT } from "./lab/files.mjs";
import { loadSources } from "./lab/load.mjs";
import { siteLists } from "./lab/pages.mjs";

const check = process.argv.includes("--check");
const { sources, problems } = loadSources();
if (problems.length) {
  for (const p of problems.slice(0, 40)) console.error(`${path.relative(ROOT, p.file)}:${p.line}: ${p.text}`);
  console.error(`${problems.length} mistakes in courses/: node scripts/lab/check.mjs <course> says more`);
  process.exit(1);
}
const { files, report } = build(sources);
const at = (file) => path.join(ROOT, file), read = (file) => readFileSync(at(file), "utf8");
const differs = (file) => !existsSync(at(file)) || read(file) !== files.get(file);
const write = (file) => { mkdirSync(path.dirname(at(file)), { recursive: true }); writeFileSync(at(file), files.get(file)); };
const changed = [];
if (!check && differs("shared/course-seo.js")) { changed.push("shared/course-seo.js"); write("shared/course-seo.js"); }
for (const [file, text] of await siteLists(report.seo, read)) files.set(file, text);
const under = (dir) => (existsSync(at(dir)) ? readdirSync(at(dir)).flatMap((name) => (statSync(at(`${dir}/${name}`)).isDirectory() ? under(`${dir}/${name}`) : [`${dir}/${name}`])) : []);
const old = ["assets/data/courses", "assets/data/review-bank", "assets/data/challenge-bank"].flatMap(under).filter((file) => !files.has(file));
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
