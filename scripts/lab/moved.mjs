import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { plain } from "./compose.mjs";
import { ROOT, readText } from "./files.mjs";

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
