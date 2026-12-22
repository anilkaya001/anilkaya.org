import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { FOLDER, AIM, MOST, SHEETS, STOPS, empty, faults, firstHash, gz, heldFiles, lookOf, nameOf, saveFirst, seal, wants, warm } from "./first-file.mjs";
import { patch, patched, slim } from "./figure.mjs";
import { ROOT, courseDir, courseIds } from "./files.mjs";
import { loadCourse } from "./load.mjs";
import { codeHash, fill, loadProof } from "./prove.mjs";
import { interpreter } from "./python.mjs";

const steps = (p) => Math.round((p.max - p.min) / p.step), value = (p, i) => Number((p.min + i * p.step).toFixed(10));
export function stopsOf(p, most) {
  const n = steps(p), own = Math.round((p.value - p.min) / p.step), all = n + 1 <= most ? Array.from({ length: n + 1 }, (_, i) => i) : Array.from({ length: most }, (_, k) => Math.round((k * n) / (most - 1)));
  return [...new Set(all)].filter((i) => i !== own).map((i) => value(p, i));
}
const said = (figure) => { const out = {}; for (const key of ["title", "x", "y"]) if (figure[key]) out[key] = figure[key]; if (figure.keys?.length) out.keys = figure.keys; return out; };
const timeless = (text) => text.replace(/\b(Date|Time):(\s+)(?:\w{3}, \d\d \w{3} \d{4}|\d\d:\d\d:\d\d)/g, "$1:");
const lastLine = (error) => String(error).trim().split("\n").filter((row) => /\S/.test(row)).pop() || "it failed";
const otherLine = (a, b) => { const left = a.split("\n"), right = b.split("\n"), i = left.findIndex((row, k) => row !== right[k]); return `"${(left[i] ?? "").trim()}", then "${(right[i] ?? "").trim()}"`; };

export async function makeStage(py, stage, { look, proof = null, say = () => {} }) {
  const sheets = SHEETS[stage.type], start = Object.fromEntries((stage.params || []).map((p) => [p.name, p.value])), hot = warm(stage);
  const code = (values) => (stage.template ? fill(stage.template.v, values) : stage.code.v);
  const once = async (values, seed, list) => {
    const space = `${stage.id}/first/${seed}`, r = await py.run(space, code(values), { draw: true, sheets: list, warm: hot, seed });
    await py.drop(space);
    if (!r.ok) throw new Error(`the code stops${stage.template ? ` at ${JSON.stringify(values)}` : ""}: ${lastLine(r.error)}`);
    if (r.slip) throw new Error(`the page cannot give this figure its own look: ${r.slip}`);
    if (r.figs[0].length > 1) throw new Error(`the code draws ${r.figs[0].length} figures: one is the most`);
    return { out: r.out, figs: r.figs.map((one) => (one.length ? JSON.parse(one[0]) : null)) };
  };
  const rest = await once(start, 1, sheets), again = await once(start, 20211, sheets.slice(0, 1));
  if (timeless(rest.out) !== timeless(again.out)) throw new Error(`the code prints other numbers each time it runs, because its random numbers have no seed: ${otherLine(timeless(rest.out), timeless(again.out))}`);
  if (rest.figs[0]?.svg !== again.figs[0]?.svg) throw new Error("the code draws another figure each time it runs, because its random numbers have no seed");
  const seen = proof?.stages[stage.id];
  if (seen && seen.h === codeHash(stage) && seen.out !== undefined && timeless(seen.out) !== timeless(rest.out)) throw new Error(`the code prints other numbers than when it was checked: ${otherLine(timeless(seen.out), timeless(rest.out))}`);
  if (!rest.out && !rest.figs[0]) throw new Error("the code prints nothing and draws nothing");
  const h = firstHash(stage), entry = { h, out: rest.out }, files = new Map();
  if (!rest.figs[0]) return { entry, files };
  entry.file = nameOf(h, look);
  Object.assign(entry, said(rest.figs[0]));
  const pics = rest.figs.map((figure) => slim(figure.svg)), frames = [];
  for (const [j, p] of (stage.params || []).entries()) for (const v of stopsOf(p, STOPS[0])) {
    const r = await once({ ...start, [p.name]: v }, 1, sheets);
    if (r.figs.some((figure, k) => !figure || figure.h !== rest.figs[k].h)) { say(`${stage.id}: with ${p.name} at ${v} the figure has another height, so no picture is kept for it`); continue; }
    frames.push({ j, v, out: r.out, said: said(r.figs[0]), pics: r.figs.map((figure, k) => patch(pics[k], slim(figure.svg))) });
  }
  const text = (list, k) => JSON.stringify({ v: 1, at: list.map((one) => [one.j, one.v]), out: list.map((one) => one.out), said: list.map((one) => (JSON.stringify(one.said) === JSON.stringify(said(rest.figs[0])) ? 0 : one.said)), pics: list.map((one) => one.pics[k]) });
  const weigh = (list) => Math.max(...pics.map((pic, k) => gz(pic) + (list.length ? gz(text(list, k)) : 0)));
  const reach = (stage.params || []).map(() => 0);
  let kept = frames;
  const thin = () => frames.filter((one) => stopsOf(stage.params[one.j], STOPS[reach[one.j]]).includes(one.v));
  while (kept.length && weigh(kept) > AIM) {
    const heavy = reach.map((at, j) => (at + 1 < STOPS.length ? gz(text(kept.filter((one) => one.j === j), pics.length - 1)) : 0)), j = heavy.indexOf(Math.max(...heavy));
    if (!heavy[j]) break;
    reach[j]++;
    kept = thin();
  }
  if (weigh(kept) > MOST) { say(`${stage.id}: its pictures along the sliders weigh ${Math.round(weigh(kept) / 1024)} KB, so it keeps the first one only`); kept = []; }
  if (kept.length) entry.frames = kept.length;
  entry.sheets = sheets.map(([width], k) => {
    const row = [width, Math.round(rest.figs[k].h * 100) / 100, seal(pics[k])];
    files.set(`${entry.file}-${width}.svg`, pics[k]);
    if (kept.length) { const all = text(kept, k); kept.forEach((one) => { if (patched(pics[k], one.pics[k]).length < 40) throw new Error("a picture along a slider is empty"); }); files.set(`${entry.file}-${width}.json`, all); row.push(seal(all)); }
    return row;
  });
  entry.gz = pics.map((pic, k) => gz(pic) + (kept.length ? gz(files.get(`${entry.file}-${sheets[k][0]}.json`)) : 0));
  return { entry, files };
}

export function sweep(course, first) {
  const at = path.join(ROOT, FOLDER(course)), own = new Set(Object.values(first.stages).flatMap((entry) => heldFiles(entry).map(([name]) => name)));
  if (existsSync(at)) for (const name of readdirSync(at)) if (!own.has(name)) rmSync(path.join(at, name));
}

export async function makeCourse(id, { only = null, all = false, log = console.log } = {}) {
  const dir = courseDir(id), { course, problems } = loadCourse(id), from = performance.now(), wrong = [];
  for (const p of problems) wrong.push(`${path.relative(ROOT, p.file)}:${p.line}: ${p.text}`);
  const look = lookOf(), old = course.first, first = old && old.look === look ? old : { ...empty(), look };
  const stages = course.modules.flatMap((module) => module.stages).filter(wants), ids = new Set(stages.map((stage) => stage.id));
  for (const id of Object.keys(first.stages)) if (!ids.has(id)) delete first.stages[id];
  const bad = new Set(faults({ ...course, first }, { look }).map((fault) => fault.id)), todo = stages.filter((stage) => (all || bad.has(stage.id)) && (!only || stage.id.includes(only)));
  const at = path.join(ROOT, FOLDER(course.id)), proof = loadProof(dir), times = [];
  if (todo.length) {
    const py = interpreter();
    first.by = await py.versions();
    log(`${course.id}: ${todo.length} of ${stages.length} lessons to make, ${first.by}, Python stood after ${((performance.now() - from) / 1000).toFixed(1)} s`);
    mkdirSync(at, { recursive: true });
    for (const stage of todo) {
      const t = performance.now();
      delete first.stages[stage.id];
      try {
        const { entry, files } = await makeStage(py, stage, { look, proof, say: (text) => log(`  note  ${text}`) });
        for (const [name, text] of files) writeFileSync(path.join(at, name), text);
        first.stages[stage.id] = entry;
        times.push(performance.now() - t);
        log(`  ${stage.id}: ${entry.frames ? `${entry.frames + 1} pictures` : entry.file ? "a picture" : "words"}${entry.gz ? `, ${entry.gz.map((n) => (n / 1024).toFixed(1)).join(" / ")} KB` : ""}, ${((performance.now() - t) / 1000).toFixed(1)} s`);
      } catch (error) { wrong.push(`${path.relative(ROOT, stage.file)}:${(stage.code || stage.template).n}: ${stage.id}: ${error.message}`); }
      saveFirst(dir, first);
    }
    await py.end();
  }
  saveFirst(dir, first);
  sweep(course.id, first);
  for (const text of wrong) log(text);
  log(`${course.id}: ${wrong.length ? `${wrong.length} to repair` : "every lesson has its first result"}, ${todo.length} made in ${((performance.now() - from) / 1000).toFixed(0)} s, ${stages.length - todo.length} stood already`);
  return wrong.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const args = process.argv.slice(2), flags = new Set(args.filter((a) => a.startsWith("--"))), [name, only] = args.filter((a) => !a.startsWith("--"));
  if (!name || [...flags].some((f) => !["--all"].includes(f)) || (name !== "every" && !courseIds().includes(name))) {
    console.log(`node scripts/lab/first.mjs <course or every> [part of a lesson's id] [--all]\n\n  makes the first result of every lesson whose code changed since the last one was made (--all: of every lesson)\n  and keeps it in courses/<course>/first.json and assets/data/courses/<course>/first/. It needs LAB_PYTHON.\n\ncourses: ${courseIds().join(" ")}`);
    process.exit(2);
  }
  let wrong = 0;
  for (const id of name === "every" ? courseIds() : [name]) wrong += await makeCourse(id, { only, all: flags.has("--all") });
  process.exit(wrong ? 1 : 0);
}
