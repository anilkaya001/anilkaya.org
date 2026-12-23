import path from "node:path";
import vm from "node:vm";
import { COURSES, ROOT, courseIds, filesOf, readText } from "./files.mjs";
import { loadFirst, lookOf } from "./first-file.mjs";
import { loadMaths } from "./maths-file.mjs";
import { pinned } from "./moved.mjs";
import { readCourse } from "./source.mjs";

export const SCRIPTS = Object.freeze(["mastery", "skill-mastery", "storage", "gamify", "auth"]);
export function loadCourse(id, root = COURSES) {
  const dir = path.join(root, id), { course, problems } = readCourse(filesOf(dir), dir);
  for (const file of course.missing) problems.push({ file: path.join(dir, file), line: 1, text: "this file is missing" });
  if (course.gap) problems.push({ file: course.gap.file, line: 1, text: `module ${course.gap.place} without the one before it` });
  problems.push(...pinned(course));
  course.maths = loadMaths(path.join(dir, "maths.json"));
  course.first = loadFirst(dir, course.modules.flatMap((module) => module.stages));
  return { course, problems };
}
function filmIdeas() {
  const bare = vm.createContext({ console });
  vm.runInContext(readText(path.join(ROOT, "assets/js/light.js")), bare, { filename: "light.js" });
  return JSON.parse(vm.runInContext("JSON.stringify(globalThis.__LightTest.IDEAS)", bare));
}
export function loadSources({ root = COURSES, only = null } = {}) {
  const courses = [], problems = [];
  for (const id of only || courseIds(root)) { const got = loadCourse(id, root); courses.push(got.course); problems.push(...got.problems); }
  const paths = JSON.parse(readText(path.join(ROOT, "scripts/lab/paths.json")));
  const scripts = Object.fromEntries(SCRIPTS.map((name) => [name, readText(path.join(ROOT, `assets/js/${name}.js`))]));
  const pages = Object.fromEntries(["sitemap.xml", "lab/index.html"].map((name) => [name, readText(path.join(ROOT, name))]));
  return { sources: { courses, paths, scripts, pages, ideas: filmIdeas(), look: lookOf() }, problems };
}
