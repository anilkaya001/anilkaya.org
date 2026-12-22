import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { FIXTURES, ROOT, folder, lineOf, madeUp, planted, press, scratch } from "./lib/lab-press.mjs";
import { WRONG } from "./lib/lab-wrong.mjs";

const from = performance.now();
let checks = 0;
const ok = (value, message) => { checks++; assert.ok(value, message); };
const same = (a, b, message) => { checks++; assert.deepEqual(a, b, message); };
const clean = (found, message) => { checks++; assert.deepEqual(found, [], message); };
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");
const json = (file) => JSON.parse(read(file));
const P = await press();

const list = (value) => (Array.isArray(value) ? value : [value]);
const firstChange = (a, b) => { const x = a.split("\n"), y = b.split("\n"); let i = 0; while (i < y.length && x[i] === y[i]) i++; return i + 1; };
function table(press) {
  const { dir, files } = madeUp(), wrong = [];
  const whole = press.readCourse(files, dir);
  if (whole.problems.length) wrong.push(`the course that is right: ${whole.problems[0].text}`);
  for (const row of WRONG) {
    const file = path.join(dir, row.in), text = files[file] ?? "", next = row.from ? text.replace(row.from, () => row.to) : row.to;
    if (row.from && (next === text || (typeof row.from === "string" && text.split(row.from).length !== 2))) { wrong.push(`${row.what}: the edit does not apply once`); continue; }
    const got = press.readCourse({ ...files, [file]: next }, dir).problems, says = list(row.says);
    const line = row.at ? lineOf(next, row.at) : row.from ? firstChange(text, next) : 1;
    if (got.length !== says.length) wrong.push(`${row.what}: ${says.length} reasons were due, here are ${got.length}: ${got.map((p) => p.text).join(" / ")}`);
    else if (!says.every((re) => got.some((p) => re.test(p.text)))) wrong.push(`${row.what}: refused for another reason: ${got.map((p) => p.text).join(" / ")}`);
    else { const own = got.find((p) => says[0].test(p.text)); if (path.basename(own.file) !== row.in || own.line !== line) wrong.push(`${row.what}: said at ${path.basename(own.file)}:${own.line}, not ${row.in}:${line}`); }
  }
  return wrong;
}

clean(table(P), "every wrong file is refused for its own reason, at its own line, and the right one is not");
ok(WRONG.length >= 65, `${WRONG.length} ways to write a lesson wrongly`);

const RULES = [
  ["a sentence of 27 words", "read", "On none.", `${"On none of the four days that were written down did the shop sell the number of loaves that the mean would have you believe it sold"}.`, /27 words/],
  ["we", "read", "On none.", "We say on none.", /\bwe\b/i],
  ["a word that sells", "read", "On none.", "Obviously on none.", /obviously/i],
  ["an American ending", "read", "On none.", "Minimize the cost.", /minimise/i],
  ["an exclamation mark", "read", "On none.", "On none!", /exclamation/],
  ["an em dash", "read", "On none.", "On none \u2014 not one.", /em dash/],
  ["a hyphen for a minus", "read", "On none.", "The change was -3 loaves.", /minus/],
  ["a number without its zero", "read", "On none.", "The change was .5 loaves.", /zero/],
  ["thousands without a comma", "read", "On none.", "It sold 12000 loaves.", /comma/],
  ["no statement", "read", "::: statement The mean pays least", "::: example The mean pays least", /statement block is missing/],
  ["nothing to use it for", "read", /::: pitfall One day[\s\S]*?:::\n\n::: practice What to write[\s\S]*?:::\n/, "The cost is [@student1908].\n", /example, a pitfall or a practice/],
  ["a choice without its reason", "quiz", " :: The mean uses every day, and one of them changed.", "", /this choice has no reason/],
  ["a challenge without its solution", "codechallenge", /```python solution[\s\S]*?```\n/, "", /needs a ```python solution/],
  ["random numbers without a seed", "code", "np.random.default_rng(4)", "np.random.default_rng()", /without a seed/],
  ["a library nobody imported", "code", "import numpy as np\n\nrng", "rng", /never imports it: import numpy/],
  ["a line of 77 characters", "code", "print(f\"mean {y.mean():.2f}\")", `# ${"x".repeat(75)}\nprint(f"mean {y.mean():.2f}")`, /a line of 77 characters: 76 is the most/],
  ["a dial that starts between two steps", "interactive", "5 to 95 by 5 | 85", "5 to 95 by 5 | 87", /no step from 5 by 5/],
  ["a dial that never arrives", "interactive", "5 to 95 by 5 | 85", "5 to 94 by 5 | 85", /never reaches 94/],
  ["an old name on a new question", "quiz", "minutes: 3\n", "minutes: 3\nvariant: old-name\n", /variant: is for questions that were moved/],
  ["a new lesson with a heading", "read", "minutes: 7\n", "minutes: 7\nheading: Another title\n", /heading: is for lessons that were moved/],
];
const SPREAD_RULES = [
  ["a match with three pairs", "match", "$n$ => how many people were asked\n", "", /four to six pairs, here are 3/],
  ["a number nobody computed", "numeric", /```python check[\s\S]*?```\n/, "", /check block that computes answer/],
];
function rules(press) {
  const { dir, files } = madeUp(), wrong = [];
  const judge = (all) => press.readCourse(all, dir).course.modules.flatMap((m) => m.stages).flatMap((stage) => [...press.plainRules(stage), ...press.newRules(stage).problems].map((p) => ({ ...p, type: stage.type })));
  const base = judge(files);
  if (base.length) wrong.push(`the lessons that are right: ${base[0].text}`);
  for (const [rows, name] of [[RULES, "01-madeup-mean.md"], [SPREAD_RULES, "02-madeup-spread.md"]]) for (const [what, type, a, b, says] of rows) {
    const file = path.join(dir, name), next = files[file].replace(a, () => b);
    if (next === files[file]) { wrong.push(`${what}: the edit does not apply`); continue; }
    const got = judge({ ...files, [file]: next });
    if (got.length !== 1) wrong.push(`${what}: one reason was due, here are ${got.length}: ${got.map((p) => p.text).join(" / ")}`);
    else if (!says.test(got[0].text) || got[0].type !== type) wrong.push(`${what}: refused for another reason: ${got[0].text}`);
  }
  return wrong;
}
clean(rules(P), "a new lesson keeps every rule of the words, the code and the questions");
console.log(checks, Math.round(performance.now() - from), "ms");
