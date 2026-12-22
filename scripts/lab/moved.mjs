import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { plain } from "./compose.mjs";
import { ROOT, readText } from "./files.mjs";
import { POINTS } from "./source.mjs";

export const MOVED_FILE = "scripts/lab/moved.json";
const file = path.join(ROOT, MOVED_FILE);
let table = null;
export const moved = () => (table ||= existsSync(file) ? JSON.parse(readText(file)) : { stages: {} });

export const squash = (text) => String(text).normalize("NFC").replace(/[\u00a0\u202f\s]+/g, " ").replace(/_/g, "").replace(/ (?![\p{L}\p{N}])|(?<![\p{L}\p{N}]) /gu, "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").trim();
const inline = (list) => (list ? plain(list) : "");
export function wordsIn(stage) {
  const out = [plain(stage.titleInline), `${inline(stage.heading)} ${stage.body ? plain(stage.body) : ""}`, stage.note ? plain(stage.note) : "", stage.after?.length ? plain(stage.after) : "", inline(stage.lead), stage.prompt ? plain(stage.prompt) : ""];
  for (const p of stage.params || []) out.push(`${p.name} ${p.label} ${p.min} ${p.max} ${p.step} ${p.value}`);
  for (const code of [stage.code, stage.template, stage.starter, stage.tests, stage.solution]) if (code) out.push(code.v.split("\n").map((row) => row.trimEnd()).join("\n").trim());
  for (const c of stage.choices || []) out.push(`${c.right ? "right" : "wrong"} ${inline(c.c)} ${inline(c.why)}`);
  for (const h of stage.hints || []) out.push(inline(h.c));
  for (const p of stage.pairs || []) out.push(`${inline(p.left)} ${inline(p.right)}`);
  for (const s of stage.steps || []) { out.push(inline(s.prompt)); for (const c of s.choices) out.push(`${c.right ? "right" : "wrong"} ${inline(c.c)} ${inline(c.why)}`); out.push(inline(s.explain)); }
  out.push(inline(stage.explain), inline(stage.success), (stage.accept || []).join(" | "), ["answer", "tol", "rtol", "unit"].map((k) => (stage[k] === undefined ? "" : `${k} ${stage[k]}`)).join(" "));
  return out.filter(Boolean).map(squash).filter(Boolean).join("\n");
}
export const hashOf = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);
export function isMoved(courseId, stage) {
  const row = moved().stages[`${courseId}:${stage.id}`];
  if (!row) return false;
  try { return row.words === hashOf(wordsIn(stage)); } catch { return false; }
}
export const oldOf = (courseId, id) => moved().stages[`${courseId}:${id}`] || null;

export function pinned(course) {
  const problems = [], own = `${course.id}:`, old = Object.entries(moved().stages).filter(([key]) => key.startsWith(own)).map(([key, row]) => ({ id: key.slice(own.length), ...row }));
  if (!old.length || course.gap) return problems;
  const oldModules = new Set(old.map((row) => row.module)), found = new Map();
  let place = 0;
  for (const module of course.modules) for (const stage of module.stages) found.set(stage.id, { stage, module: module.id, place: place++ });
  const say = (stage, n, text) => problems.push({ file: stage.file, line: n || stage.n, text });
  for (const { stage, module } of found.values()) if (!oldOf(course.id, stage.id) && oldModules.has(module)) say(stage, stage.n, `${stage.id} is new and stands in ${module}: a new lesson stands in a new module at the end, because progress is stored by place`);
  const strangers = problems.length;
  for (const row of old) {
    const got = found.get(row.id), home = course.modules.find((module) => module.id === row.module);
    if (!got) { problems.push({ file: home ? home.file : `${course.dir}/course.md`, line: 1, text: `the old lesson ${row.id} is gone: it stays, whatever its words, because progress is stored by place` }); continue; }
    const { stage } = got;
    if (stage.type !== row.type) say(stage, stage.n, `${row.id} is a ${row.type} and stays one`);
    if (got.module !== row.module) say(stage, stage.n, `${row.id} belongs to the module ${row.module}`);
    else if (!strangers && got.place !== row.place) say(stage, stage.n, `${row.id} was lesson ${row.place + 1} of its course and is ${got.place + 1} now`);
    if ((stage.points ?? POINTS[stage.type]) !== row.points && stage.type === row.type) say(stage, stage.at.points, `${row.id} pays ${row.points} points and goes on paying them`);
    if ((stage.variant || null) !== (row.variant || null)) say(stage, stage.at.variant, row.variant ? `variant: ${row.variant} stays: old answers are stored under it` : `${row.id} never had a variant:`);
    if (!isMoved(course.id, stage)) continue;
    if (String(stage.skills) !== String(row.skills) || stage.minutes !== row.minutes || stage.level !== row.level) say(stage, stage.at.skills, `${row.id} still has its old words, so its skills, minutes and level stay as well`);
  }
  return problems;
}
