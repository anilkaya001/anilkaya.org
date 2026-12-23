import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { ROOT } from "./files.mjs";
import { rowsIn, torn } from "./heal.mjs";
import { pageLab } from "./python.mjs";

export const VERSION = 1, LOOK = 1;
export const SHEETS = Object.freeze({ code: Object.freeze([[360, 520], [500, 520], [760, 520]]), interactive: Object.freeze([[360, 520], [800, 420], [820, 320], [1200, 540], [1240, 720]]) });
export const STOPS = Object.freeze([9, 5, 3]), AIM = 24 * 1024, MOST = 60 * 1024;
const sha = (text, n) => createHash("sha256").update(text).digest("hex").slice(0, n);
export const gz = (text) => gzipSync(text).length;
export const seal = (text) => sha(text, 10);

export const wants = (stage) => !!((stage.type === "code" && stage.code) || (stage.type === "interactive" && stage.template));
export const warm = (stage) => /\borange\b/i.test(JSON.stringify(stage.note || ""));
export const firstHash = (stage) => sha(JSON.stringify([stage.type, (stage.code || stage.template).v, (stage.params || []).map(({ name, min, max, step, value }) => [name, min, max, step, value]), warm(stage)]), 20);
export const lookOf = ({ numpy, pandas, matplotlib } = pageLab().setup) => sha(JSON.stringify([LOOK, numpy, pandas, matplotlib, SHEETS, STOPS]), 16);
export const nameOf = (hash, look) => sha(`${hash} ${look}`, 12);

export const FOLDER = (course) => `assets/data/courses/${course}/first`;
export const firstFile = (dir) => path.join(dir, "first.json");
export const empty = () => ({ v: VERSION, look: "", by: "", stages: {} });
export function readFirst(text, stages = []) {
  if (torn(text)) {
    const [, look = "", by = '""'] = /^\{"v":\d+,"look":"(\w*)","by":("(?:[^"\\]|\\.)*")/m.exec(text) || [], own = new Map(stages.filter(wants).map((stage) => [stage.id, firstHash(stage)])), got = { ...empty(), torn: true, look, by: JSON.parse(by) };
    for (const [id, value] of rowsIn(text)) if (typeof value === "object" && (!got.stages[id] || value.h === own.get(id))) got.stages[id] = value;
    return got;
  }
  const got = JSON.parse(text);
  if (got.v !== VERSION || !got.stages) throw new Error("first.json is not of this version");
  return got;
}
export const loadFirst = (dir, stages) => (existsSync(firstFile(dir)) ? readFirst(readFileSync(firstFile(dir), "utf8"), stages) : null);
export const writeFirst = (first) => `{"v":${VERSION},"look":${JSON.stringify(first.look)},"by":${JSON.stringify(first.by)},"stages":{\n${Object.keys(first.stages).sort().map((id) => `${JSON.stringify(id)}:${JSON.stringify(first.stages[id])}`).join(",\n")}\n}}\n`;
export function saveFirst(dir, first) { const text = writeFirst(first), file = firstFile(dir); if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text); }

export const picture = (entry, k) => `${entry.file}-${entry.sheets[k][0]}.svg`;
export const pictures = (entry, k) => `${entry.file}-${entry.sheets[k][0]}.json`;
export const heldFiles = (entry) => (entry.sheets || []).flatMap((sheet, k) => [[picture(entry, k), sheet[2]], ...(sheet[3] ? [[pictures(entry, k), sheet[3]]] : [])]);

export function faults(course, { look = lookOf(), read = (file) => (existsSync(path.join(ROOT, file)) ? readFileSync(path.join(ROOT, file), "utf8") : null) } = {}) {
  const out = [], first = course.first, say = (stage, text) => out.push({ file: stage.file, line: stage.n, id: stage.id, text });
  const own = first && first.look === look;
  if (first?.torn) out.push({ file: path.join(ROOT, "courses", course.id, "first.json"), line: 1, id: "", text: "a merge has torn this file, and the maker makes it whole" });
  for (const stage of course.modules.flatMap((module) => module.stages).filter(wants)) {
    const entry = first?.stages[stage.id];
    if (!entry) { say(stage, `${stage.id} has no first result`); continue; }
    if (entry.h !== firstHash(stage)) { say(stage, `${stage.id} changed since its first result was made`); continue; }
    if (!own) { say(stage, `${stage.id} has a first result in a look the page no longer draws`); continue; }
    for (const [name, mark] of heldFiles(entry)) {
      const text = read(`${FOLDER(course.id)}/${name}`);
      if (text === null) say(stage, `${stage.id}: the file ${name} of its first result is missing`);
      else if (seal(text) !== mark) say(stage, `${stage.id}: the file ${name} of its first result was changed by hand`);
    }
  }
  return out;
}
export function firstPicture(course, stages) {
  const stage = stages.find((one) => one.first?.sheets);
  if (!stage) return null;
  const { file, sheets: [[w, h]], title, x, y, keys } = stage.first, parts = [stage.title, title, x && `Across: ${x}`, y && `Up: ${y}`, keys && `Shown: ${keys.map(([name]) => name).join(", ")}`];
  return { src: `/${FOLDER(course)}/${file}-${w}.svg`, w, h: Math.round(h), says: `${parts.filter(Boolean).map((part) => part.replace(/\s+/g, " ").replace(/[.\s]+$/, "")).join(". ")}.` };
}
export function firstPayload(first, stage, look) {
  const entry = look && wants(stage) && first?.look === look ? first.stages[stage.id] : null;
  if (!entry || entry.h !== firstHash(stage)) return null;
  const { out, file, title, x, y, keys, frames, sheets } = entry;
  return { ...(out ? { out } : {}), ...(file ? { file, sheets: sheets.map(([width, height], k) => [width, height, SHEETS[stage.type][k][1]]), ...(title ? { title } : {}), ...(keys ? { keys } : {}), ...(x ? { x } : {}), ...(y ? { y } : {}), ...(frames ? { frames } : {}) } : {}) };
}
