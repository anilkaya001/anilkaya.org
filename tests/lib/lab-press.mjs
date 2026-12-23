import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const FIXTURES = path.join(ROOT, "tests/fixtures-lab");
const PARTS = ["source", "markdown", "compose", "plain-maths", "payload", "build", "pages", "load", "files", "maths-file", "moved", "rules", "words", "places", "prove", "refs", "heal", "spoken", "first-file", "figure", "first"];
const made = [];
process.on("exit", () => { for (const dir of made) rmSync(dir, { recursive: true, force: true }); });
export const scratch = (name = "lab") => { const dir = mkdtempSync(path.join(tmpdir(), `${name}-`)); made.push(dir); return dir; };

export async function press(root = ROOT) {
  const out = { root };
  for (const name of PARTS) Object.assign(out, await import(pathToFileURL(path.join(root, "scripts/lab", `${name}.mjs`)).href));
  return out;
}

export async function planted(file, edits) {
  const root = scratch("planted");
  mkdirSync(path.join(root, "scripts"));
  cpSync(path.join(ROOT, "scripts/lab"), path.join(root, "scripts/lab"), { recursive: true, filter: (from) => !/[\\/]typeset$/.test(from) });
  for (const name of ["courses", "assets", "lab", "shared", "sitemap.xml", "scripts/build-lab-home.mjs", "scripts/build-site-lists.mjs"]) symlinkSync(path.join(ROOT, name), path.join(root, name));
  const target = path.join(root, "scripts/lab", file);
  let text = readFileSync(target, "utf8");
  for (const [from, to] of edits) {
    const n = text.split(from).length - 1;
    if (n !== 1) throw new Error(`the planted build does not apply once to ${file}, but ${n} times: ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(target, text);
  return press(root);
}

export const folder = (dir) => Object.fromEntries(readdirSync(dir).map((name) => [path.join(dir, name), readFileSync(path.join(dir, name), "utf8")]));
export const madeUp = () => ({ dir: path.join(FIXTURES, "madeup"), files: folder(path.join(FIXTURES, "madeup")) });
export const lineOf = (text, part) => text.slice(0, text.indexOf(part)).split("\n").length;

export const APPENDED = `---
course: ols
module: ols-appended
title: A module that came later
summary: Two lessons that stand after the first twenty.
---

=== read | ols-appended-idea | A lesson at the end
skills: ols.robust-standard-errors
minutes: 4
level: advanced

It stands after every lesson that was there before.

::: statement Places never move
A lesson that is added stands at the end. The first twenty keep their places.
:::

::: example Twenty and two
The course had twenty lessons and has twenty-two.
:::

=== truefalse | ols-appended-truth | Do places move?
skills: ols.robust-standard-errors
minutes: 2

A new module changes the place of an old lesson.

answer: false
hint: Where does it stand?
explain: It stands at the end.
`;

export function courseOf(press) {
  const { dir, files } = madeUp(), { course } = press.readCourse(files, dir);
  course.maths = press.loadMaths(path.join(dir, "maths.json"));
  return course;
}
export function grown(press, sources) {
  const ols = path.join(ROOT, "courses/ols"), files = folder(ols), next = Object.keys(files).filter((file) => /^\d/.test(path.basename(file))).length + 1;
  const { course } = press.readCourse({ ...files, [path.join(ols, `${String(next).padStart(2, "0")}-ols-appended.md`)]: APPENDED }, ols);
  course.maths = press.loadMaths(path.join(ols, "maths.json"));
  course.first = press.loadFirst(ols);
  return { ...sources, courses: [...sources.courses.map((old) => (old.id === "ols" ? course : old)), courseOf(press)] };
}

export class Rewriter {
  constructor() { this.rules = []; }
  on(selector, handler) { this.rules.push([selector, handler]); return this; }
  transform(response) {
    const rules = this.rules, body = new ReadableStream({ async start(controller) {
      let text = await response.text();
      for (const [selector, { element }] of rules) {
        const id = /^#([\w-]+)$/.exec(selector), attribute = /^(\w+)\[([\w:]+)="([^"]+)"\]$/.exec(selector);
        const open = id ? new RegExp(`<(\\w+)[^>]*\\bid="${id[1]}"[^>]*>`) : attribute ? new RegExp(`<(${attribute[1]})[^>]*\\b${attribute[2]}="${attribute[3]}"[^>]*>`) : new RegExp(`<(${selector})\\b[^>]*>`);
        const got = open.exec(text);
        if (!got) throw new Error(`the page has no ${selector}`);
        let tag = got[0], inner = null, first = "";
        const say = (value, how) => (how?.html ? value : value.replace(/&/g, "&amp;").replace(/</g, "&lt;"));
        element({
          getAttribute: (name) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? null,
          setAttribute: (name, value) => { tag = tag.replace(new RegExp(`(\\b${name}=")[^"]*"`), (whole, head) => `${head}${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`); },
          setInnerContent: (value, how) => { inner = say(value, how); }, prepend: (value, how) => { first = say(value, how); },
        });
        const from = got.index, after = from + got[0].length, end = inner === null ? after : text.indexOf(`</${got[1]}>`, after);
        text = text.slice(0, from) + tag + first + (inner ?? "") + text.slice(end);
      }
      controller.enqueue(new TextEncoder().encode(text)); controller.close();
    } });
    return new Response(body, response);
  }
}

export function labD1() {
  const db = new DatabaseSync(":memory:"), answers = /^\s*(?:SELECT|PRAGMA|WITH)|\bRETURNING\b/i;
  db.exec(readFileSync(path.join(ROOT, "schema.sql"), "utf8"));
  const run = ({ sql, args }) => { const ready = db.prepare(sql); return answers.test(sql) ? { results: ready.all(...args), meta: { changes: 0 } } : { results: [], meta: { changes: Number(ready.run(...args).changes) } }; };
  const D1 = {
    prepare(sql) { const one = { sql, args: [], bind(...args) { one.args = args; return one; }, first: async () => run(one).results[0] ?? null, all: async () => run(one), run: async () => run(one) }; return one; },
    batch: async (list) => list.map(run),
  };
  return { D1, db };
}
