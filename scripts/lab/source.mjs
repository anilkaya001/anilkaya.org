import { isFence, readBlocks, readFence, readInline, splitOutside, strip, walk } from "./markdown.mjs";

export const TYPES = Object.freeze(["read", "code", "interactive", "codechallenge", "quiz", "multi", "truefalse", "numeric", "fillblank", "case", "match"]);
export const QUESTIONS = Object.freeze(["quiz", "multi", "truefalse", "numeric", "fillblank"]);
export const GRADED = Object.freeze([...QUESTIONS, "codechallenge", "case", "match"]);
export const LEVELS = Object.freeze(["core", "applied", "advanced"]);
export const COURSE_LEVELS = Object.freeze(["Beginner", "Intermediate", "Advanced", "Expert"]);
export const POINTS = Object.freeze({ read: 5, code: 10, interactive: 10, quiz: 15, truefalse: 10, fillblank: 15, numeric: 20, multi: 20, codechallenge: 20, case: 15, match: 15 });
export const STAGE_ID = /^[a-z0-9][a-z0-9-]{2,95}$/;
export const SKILL_ID = /^[a-z0-9]+\.[a-z0-9][a-z0-9-]{1,95}$/;
const NAME = /^[a-z][a-z0-9-]*$/;
const NUMBER = /^[+-]?(\d+(\.\d+)?|\.\d+)(e[+-]?\d+)?$/i;
const SETTINGS = Object.freeze(["skills", "minutes", "level", "figure", "points", "param", "heading", "variant"]);
const KEYS = Object.freeze({
  quiz: ["hint", "explain"], multi: ["hint", "explain"], truefalse: ["answer", "hint", "explain"],
  numeric: ["answer", "tol", "rtol", "unit", "hint", "explain"], fillblank: ["accept", "hint", "explain", "lead"],
  codechallenge: ["hint", "success"], case: ["step", "explain"], match: [],
});
const ALL_KEYS = new Set([...Object.values(KEYS).flat(), ...SETTINGS]);
const CHOICE = /^\s*-\s*\[([ xX]?)\]\s*(.*)$/;
const KEY = /^([a-z]+):(\s+(.*))?$/;
const LOUD = /^([A-Z][A-Za-z]*):(?=\s|$)/;
function quietly(row, allowed, say) {
  const m = LOUD.exec(row.s), name = m ? m[1].toLowerCase() : "";
  if (!m || !allowed.includes(name)) return row;
  say(row.n, `${m[1]}: is written in small letters, ${name}:`);
  return { ...row, s: `${name}${row.s.slice(m[1].length)}` };
}

export const linesOf = (text) => text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").split("\n").map((s, i) => ({ s, n: i + 1 }));
export function numberOf(text) {
  const plain = String(text).trim().replace(/\u2212/g, "-").replace(/(?<=\d),(?=\d{3}(\D|$))/g, "");
  return NUMBER.test(plain) ? Number(plain) : NaN;
}

function reporter(file) {
  const problems = [];
  const say = (line, text) => { if (!problems.some((p) => p.line === line && p.text === text)) problems.push({ file, line, text }); };
  return { problems, say };
}

const MARKED = /[$`<>]|\*\*|\[@|\]\(/;
function frontMatter(lines, say, allowed, needed) {
  const meta = { at: {} };
  if (lines[0]?.s.trim() !== "---") { say(1, "the file starts with --- and its settings"); return { meta, next: 0 }; }
  let k = 1;
  for (; k < lines.length && lines[k].s.trim() !== "---"; k++) {
    const row = quietly(lines[k], allowed, say);
    if (!row.s.trim()) continue;
    const m = /^([a-z]+):\s*(.*)$/.exec(row.s);
    if (!m) { say(row.n, `"${row.s.trim()}" is not a setting: write name: value`); continue; }
    if (!allowed.includes(m[1])) { say(row.n, `there is no setting "${m[1]}" here: ${allowed.join(", ")}`); continue; }
    if (m[1] in meta) say(row.n, `${m[1]} is written twice`);
    if (!m[2].trim()) say(row.n, `${m[1]} is empty`);
    if (MARKED.test(m[2])) say(row.n, `${m[1]}: is plain words, without a formula or a mark`);
    meta[m[1]] = m[2].trim(); meta.at[m[1]] = row.n;
  }
  if (k >= lines.length) say(1, "the settings at the top never close with ---");
  for (const name of needed) if (!(name in meta)) say(1, `the setting ${name}: is missing`);
  return { meta, next: k + 1 };
}

function sections(lines, from, say, mark) {
  const out = [];
  let fence = "", current = null;
  for (let k = from; k < lines.length; k++) {
    const row = lines[k];
    const f = /^\s*(`{3,})\s*(.*?)\s*$/.exec(row.s);
    if (f) fence = fence ? (!f[2] && f[1].length >= fence.length ? "" : fence) : f[1];
    if ((!fence || /^=== \S+ \| /.test(row.s)) && /^===/.test(row.s)) {
      if (fence) { say(row.n, "a ``` block above this line never closes"); fence = ""; }
      const m = /^===\s+(\S+)\s+\|\s*(.*?)\s+\|\s*(.*?)\s*$/.exec(row.s);
      if (!m) say(row.n, `"${row.s.trim()}" does not open a ${mark}: write === ${mark === "skill" ? "skill" : "type"} | id | title`);
      current = { kind: m ? m[1] : "", id: m ? m[2] : "", title: m ? m[3] : "", n: row.n, body: [] };
      out.push(current);
      continue;
    }
    if (current) current.body.push(row);
    else if (row.s.trim()) say(row.n, `words before the first ${mark}: every ${mark} opens with ===`);
  }
  return out;
}

function settingsOf(section, say, allowed) {
  const set = { at: {} }, params = [];
  let k = 0;
  while (k < section.body.length && !section.body[k].s.trim()) k++;
  if (k > 0 && section.body[k]) say(section.n, "the settings stand on the lines right under ===");
  for (; k < section.body.length && section.body[k].s.trim(); k++) {
    const row = quietly(section.body[k], allowed, say), m = /^([a-z]+):\s*(.*)$/.exec(row.s);
    if (!m) { say(row.n, `"${row.s.trim().slice(0, 50)}" stands among the settings: leave an empty line before the text`); break; }
    if (!allowed.includes(m[1])) { say(row.n, `there is no setting "${m[1]}": ${allowed.join(", ")}`); continue; }
    if (m[1] === "param") { params.push({ text: m[2], n: row.n }); continue; }
    if (m[1] in set) say(row.n, `${m[1]} is written twice`);
    if (!m[2].trim()) say(row.n, `${m[1]} is empty`);
    set[m[1]] = m[2].trim(); set.at[m[1]] = row.n;
  }
  return { set, params, body: section.body.slice(k) };
}

function paramOf({ text, n }, say) {
  const parts = text.split("|").map((part) => part.trim());
  const range = /^(\S+)\s+to\s+(\S+)\s+by\s+(\S+)$/.exec(parts[2] || "");
  if (parts.length !== 4 || !range) { say(n, "a slider is: param: name | label | from to to by step | start"); return null; }
  const [min, max, step] = range.slice(1).map(numberOf), value = numberOf(parts[3]);
  if (!/^[A-Za-z_]\w*$/.test(parts[0])) say(n, `"${parts[0]}" cannot be the name of a slider: letters, digits and _`);
  if (!parts[1]) say(n, "a slider needs a label");
  if (![min, max, step, value].every(Number.isFinite)) { say(n, "a slider's from, to, step and start are numbers"); return null; }
  if (!(min < max)) say(n, `the slider runs from ${min} to ${max}: the first must be smaller`);
  if (!(step > 0)) say(n, "the step of a slider is above zero");
  if (value < min || value > max) say(n, `the slider starts at ${value}, outside ${min} to ${max}`);
  return { name: parts[0], label: parts[1], min, max, step, value, n };
}

function pieces(given, say, spec) {
  const out = [];
  let k = 0, coded = false;
  const body = given.map((row) => { if (isFence(row)) coded = !coded; return coded ? row : quietly(row, spec.keys, say); });
  const special = (row) => isFence(row) || (spec.choices && CHOICE.test(row.s)) || (spec.pairs && !/^\s*\|/.test(row.s) && splitOutside(row.s, "=>")[1] !== null) || keyOf(row);
  const keyOf = (row) => KEY.exec(row.s);
  while (k < body.length) {
    const row = body[k];
    if (!row.s.trim()) { k++; continue; }
    if (isFence(row)) { const got = readFence(body, k, say); out.push({ k: "fence", ...got.node }); k = got.next; continue; }
    const key = keyOf(row), choice = spec.choices && CHOICE.exec(row.s), pair = spec.pairs && !/^\s*\|/.test(row.s) ? splitOutside(row.s, "=>") : [0, null];
    if (key || choice || pair[1] !== null) {
      const rows = [{ s: key ? key[3] || "" : choice ? choice[2] : row.s, n: row.n }];
      k++;
      while (k < body.length && body[k].s.trim() && !special(body[k])) rows.push(body[k++]);
      if (key) {
        if (!ALL_KEYS.has(key[1])) say(row.n, `there is no "${key[1]}:" in a ${spec.type}${spec.keys.length ? `: ${spec.keys.join(", ")}` : ""}`);
        else if (!spec.keys.includes(key[1])) say(row.n, `${key[1]}: does not belong to a ${spec.type}`);
        if (!key[3]?.trim()) say(row.n, `${key[1]}: is empty`);
        out.push({ k: "key", key: key[1], rows, n: row.n });
      } else if (choice) {
        if (!/^\s*- \[[ x]\] \S/.test(row.s)) say(row.n, "a choice is written - [ ] words, or - [x] words when it is right");
        out.push({ k: "choice", right: /x/i.test(choice[1]), rows, n: row.n });
      } else out.push({ k: "pair", rows, n: row.n });
      continue;
    }
    const rows = [];
    let box = false;
    while (k < body.length && (box || !special(body[k]) || (rows.length && /^\s*\|/.test(body[k].s)))) {
      if (/^\s*:::\s*[a-z]/.test(body[k].s)) box = true; else if (body[k].s.trim() === ":::") box = false;
      rows.push(body[k++]);
    }
    out.push({ k: "text", rows, n: row.n });
  }
  return out;
}

const joined = (rows) => rows.map((row, i) => ({ s: i ? row.s.trim() : row.s, n: row.n }));
const plainRow = (rows) => strip(rows.map((row) => row.s).join(" "));

function choiceOf(piece, say) {
  const text = piece.rows.map((row) => row.s.trim()).join("\n"), [head, why] = splitOutside(text, " :: ");
  const rowsOf = (part, from) => part.split("\n").map((s, i) => ({ s, n: piece.n + from + i }));
  const extra = why !== null && splitOutside(why, " :: ")[1] !== null;
  if (extra) say(piece.n, "two :: in one choice: the words, then :: and one reason");
  return { right: piece.right, c: readInline(rowsOf(head, 0), say), why: why === null ? null : readInline(rowsOf(why, head.split("\n").length - 1), say), n: piece.n };
}

const FORM = "each on a line of its own, - [ ] words :: the reason, and - [x] when it is right";
function apart(choices, say) {
  const seen = new Map();
  for (const c of choices) { const text = JSON.stringify(c.c).replace(/"n":\d+/g, ""); if (seen.has(text)) say(c.n, `this choice stands already on line ${seen.get(text)}`); else seen.set(text, c.n); }
}

function readBody(stage, body, say) {
  const { type } = stage;
  const python = (list, role) => list.filter((f) => f.lang === "python" && f.role === role);
  const takeChecks = (list) => {
    stage.checks = python(list, "check").map((f) => ({ code: f.v, n: f.from }));
    for (const f of list) {
      if (f.lang === "python" && f.role && !["check", ...(type === "codechallenge" ? ["starter", "tests", "solution"] : [])].includes(f.role)) say(f.n, `python ${f.role} does not belong to a ${type}`);
      if (f.lang && !["python", "text"].includes(f.lang)) say(f.n, `\`\`\`${f.lang} is not known: python, python check or text`);
      if (f.lang === "python" && !f.v.trim()) say(f.n, "an empty python block");
    }
  };

  const inBoxes = (blocks) => walk(blocks, (node) => { if (node.t === "box") for (const b of node.body) if (b.t === "pre") {
    if (b.lang && !["python", "text"].includes(b.lang)) say(b.n, `\`\`\`${b.lang} is not known: python, python check or text`);
    if (b.lang === "python" && b.role && b.role !== "check") say(b.n, `python ${b.role} does not belong into a block`);
  } });

  if (type === "read" || type === "code" || type === "interactive") {
    const blocks = readBlocks(body, say);
    inBoxes(blocks);
    const fences = blocks.filter((b) => b.t === "pre");
    let coded = false;
    body.forEach((row, i) => {
      if (isFence(row)) coded = !coded;
      const key = !coded && (!i || !body[i - 1].s.trim() || KEY.test(body[i - 1].s)) ? KEY.exec(row.s) : null;
      if (key && ALL_KEYS.has(key[1])) say(row.n, `${key[1]}: does not belong ${SETTINGS.includes(key[1]) ? "here: the settings end at the first empty line" : `to a ${type}`}`);
    });
    takeChecks(fences);
    walk(blocks, (node) => { if (node.t === "box") for (const b of node.body) if (b.t === "pre" && b.lang === "python" && b.role === "check") { stage.checks.push({ code: b.v, n: b.from }); node.body = node.body.filter((x) => x !== b); } });
    const shown = blocks.filter((b) => !(b.t === "pre" && b.lang === "python" && b.role === "check"));
    if (type === "read") {
      if (!shown.length) say(stage.n, "a read without words");
      stage.body = shown;
      return;
    }
    const runs = shown.filter((b) => b.t === "pre" && b.lang === "python" && !b.role);
    if (runs.length !== 1) say(runs[1]?.n || stage.n, `a ${type} has exactly one python block, here are ${runs.length}`);
    const at = shown.indexOf(runs[0]);
    stage.note = at < 0 ? shown : shown.slice(0, at);
    stage.after = at < 0 ? [] : shown.slice(at + 1).filter((b) => !runs.includes(b));
    if (!stage.note.length) say(stage.n, `a ${type} needs words before its python block`);
    if (runs[0]) stage[type === "code" ? "code" : "template"] = { v: runs[0].v, n: runs[0].from };
    if (type === "interactive" && runs[0]) {
      const names = new Set(stage.params.map((p) => p.name));
      for (const p of stage.params) if (!runs[0].v.includes(`{{${p.name}}}`)) say(p.n, `the code never uses {{${p.name}}}`);
      for (const m of runs[0].v.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)) {
        const line = runs[0].from + runs[0].v.slice(0, m.index).split("\n").length - 1;
        if (!/^\{\{\w+\}\}$/.test(m[0])) { if (/^\w+$/.test(m[1])) say(line, `write {{${m[1]}}} without spaces`); }
        else if (!names.has(m[1])) say(line, `{{${m[1]}}} is not a slider of this stage`);
      }
    }
    return;
  }

  const spec = { type, keys: KEYS[type], choices: ["quiz", "multi", "case"].includes(type), pairs: type === "match" };
  const parts = pieces(body, say, spec);
  const fences = parts.filter((p) => p.k === "fence");
  takeChecks(fences);
  const shown = parts.filter((p) => !(p.k === "fence" && p.lang === "python"));
  const keys = shown.filter((p) => p.k === "key"), choices = shown.filter((p) => p.k === "choice"), pairs = shown.filter((p) => p.k === "pair");
  const firstSpecial = shown.findIndex((p) => p.k !== "text" && p.k !== "fence");
  const opening = (firstSpecial < 0 ? shown : shown.slice(0, firstSpecial));
  const late = firstSpecial < 0 ? [] : shown.slice(firstSpecial).filter((p) => p.k === "text" || p.k === "fence");
  const wordsOf = (list) => list.flatMap((p) => (p.k === "fence" ? [{ ...p, t: "pre" }] : readBlocks(p.rows, say)));
  const one = (name, needed) => {
    const found = keys.filter((p) => p.key === name);
    if (found.length > 1) say(found[1].n, `${name}: is written twice`);
    if (!found.length && needed) say(stage.n, `a ${type} needs ${name}:`);
    return found[0] || null;
  };
  const inlineOf = (piece) => (piece ? readInline(joined(piece.rows), say) : null);
  const prompt = wordsOf(opening);

  if (type === "case") {
    stage.note = prompt;
    if (!prompt.length) say(stage.n, "a case opens with its situation");
    stage.steps = [];
    let step = null;
    for (const p of shown.slice(Math.max(0, firstSpecial))) {
      if (firstSpecial < 0) break;
      if (p.k === "key" && p.key === "step") { step = { prompt: inlineOf(p), choices: [], explain: null, n: p.n }; stage.steps.push(step); }
      else if (!step) { say(p.n, "this stands before the first step:"); }
      else if (p.k === "choice") step.choices.push(choiceOf(p, say));
      else if (p.k === "key" && p.key === "explain") { if (step.explain) say(p.n, "explain: is written twice in this step"); step.explain = inlineOf(p); }
      else if (p.k === "text" || p.k === "fence") say(p.n, "words between the steps: put them into the situation, the step or its explain:");
    }
    if (stage.steps.length < 2) say(stage.n, `a case has two decisions or more, here ${stage.steps.length === 1 ? "is 1" : `are ${stage.steps.length}`}`);
    for (const s of stage.steps) {
      const right = s.choices.filter((c) => c.right).length;
      if (s.choices.length < 2) say(s.n, `a step has two choices or more, here ${s.choices.length === 1 ? "is 1" : `are ${s.choices.length}: ${FORM}`}`);
      apart(s.choices, say);
      if (right !== 1) say(s.n, `a step has one right choice, here ${right ? `are ${right}` : "is none"}`);
      if (!s.explain) say(s.n, "a step needs explain:");
    }
    return;
  }

  for (const p of late) say(p.n, "these words stand after the answers: put them into the question or into explain:");

  if (type === "codechallenge") {
    stage.note = prompt;
    if (!prompt.length) say(stage.n, "a codechallenge opens with its task");
    for (const role of ["starter", "tests", "solution"]) {
      const found = python(fences, role);
      if (found.length > 1) say(found[1].n, `python ${role} is written twice`);
      if (found[0]) stage[role] = { v: found[0].v, n: found[0].from };
      else if (role !== "solution") say(stage.n, `a codechallenge needs a \`\`\`python ${role} block`);
    }
    for (const f of python(fences, "")) say(f.n, "say which block this is: ```python starter, tests, solution or check");
    if (stage.tests && !/\bassert\b/.test(stage.tests.v)) say(stage.tests.n, "the tests assert nothing");
    stage.hints = keys.filter((p) => p.key === "hint").map((p) => ({ c: inlineOf(p), n: p.n }));
    if (!stage.hints.length || stage.hints.length > 3) say(stage.n, `a codechallenge has one to three hints, here are ${stage.hints.length}`);
    stage.success = inlineOf(one("success", true));
    return;
  }

  for (const f of python(fences, "")) say(f.n, `a ${type} shows no python: use \`\`\`text for output, or python check`);

  if (type === "match") {
    stage.note = prompt;
    if (!prompt.length) say(stage.n, "a match opens with what is to be matched");
    stage.pairs = pairs.map((p) => {
      const [left, right] = splitOutside(plainRow(p.rows), "=>");
      if (!left.trim() || !right.trim()) say(p.n, "a pair is written left => right");
      return { left: readInline([{ s: left.trim(), n: p.n }], say), right: readInline([{ s: right.trim(), n: p.n }], say), leftText: strip(left), rightText: strip(right), n: p.n };
    });
    if (stage.pairs.length < 3 || stage.pairs.length > 6) say(stage.n, `a match has four to six pairs, here are ${stage.pairs.length}${stage.pairs.length ? "" : ": each on a line of its own, left => right"}`);
    for (const side of ["leftText", "rightText"]) {
      const seen = new Map();
      for (const p of stage.pairs) { if (seen.has(p[side])) say(p.n, `"${p[side]}" stands on two lines: every ${side === "leftText" ? "left" : "right"} side belongs to one pair`); seen.set(p[side], p.n); }
    }
    return;
  }

  stage.prompt = prompt;
  if (!prompt.length) say(stage.n, `a ${type} without a question`);
  stage.hints = keys.filter((p) => p.key === "hint").map((p) => ({ c: inlineOf(p), n: p.n }));
  if (!stage.hints.length) say(stage.n, `a ${type} needs hint:`);
  stage.explain = inlineOf(one("explain", true));
  if (type === "quiz" || type === "multi") {
    stage.choices = choices.map((p) => choiceOf(p, say));
    const right = stage.choices.filter((c) => c.right).length;
    if (stage.choices.length < 2) say(stage.n, `a ${type} has two choices or more, here ${stage.choices.length === 1 ? "is 1" : `are ${stage.choices.length}: ${FORM}`}`);
    apart(stage.choices, say);
    if (type === "quiz" && right !== 1) say(stage.choices[0]?.n || stage.n, `a quiz has one right choice, here ${right ? `are ${right}` : "is none"}`);
    if (type === "multi" && right < 2) say(stage.choices[0]?.n || stage.n, `a multi has two right choices or more, here ${right ? "is 1" : "is none"}`);
    return;
  }
  const answer = type === "fillblank" ? null : one("answer", true);
  if (type === "truefalse") {
    const text = answer ? plainRow(answer.rows) : "";
    if (answer && !/^(true|false)$/.test(text)) say(answer.n, `answer: is true or false, not "${text}"`);
    stage.answer = text === "true";
    return;
  }
  if (type === "numeric") {
    const value = (piece, name) => {
      if (!piece) return undefined;
      const number = numberOf(plainRow(piece.rows));
      if (!Number.isFinite(number)) say(piece.n, `${name}: "${plainRow(piece.rows)}" is not a number`);
      return number;
    };
    const tol = one("tol", false), rtol = one("rtol", false), unit = one("unit", false);
    stage.answer = value(answer, "answer"); stage.tol = value(tol, "tol"); stage.rtol = value(rtol, "rtol");
    stage.unit = unit ? plainRow(unit.rows) : undefined;
    if (!tol && !rtol) say(stage.n, "a numeric needs tol: or rtol:");
    if (tol && rtol) say(rtol.n, "tol: or rtol:, not both");
    for (const [piece, v, name] of [[tol, stage.tol, "tol"], [rtol, stage.rtol, "rtol"]]) if (piece && !(v >= 0)) say(piece.n, `${name}: must not be below zero`);
    return;
  }
  const blanks = opening.flatMap((p) => (p.rows || []).map((row) => (row.s.match(/_{3,}/g) || []).length)).reduce((a, b) => a + b, 0);
  if (blanks !== 1 || !opening.some((p) => (p.rows || []).some((row) => /(^|[^_])___([^_]|$)/.test(row.s)))) say(stage.n, `a fillblank has exactly one ___ in its question, here are ${blanks}`);
  const accept = one("accept", true);
  stage.accept = accept ? plainRow(accept.rows).split("|").map(strip).filter(Boolean) : [];
  if (accept && !stage.accept.length) say(accept.n, "accept: a | b | c, at least one answer");
  stage.lead = inlineOf(one("lead", false));
}

export function readModule(text, file) {
  const { problems, say } = reporter(file);
  const lines = linesOf(text);
  const { meta, next } = frontMatter(lines, say, ["course", "module", "title", "summary"], ["course", "module", "title", "summary"]);
  const name = file.split("/").pop(), own = /^(\d{2})-([a-z0-9-]+)\.md$/.exec(name);
  if (!own) say(1, `${name}: a module file is named NN-module.md`);
  else {
    if (meta.module && own[2] !== meta.module) say(meta.at.module, `module: ${meta.module} stands in a file named for ${own[2]}`);
    const place = /^(\d+) · \S/.exec(meta.title || "");
    if (meta.title && (!place || Number(place[1]) !== Number(own[1]))) say(meta.at.title, `the title begins with the module's place: ${Number(own[1])} · Words`);
  }
  if (meta.course && !NAME.test(meta.course)) say(meta.at.course, "a course id is lower-case letters");
  const module = { file, course: meta.course || "", id: meta.module || "", title: meta.title || "", summary: meta.summary || "", place: own ? Number(own[1]) : 0, at: meta.at, stages: [] };
  const seen = new Map();
  for (const section of sections(lines, next, say, "stage")) {
    const stage = { type: section.kind, id: section.id, title: section.title, n: section.n, file };
    if (!TYPES.includes(stage.type)) { if (stage.type) say(section.n, `there is no stage type "${stage.type}": ${TYPES.join(", ")}`); continue; }
    if (!STAGE_ID.test(stage.id)) say(section.n, `"${stage.id}" is no id: lower-case letters, digits and hyphens`);
    if (seen.has(stage.id)) say(section.n, `the id ${stage.id} stands already on line ${seen.get(stage.id)}`);
    seen.set(stage.id, section.n);
    if (!stage.title) say(section.n, "a stage needs a title");
    stage.titleInline = readInline([{ s: stage.title, n: section.n }], say);
    const { set, params, body } = settingsOf(section, say, SETTINGS);
    for (const name of ["skills", "minutes"]) if (!(name in set)) say(section.n, `${stage.id || "this stage"} needs ${name}:`);
    stage.at = set.at;
    stage.skills = (set.skills || "").split(",").map(strip).filter(Boolean);
    if (stage.skills.length > 2) say(set.at.skills, `one or two skills a stage, here are ${stage.skills.length}`);
    if (new Set(stage.skills).size !== stage.skills.length) say(set.at.skills, "the same skill twice");
    stage.minutes = Number(set.minutes);
    if ("minutes" in set && !(Number.isInteger(stage.minutes) && stage.minutes >= 1 && stage.minutes <= 35)) say(set.at.minutes, `minutes: ${set.minutes} is not a whole number from 1 to 35`);
    stage.level = set.level || LEVELS[0];
    if ("level" in set && !LEVELS.includes(set.level)) say(set.at.level, `level: ${set.level} is none of ${LEVELS.join(", ")}`);
    if ("points" in set) {
      stage.points = Number(set.points);
      if (!Number.isSafeInteger(stage.points) || stage.points < 0 || stage.points > 100) say(set.at.points, `points: ${set.points} is not a whole number from 0 to 100`);
      else if (stage.points === POINTS[stage.type]) say(set.at.points, `points: ${stage.points} is what a ${stage.type} gives anyway: leave it out`);
    }
    if ("figure" in set) {
      const figure = /^([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(set.figure);
      if (!figure) say(set.at.figure, `figure: ${set.figure} is written film/picture`);
      else stage.figure = { film: figure[1], picture: figure[2] };
      if (stage.type !== "read") say(set.at.figure, "a figure stands beside a read");
    }
    if ("heading" in set) { stage.heading = readInline([{ s: set.heading, n: set.at.heading }], say); if (stage.type !== "read") say(set.at.heading, "heading: belongs to a read"); }
    if ("variant" in set) { stage.variant = set.variant; if (!GRADED.includes(stage.type) || !/^[a-z0-9-]+$/.test(set.variant)) say(set.at.variant, "variant: keeps the old name of a graded stage and nothing else"); }
    stage.params = params.map((p) => paramOf(p, say)).filter(Boolean);
    if (stage.type === "interactive" && !params.length) say(section.n, "an interactive needs one param: or more");
    if (stage.type !== "interactive" && params.length) say(params[0].n, "param: belongs to an interactive");
    if (new Set(stage.params.map((p) => p.name)).size !== stage.params.length) say(section.n, "two sliders have the same name");
    readBody(stage, body, say);
    module.stages.push(stage);
  }
  if (!module.stages.length) say(lines.length, "a module without a stage");
  return { module, problems };
}

export function readSkills(text, file, course) {
  const { problems, say } = reporter(file);
  const lines = linesOf(text), skills = [], seen = new Map();
  for (const section of sections(lines, 0, say, "skill")) {
    if (section.kind && section.kind !== "skill") say(section.n, `here stand skills only: === skill | ${course}.name | Title`);
    if (!SKILL_ID.test(section.id) || section.id.split(".")[0] !== course) say(section.n, `"${section.id}" is no skill of this course: ${course}.name`);
    if (seen.has(section.id)) say(section.n, `the skill ${section.id} stands already on line ${seen.get(section.id)}`);
    seen.set(section.id, section.n);
    if (!section.title) say(section.n, "a skill needs a title");
    const cut = section.body.findIndex((row) => /^---\s*v?\d/.test(row.s));
    const head = { ...section, body: cut < 0 ? section.body : section.body.slice(0, cut) };
    const { set } = settingsOf(head, say, ["practice", "diagnostic", "risk", "after"]);
    for (const name of ["practice", "diagnostic", "risk"]) { if (!(name in set)) say(section.n, `${section.id} needs ${name}:`); else if (MARKED.test(set[name])) say(set.at[name], `${name}: is plain words, without a formula or a mark`); }
    const skill = { id: section.id, course, title: section.title, practice: set.practice || "", diagnostic: set.diagnostic || "", risk: set.risk || "", after: set.after ? set.after.split(",").map(strip) : null, at: set.at, n: section.n, file, variants: [] };
    if (cut >= 0) {
      let current = null;
      for (const row of section.body.slice(cut)) {
        const m = /^---\s*(\S+)\s*(.*)$/.exec(row.s);
        if (m) {
          current = { id: m[1], n: row.n, body: [] };
          if (m[2]) say(row.n, "nothing stands after --- v1");
          if (current.id !== `v${skill.variants.length + 1}`) say(row.n, `the three questions are --- v1, --- v2, --- v3 in this order, not ${current.id}`);
          skill.variants.push(current);
        } else current.body.push(row);
      }
      if (skill.variants.length !== 3) say(section.n, `${section.id} has ${skill.variants.length} questions, not three`);
      skill.variants = skill.variants.map((v) => { const stage = { type: "quiz", id: `${section.id}:${v.id}`, n: v.n, file, variantId: v.id }; readBody(stage, v.body, say); for (const c of stage.checks || []) say(c.n, "python under a question of a skill is never run: compute the number in a lesson's check"); return stage; });
    }
    skills.push(skill);
  }
  if (!skills.length) say(1, "a course without skills");
  const own = new Set(skills.map((skill) => skill.id));
  for (const skill of skills) for (const id of skill.after || []) if (id === skill.id || (id.startsWith(`${course}.`) && !own.has(id))) say(skill.at.after, id === skill.id ? `after: ${id} cannot rest on itself` : `after: names ${id}, and this course has no such skill`);
  return { skills, problems };
}

export function readRefs(text, file) {
  const { problems, say } = reporter(file), refs = [], seen = new Map();
  for (const row of linesOf(text)) {
    const s = row.s.trim();
    if (!s || /^#/.test(s)) continue;
    const parts = s.split("|").map((part) => part.trim());
    if (parts.length !== 6) { say(row.n, `a reference is key | authors | year | title | where | doi, here are ${parts.length} parts`); continue; }
    const [key, authors, year, title, where, doi] = parts;
    if (!/^[a-z][a-z0-9]*$/.test(key)) say(row.n, `"${key}" is no key: lower-case letters and digits`);
    if (seen.has(key)) say(row.n, `the key ${key} stands already on line ${seen.get(key)}`);
    seen.set(key, row.n);
    if (!/^\d{4}$/.test(year)) say(row.n, `"${year}" is no year`);
    for (const [name, value] of [["authors", authors], ["title", title], ["where", where]]) if (!value) say(row.n, `${key} has no ${name}`);
    const link = doi.replace(/^https:\/\/doi\.org\//, "");
    if (!/^10\.\d{4,9}\/\S+$/.test(link) && !/^https:\/\/\S+$/.test(doi)) say(row.n, `"${doi}" is no DOI: 10.xxxx/yyyy, or an https address for a work without one`);
    refs.push({ key, authors, year: Number(year), title, where, doi: /^10\./.test(link) ? link : null, href: /^10\./.test(link) ? `https://doi.org/${link}` : doi, n: row.n });
  }
  return { refs, problems };
}

export function readCard(text, file) {
  const { problems, say } = reporter(file);
  const lines = linesOf(text);
  const all = ["course", "slug", "number", "title", "short", "level", "blurb", "tags", "needs", "image"];
  const { meta, next } = frontMatter(lines, say, all, ["course", "slug", "number", "title", "short", "level", "blurb", "tags"]);
  if (meta.slug && !NAME.test(meta.slug)) say(meta.at.slug, `"${meta.slug}" is no address: lower-case letters, digits and hyphens`);
  if (meta.number && !/^\d{2}$/.test(meta.number)) say(meta.at.number, "number: has two digits");
  if (meta.level && !COURSE_LEVELS.includes(meta.level)) say(meta.at.level, `level: ${meta.level} is none of ${COURSE_LEVELS.join(", ")}`);
  if (meta.image && !/^og[\w-]*\.png$/.test(meta.image)) say(meta.at.image, "image: names a picture og-….png in assets/img");
  const outcomes = [];
  for (const row of lines.slice(next)) {
    if (!row.s.trim()) continue;
    const m = /^- (.+)$/.exec(row.s);
    if (!m) { say(row.n, "under the settings stand the outcomes, one - line each"); continue; }
    outcomes.push(strip(m[1]));
  }
  if (outcomes.length < 3) say(lines.length, `a course names three outcomes or more, here are ${outcomes.length}`);
  const list = (value) => (value ? value.split(",").map(strip).filter(Boolean) : []);
  return { card: { file, id: meta.course || "", slug: meta.slug || "", num: meta.number || "", title: meta.title || "", shortTitle: meta.short || "", level: meta.level || "", blurb: meta.blurb || "", tags: list(meta.tags), prerequisites: list(meta.needs), image: meta.image || "og.png", outcomes, at: meta.at }, problems };
}

function nearest(skill, known) {
  const pairs = (text) => new Set([...text.replace(/^[^.]*\./, "")].map((c, i, all) => c + (all[i + 1] || ""))), own = pairs(skill);
  const near = (id) => { const other = pairs(id), both = [...own].filter((x) => other.has(x)).length; return both / (own.size + other.size - both || 1); };
  return known.map((id) => [near(id), id]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([, id]) => id);
}

export function readCourse(files, dir) {
  const problems = [], modules = [];
  const name = (file) => file.split("/").pop();
  const paths = Object.keys(files).sort();
  const course = { dir, card: null, skills: [], refs: [], modules };
  const find = (own) => paths.find((file) => name(file) === own);
  const id = dir.split("/").filter(Boolean).pop();
  const card = find("course.md"), skills = find("skills.md"), refs = find("refs.md");
  if (card) { const got = readCard(files[card], card); course.card = got.card; problems.push(...got.problems); if (got.card.id !== id) problems.push({ file: card, line: got.card.at.course || 1, text: `course: ${got.card.id} stands in the folder ${id}` }); }
  if (skills) { const got = readSkills(files[skills], skills, id); course.skills = got.skills; problems.push(...got.problems); }
  if (refs) { const got = readRefs(files[refs], refs); course.refs = got.refs; course.refsFile = refs; problems.push(...got.problems); }
  course.id = id;
  course.missing = [["course.md", card], ["skills.md", skills]].filter(([, file]) => !file).map(([file]) => file);
  for (const file of paths.filter((path) => /^\d/.test(name(path)) && path.endsWith(".md"))) {
    const got = readModule(files[file], file);
    if (got.module.course && got.module.course !== id) got.problems.push({ file, line: got.module.at.course, text: `course: ${got.module.course} stands in the folder ${id}` });
    modules.push(got.module); problems.push(...got.problems);
  }
  for (const file of paths) if (!/^(\d{2}-[a-z0-9-]+|course|skills|refs)\.md$|^(maths|proof)\.json$/.test(name(file))) problems.push({ file, line: 1, text: "this file does not belong to a course" });
  modules.forEach((module, i) => { if (module.place !== i + 1 && !course.partial) course.gap = course.gap || module; });
  const ids = new Map();
  for (const module of modules) for (const stage of module.stages) {
    if (ids.has(stage.id) && ids.get(stage.id).file !== stage.file) problems.push({ file: stage.file, line: stage.n, text: `the id ${stage.id} stands already in ${name(ids.get(stage.id).file)}` });
    ids.set(stage.id, stage);
  }
  const moduleIds = new Map();
  for (const module of modules) { if (moduleIds.has(module.id)) problems.push({ file: module.file, line: module.at.module || 1, text: `the module ${module.id} stands already in ${name(moduleIds.get(module.id))}` }); moduleIds.set(module.id, module.file); }
  const known = new Set(course.skills.map((skill) => skill.id));
  if (skills) for (const module of modules) for (const stage of module.stages) for (const skill of stage.skills) if (!known.has(skill)) problems.push({ file: stage.file, line: stage.at.skills || stage.n, text: `skills.md has no skill ${skill}, the nearest are ${nearest(skill, [...known]).join(", ")}` });
  const cited = new Map(), defined = new Map(course.refs.map((ref) => [ref.key, ref]));
  for (const module of modules) for (const stage of module.stages) eachInline(stage, (node) => { if (node.t === "cite") for (const key of node.keys) if (!cited.has(key)) cited.set(key, { file: stage.file, n: node.n }); });
  for (const [key, at] of cited) if (!defined.has(key)) problems.push({ file: at.file, line: at.n, text: refs ? `refs.md has no reference ${key}` : `[@${key}]: this course has no refs.md yet` });
  if (refs) for (const ref of course.refs) if (!cited.has(ref.key)) problems.push({ file: refs, line: ref.n, text: `no lesson cites ${ref.key}` });
  for (const module of modules) for (const stage of module.stages) equations(stage, problems);
  return { course, problems };
}

function equations(stage, problems) {
  const names = new Map();
  walk(blocksOf(stage), (node) => {
    if (node.t !== "math" || !node.key) return;
    if (names.has(node.key)) problems.push({ file: stage.file, line: node.n, text: `the formula eq:${node.key} is named already on line ${names.get(node.key)}` });
    names.set(node.key, node.n);
  });
  eachInline(stage, (node) => { if (node.t === "eq" && !names.has(node.key)) problems.push({ file: stage.file, line: node.n, text: `no formula of this lesson is named eq:${node.key}` }); });
}

export function blocksOf(stage) {
  return [stage.body, stage.note, stage.after, stage.prompt].filter(Boolean).flat();
}

export function inlinesOf(stage) {
  const out = [stage.titleInline, stage.heading, stage.explain, stage.success, stage.lead].filter(Boolean);
  for (const c of stage.choices || []) { out.push(c.c); if (c.why) out.push(c.why); }
  for (const h of stage.hints || []) out.push(h.c);
  for (const p of stage.pairs || []) out.push(p.left, p.right);
  for (const s of stage.steps || []) { out.push(s.prompt); if (s.explain) out.push(s.explain); for (const c of s.choices) { out.push(c.c); if (c.why) out.push(c.why); } }
  return out;
}

export function eachInline(stage, visit) {
  walk(blocksOf(stage), visit);
  for (const list of inlinesOf(stage)) walk(list, visit);
}

export function formulasOf(stage) {
  const out = [];
  eachInline(stage, (node) => { if (node.t === "m") out.push({ tex: node.tex, display: false, n: node.n }); if (node.t === "math") out.push({ tex: node.tex, display: true, n: node.n, key: node.key }); });
  return out;
}
