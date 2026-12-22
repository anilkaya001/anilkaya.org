import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { makersIn, rowsIn, torn } from "./heal.mjs";
import { interpreter } from "./python.mjs";

export const VERSION = 1, SLOW = 2000, TOO_SLOW = 6000, LINES = 60, LETTERS = 6000, HEAVY = 600 * 1024;
export const GRADER = "\n\n# Deterministic local grader\n";
const sha = (text) => createHash("sha256").update(text).digest("hex").slice(0, 20);
export const proofFile = (dir) => path.join(dir, "proof.json");
export function readProof(text) {
  if (torn(text)) {
    const got = { v: VERSION, by: makersIn(text)[0] || "", stages: {}, refs: {}, twins: {} };
    for (const [key, value] of rowsIn(text)) { if (typeof value === "string") got.refs[key] = value; else { got.stages[key] = value; (got.twins[key] ||= []).push(value); } }
    return got;
  }
  const got = JSON.parse(text); if (got.v !== VERSION || !got.stages) throw new Error("proof.json is not of this version");
  return got;
}
export const loadProof = (dir) => (existsSync(proofFile(dir)) ? readProof(readFileSync(proofFile(dir), "utf8")) : { v: VERSION, by: "", stages: {} });
const rows = (map) => Object.keys(map).sort().map((id) => `${JSON.stringify(id)}:${JSON.stringify(map[id])}`).join(",\n");
export const writeProof = (proof) => `{"v":${VERSION},"by":${JSON.stringify(proof.by)},${Object.keys(proof.refs || {}).length ? `"refs":{\n${rows(proof.refs)}\n},` : ""}"stages":{\n${rows(proof.stages)}\n}}\n`;
export function saveProof(dir, proof) { const text = writeProof(proof), file = proofFile(dir); if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text); }

const snap = (p, v) => Number((p.min + Math.round((v - p.min) / p.step) * p.step).toFixed(10));
export const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, name) => values[name]);
export function settings(stage) {
  const start = Object.fromEntries(stage.params.map((p) => [p.name, p.value])), seen = new Set(), out = [];
  const add = (values, said) => { const key = JSON.stringify(values); if (!seen.has(key)) { seen.add(key); out.push({ values, said }); } };
  add(start, "at its start");
  for (const p of stage.params) for (const [v, where] of [[p.min, "at the left end"], [snap(p, (p.min + p.max) / 2), "in the middle"], [p.min + Math.floor((p.max - p.min) / p.step + 1e-9) * p.step, "at the right end"]]) add({ ...start, [p.name]: Number(v.toFixed(10)) }, `with ${p.name} ${where} (${Number(v.toFixed(10))})`);
  if (stage.params.length > 1) {
    const last = (p) => p.min + Math.floor((p.max - p.min) / p.step + 1e-9) * p.step, ends = (pick) => Object.fromEntries(stage.params.map((p, i) => [p.name, Number((pick(i) ? last(p) : p.min).toFixed(10))]));
    const corners = stage.params.length === 2 ? [() => false, (i) => i === 0, (i) => i === 1, () => true] : [() => false, () => true];
    for (const pick of corners) { const values = ends(pick); add(values, `with ${Object.entries(values).map(([name, v]) => `${name} at ${v}`).join(" and ")}`); }
  }
  return out;
}
export const hasPython = (stage) => !!(stage.code || stage.template || stage.starter || stage.checks?.length);
export function codeHash(stage) {
  const checks = (stage.checks || []).map((c) => c.code);
  return sha(JSON.stringify([stage.type, stage.code?.v, stage.template?.v, stage.params?.map(({ name, min, max, step, value }) => [name, min, max, step, value]), stage.starter?.v, stage.tests?.v, stage.solution?.v, checks, stage.type === "numeric" ? [stage.answer, stage.tol, stage.rtol] : null]));
}
export const stale = (dir, stages) => { const proof = loadProof(dir); return stages.filter((stage) => hasPython(stage) && proof.stages[stage.id]?.h !== codeHash(stage)); };

export function mend(dir, stages) {
  if (!existsSync(proofFile(dir)) || !torn(readFileSync(proofFile(dir), "utf8"))) return false;
  const proof = loadProof(dir);
  for (const stage of stages) { const own = proof.twins[stage.id]?.find((entry) => entry.h === codeHash(stage)); if (own) proof.stages[stage.id] = own; }
  saveProof(dir, proof);
  return true;
}

const lineOf = (error, from) => { let line = 0; for (const m of String(error).matchAll(/File "<exec>", line (\d+)/g)) line = Number(m[1]); return line ? from + line - 1 : from; };
export function lastOf(error) {
  const rows = String(error).trim().split("\n").filter((row) => /\S/.test(row)), said = rows.filter((row) => /^[\w.]*(?:Error|Exception|Interrupt|Exit|Warning)\b/.test(row)).pop() || rows.pop() || "it failed", missing = /No module named '([^']+)'/.exec(said);
  return missing ? `the lab has no package ${missing[1]}: numpy, scipy, pandas, statsmodels and matplotlib are all there is` : said;
}

export async function proveStage(py, stage, say, note) {
  const space = stage.id, entry = { h: codeHash(stage) };
  const bad = (n, text) => { entry.bad = true; say(stage, n, text); };
  const timed = (ms, n, said = "") => { if (ms > TOO_SLOW) bad(n, `the code takes ${(ms / 1000).toFixed(1)} s${said}: two seconds is the most`); else if (ms > SLOW) note(`${stage.id}: ${(ms / 1000).toFixed(1)} s${said}, two seconds is the most on a desk`); };
  const drawn = (r, n, said = "") => {
    if (r.figs.length > 1) bad(n, `the code draws ${r.figs.length} figures${said}: one is the most`);
    if (!r.out && !r.figs.length) bad(n, `the code prints nothing and draws nothing${said}`);
    const lines = r.out ? r.out.split("\n").length : 0;
    if (lines > LINES || r.out.length > LETTERS) bad(n, `the code prints ${lines.toLocaleString("en-US")} lines and ${r.out.length.toLocaleString("en-US")} characters${said}: ${LINES} lines and ${LETTERS.toLocaleString("en-US")} characters are the most a reader can take in`);
    else if (/^.*\b\w*Warning: .*$/m.test(r.out)) note(`${stage.id}: Python warns the reader${said}: ${/^.*\b(\w*Warning: .*)$/m.exec(r.out)[1].slice(0, 90)}`);
    else if (/(?:^|[^\w])(?:nan|inf)(?![\w])/.test(r.out)) note(`${stage.id}: the code prints nan or inf${said}`);
    if (r.figs[0]?.length > HEAVY) note(`${stage.id}: the figure weighs ${Math.round(r.figs[0].length / 1024).toLocaleString("en-US")} KB${said}: a phone draws it slowly, take fewer points`);
    inks(r, n, said);
  };
  const inks = (r, n, said = "") => { if (r.slip) bad(n, `the page cannot give this figure its own look${said} and would show pixels instead: ${r.slip}${/truth value of an array/.test(r.slip) ? " (one alpha for each scatter: draw two)" : ""}`); };
  const keep = (r) => { entry.out = r.out; entry.ms = Math.round(r.ms); if (r.figs.length) { entry.figs = r.figs.length; entry.fig = sha(r.figs[0]); entry.figBytes = r.figs[0].length; } };
  const made = { figs: [] };
  if (stage.code) {
    const r = await py.run(space, stage.code.v, { draw: true, warm: warm(stage) });
    if (!r.ok) bad(lineOf(r.error, stage.code.n), `the code stops: ${lastOf(r.error)}`);
    else { keep(r); timed(r.ms, stage.code.n); drawn(r, stage.code.n); made.figs = r.figs; }
  }
  if (stage.template) {
    entry.at = 0;
    for (const { values, said } of settings(stage)) {
      const own = entry.at ? `${space}/${entry.at}` : space;
      const r = await py.run(own, fill(stage.template.v, values), { draw: true, warm: warm(stage) });
      if (!r.ok) bad(lineOf(r.error, stage.template.n), `the code stops ${said}: ${lastOf(r.error)}`);
      else { drawn(r, stage.template.n, entry.at ? ` ${said}` : ""); timed(r.ms, stage.template.n, ` ${said}`); if (!entry.at) { keep(r); made.figs = r.figs; } }
      entry.at++;
      if (own !== space) await py.drop(own);
    }
  }
  if (stage.starter) {
    const tests = stage.tests ? stage.tests.v : "", first = await py.run(`${space}/starter`, `${stage.starter.v}${GRADER}${tests}`, {});
    if (first.ok) bad(stage.starter.n, "the starter passes its own tests: there is nothing left to do"); else if (first.late) bad(stage.starter.n, "the starter never comes to an end: who runs it first waits for nothing"); else { entry.starts = lastOf(first.error).slice(0, 200); if (/SyntaxError|IndentationError|ModuleNotFoundError/.test(entry.starts)) bad(stage.starter.n, `the starter cannot be read by Python: ${entry.starts}`); }
    await py.drop(`${space}/starter`);
    if (stage.solution) {
      const r = await py.run(space, `${stage.solution.v}${GRADER}${tests}`, { draw: true });
      if (!r.ok) { const line = lineOf(r.error, 1), own = stage.solution.v.split("\n").length; bad(line <= own ? stage.solution.n + line - 1 : stage.tests.n + line - own - 3, `the solution does not pass: ${lastOf(r.error)}`); }
      else { keep(r); timed(r.ms, stage.solution.n); if (!r.out) bad(stage.tests.n, "the tests pass in silence: print one line that states the result"); else drawn(r, stage.solution.n, " in the solution"); }
    }
  }
  for (const [i, check] of (stage.checks || []).entries()) {
    const ask = stage.type === "numeric" && i === stage.checks.length - 1 ? "answer" : null;
    const r = await py.run(space, check.code, { ask, with: stage.code?.v || stage.template?.v || stage.solution?.v || "" });
    if (!r.ok) { bad(lineOf(r.error, check.n), `the check fails: ${lastOf(r.error)}`); continue; }
    entry.checks = (entry.checks || 0) + 1;
    if (ask) {
      const room = stage.tol !== undefined ? stage.tol : stage.rtol * Math.abs(stage.answer);
      if (!Number.isFinite(r.answer)) bad(check.n, "the check computes no answer: end with answer = …");
      else if (Math.abs(r.answer - stage.answer) > room) bad(check.n, `the check computes ${Number(r.answer.toPrecision(6))} and the question expects ${stage.answer} within ${room}`);
      else entry.answer = Number(r.answer.toPrecision(12));
    }
  }
  await py.drop(space);
  return { entry, made };
}
const warm = (stage) => /\borange\b/i.test(JSON.stringify(stage.note || ""));

export async function prove({ course, stages, every, dir, all = false, say, note }) {
  const proof = loadProof(dir), own = new Set(every.map((s) => s.id));
  for (const id of Object.keys(proof.stages)) if (!own.has(id)) delete proof.stages[id];
  const todo = stages.filter((stage) => hasPython(stage) && (all || proof.stages[stage.id]?.h !== codeHash(stage)));
  const kept = stages.filter(hasPython).length - todo.length;
  if (!todo.length) { saveProof(dir, proof); return { ran: 0, kept }; }
  let py;
  try { py = interpreter(); proof.by = await py.versions(); }
  catch (error) { return { ran: 0, kept, waiting: todo.length, failed: String(error.message || error) }; }
  for (const stage of todo) {
    const { entry } = await proveStage(py, stage, say, note);
    if (entry.bad) delete proof.stages[stage.id]; else proof.stages[stage.id] = entry;
    saveProof(dir, proof);
  }
  await py.end();
  return { ran: todo.length, kept };
}
