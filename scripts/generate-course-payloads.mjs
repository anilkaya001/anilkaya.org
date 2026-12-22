import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "./lab/build.mjs";
import { ROOT } from "./lab/files.mjs";
import { loadSources } from "./lab/load.mjs";

const check = process.argv.includes("--check");
const { sources, problems } = loadSources();
if (problems.length) {
  for (const p of problems.slice(0, 40)) console.error(`${path.relative(ROOT, p.file)}:${p.line}: ${p.text}`);
  console.error(`${problems.length} mistakes in courses/: node scripts/lab/check.mjs <course> says more`);
  process.exit(1);
}
const { files, report } = build(sources);
const under = (dir) => (existsSync(path.join(ROOT, dir)) ? readdirSync(path.join(ROOT, dir)).flatMap((name) => (statSync(path.join(ROOT, dir, name)).isDirectory() ? under(`${dir}/${name}`) : [`${dir}/${name}`])) : []);
const old = ["assets/data/courses", "assets/data/review", "assets/data/challenge"].flatMap(under).concat(["assets/data/review-bank.json", "assets/data/challenge-bank.json"].filter((file) => existsSync(path.join(ROOT, file)))).filter((file) => !files.has(file));
const changed = [...files].filter(([file, text]) => !existsSync(path.join(ROOT, file)) || readFileSync(path.join(ROOT, file), "utf8") !== text).map(([file]) => file);
if (check) {
  for (const file of [...changed, ...old]) console.error(`${file} is not what courses/ generates`);
  if (changed.length || old.length) { console.error("node scripts/generate-course-payloads.mjs writes it"); process.exit(1); }
} else {
  for (const file of changed) { mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true }); writeFileSync(path.join(ROOT, file), files.get(file)); }
  for (const file of old) rmSync(path.join(ROOT, file));
}
const heavy = [...report.modules].sort((a, b) => b.gz - a.gz)[0];
console.log(`${check ? "Checked" : "Generated"} ${report.courses} courses, ${report.stages} stages, ${report.skills} skills, ${report.questions} review items, and ${report.variants} challenge variants; ${changed.length} files changed. Heaviest module ${heavy.course}/${heavy.module}: ${heavy.gz} bytes compressed. Banks: review ${report.review.gz}, challenge ${report.challenge.gz}.`);
for (const note of report.notes) console.log(`note: ${note}`);
