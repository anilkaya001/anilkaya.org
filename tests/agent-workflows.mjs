import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { ROOT, trackedFiles } from "./lib/suite-registry.mjs";

const DIR = ".claude/workflows/";
const ENGINE = "flows-check";
const MOST = 6;
const AsyncFunction = (async () => {}).constructor;
const STRINGS = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g;
const BANNED = [["a while loop", /\bwhile\s*\(/], ["a do loop", /\bdo\s*\{/], ["a for loop", /\bfor\s*(?:await\s*)?\(/], ["a token budget", /\bbudget\b/], ["a clock", /\bDate\.now\b|\bnew Date\(\s*\)/], ["a random draw", /\bMath\.random\b/], ["a timer", /\bset(?:Timeout|Interval)\b/], ["an import", /\brequire\s*\(|\bimport\s*\(/]];

const disk = (f) => readFileSync(path.join(ROOT, f), "utf8");
const names = trackedFiles(ROOT).filter((f) => f.startsWith(DIR) && f.endsWith(".js")).map((f) => f.slice(DIR.length, -3)).sort();
const sources = Object.fromEntries(names.map((n) => [n, disk(`${DIR}${n}.js`)]));

function parse(source) {
  const head = "export const meta = ";
  if (!source.startsWith(head)) return null;
  let depth = 0, quote = null, i = head.length;
  for (; i < source.length; i++) {
    const c = source[i];
    if (quote) { if (c === "\\") i++; else if (c === quote) quote = null; continue; }
    if (c === "'" || c === "\"" || c === "`") quote = c;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) break;
  }
  return { literal: source.slice(head.length, i + 1), body: source.slice(i + 1) };
}

function metaOf(literal) {
  if (/[()+`?=]|\.\.\./.test(literal.replace(STRINGS, ""))) return null;
  try { return vm.runInNewContext(`(${literal})`, {}); } catch { return null; }
}

function staticProblems(name, source) {
  const out = [], parts = parse(source), meta = parts && metaOf(parts.literal);
  if (!meta) return [`${name} does not open with a literal meta`];
  if (meta.name !== name) out.push(`${name} calls itself ${meta.name}`);
  if (typeof meta.description !== "string" || !meta.description || meta.description.length > 120) out.push(`${name} has no short description`);
  const code = parts.body.replace(STRINGS, "''");
  for (const [what, pattern] of BANNED) if (pattern.test(code)) out.push(`${name} holds ${what}, so it could run on`);
  const calls = [...parts.body.matchAll(/\bworkflow\(\s*('[^']*'|\{[^}]*\}|[^,)]*)/g)].map((m) => m[1]);
  for (const ref of calls) if (ref !== `'${ENGINE}'` && ref !== `{ scriptPath: '${DIR}${ENGINE}.js' }`) out.push(`${name} starts ${ref}, not the one engine`);
  if (calls.length && name === ENGINE) out.push("the engine starts a workflow of its own");
  return out;
}

function fill(schema, many) {
  if (schema.type === "object") return Object.fromEntries(Object.entries(schema.properties).map(([k, s]) => [k, fill(s, many)]));
  if (schema.type === "array") return Array.from({ length: many }, () => fill(schema.items, Math.min(many, 2)));
  if (schema.enum) return schema.enum[0];
  return schema.type === "integer" ? 0 : schema.type === "boolean" ? true : "x";
}

async function run(table, name, { args, answer = (o) => fill(o.schema, 2), registered = true, broken = false } = {}) {
  const calls = [], unnamed = [];
  const one = async (script, given, nested) => {
    const { literal, body } = parse(table[script]);
    const titles = new Set((metaOf(literal).phases || []).map((p) => p.title));
    const api = {
      args: given,
      agent: async (prompt, opts = {}) => {
        calls.push({ script, prompt, opts, phased: !opts.phase || titles.has(opts.phase) });
        if (calls.length > 40) throw new Error("a run that does not end");
        return opts.schema ? answer(opts, calls.length) : "x";
      },
      parallel: (thunks) => Promise.all(thunks.map((t) => Promise.resolve().then(t).catch(() => null))),
      pipeline: (items, ...stages) => Promise.all(items.map(async (item, i) => { let v = item; for (const stage of stages) v = await stage(v, item, i); return v; })),
      phase: (title) => { if (!titles.has(title)) unnamed.push(script); },
      log: () => {},
      workflow: async (ref, childArgs) => {
        if (nested) throw new Error("workflows nest one level");
        if (broken && typeof ref === "string") throw new Error("boom");
        const child = typeof ref === "string" ? ref : ref.scriptPath.slice(DIR.length, -3);
        if ((typeof ref === "string" && !registered) || !table[child]) throw new Error(`Workflow "${child}" not found`);
        return one(child, childArgs, true);
      },
      budget: { total: null, spent: () => 0, remaining: () => Infinity },
    };
    return new AsyncFunction(...Object.keys(api), body)(...Object.values(api));
  };
  const result = await one(name, args, false);
  return { result: JSON.parse(JSON.stringify(result)), calls, unnamed };
}

const ASPECTS = { "flows-figures": 5, "flows-states": 5, "flows-motion": 6, "flows-screens": 5, "flows-server": 5, "flows-review": 4 };

async function behaviour(table) {
  const out = [], seen = [];
  const expect = async (label, name, options, agents) => {
    if (!table[name]) return null;
    try {
      const got = await run(table, name, options);
      seen.push(...got.calls);
      for (const script of got.unnamed) out.push(`${script} opens a phase its meta does not name`);
      if (got.calls.length !== agents) out.push(`${label}: ${name} started ${got.calls.length} agents, not ${agents}`);
      if (got.calls.length > MOST) out.push(`${label}: ${name} passes the cap of ${MOST}`);
      return got.result;
    } catch (error) { out.push(`${label}: ${name} fails with ${error.message}`); return null; }
  };
  const many = (o) => fill(o.schema, 50);
  for (const [name, agents] of Object.entries(ASPECTS)) {
    const plain = await expect("as it is", name, {}, agents);
    if (plain && (plain.error || !Array.isArray(plain.confirmed) || plain.confirmed.length < 1)) out.push(`${name} returns no verdict`);
    await expect("with many findings", name, { answer: many }, agents);
    await expect("when the name is not yet registered", name, { registered: false }, agents);
    await expect("on one page", name, { args: "/flows/market/" }, 2);
    if (table[name]) await run(table, name, { broken: true }).then(() => out.push(`${name} runs on after its engine failed`), () => {});
    const dead = await expect("when every reader dies", name, { answer: () => null }, agents - 1);
    if (dead && !(dead.lost.length === agents - 1 && dead.confirmed.length === 0)) out.push(`${name} does not say which parts went unread`);
  }
  for (const [label, args, agents] of [["with words", "motion /flows/ticker/", 2], ["with an object", { aspect: "server" }, 5], ["with JSON", "{\"aspect\":\"change\"}", 4], ["with a list", ["figures", "/flows/"], 2]]) await expect(label, ENGINE, { args }, agents);
  for (const args of [undefined, "", "{", "constructor", { aspect: "nothing" }, 7]) {
    const got = await expect(`asked for ${JSON.stringify(args)}`, ENGINE, { args }, 0);
    if (got && !got.error) out.push(`${ENGINE} does not refuse ${JSON.stringify(args)}`);
  }
  await expect("a goal", "flows-plan", { args: "a faster market page" }, 3);
  await expect("no goal", "flows-plan", { args: "  " }, 0);
  await expect("a scout that dies", "flows-plan", { args: { goal: "x" }, answer: () => null }, 1);
  for (const call of seen) {
    if (!call.phased) out.push(`${call.script} puts an agent in a phase its meta does not name`);
    if (!call.opts.label || !call.opts.schema) out.push(`${call.script} starts an agent without a label or a schema`);
    if (!(call.prompt.includes("Read-only") && call.prompt.includes("One pass, then stop."))) out.push(`${call.script} starts an agent that may edit or run on`);
  }
  return [...new Set(out)];
}

async function problems(table) {
  const out = names.flatMap((n) => staticProblems(n, table[n]));
  return out.length ? out : behaviour(table);
}

let checks = 0, planted = 0;
const texts = ["AGENTS.md", ...trackedFiles(ROOT).filter((f) => /^\.claude\/skills\/[\w-]+\/SKILL\.md$/.test(f))].map(disk).join("\n");

assert.deepEqual(names, ["flows-check", "flows-figures", "flows-motion", "flows-plan", "flows-review", "flows-screens", "flows-server", "flows-states"], "the saved workflows");
assert.deepEqual(names.filter((n) => n !== ENGINE && !texts.includes(`/${n}`)), [], "AGENTS.md or a skill leads to every named workflow");
assert.deepEqual(await problems(sources), [], "every workflow ends after one pass, starts at most six read-only agents and says what went unread");
checks += 3;

for (const [label, name, from, to] of [
  ["a loop", ENGINE, "phase('Verify')", "while (all.length > 9000) {}\nphase('Verify')"],
  ["a reader for every finding", ENGINE, "if (lost.length)", "await parallel(all.map((f) => () => agent(`One pass, then stop. Read-only ${f.where}`, { label: 'x', schema: VERDICTS })))\nif (lost.length)"],
  ["a fleet sized by a budget", ENGINE, "const slices = focus", "const fleet = budget.total || 5\nconst slices = focus"],
  ["readers that may edit", ENGINE, "Read-only: change no tracked file", "Change what helps"],
  ["a reader without a schema", ENGINE, ", phase: 'Find', schema: FINDINGS }", ", phase: 'Find' }"],
  ["a focus nobody hears", ENGINE, "const slices = focus ? [`only this: ${focus}`] : parts", "const slices = parts"],
  ["an aspect from the prototype", ENGINE, "if (!aspect || !Object.hasOwn(ASPECTS, aspect))", "if (!aspect)"],
  ["a phase nobody named", ENGINE, "phase('Find')", "phase('Fix')"],
  ["a workflow that starts itself", "flows-motion", "await workflow('flows-check', ask)", "await workflow('flows-motion', ask)"],
  ["a wrapper that hides a failure", "flows-states", "if (!/not found/i.test(String(error?.message))) throw error", ""],
  ["a name that is not its file", "flows-figures", "name: 'flows-figures'", "name: 'flows-numbers'"],
  ["a meta that is not literal", "flows-plan", "name: 'flows-plan',", "name: 'flows-' + 'plan',"],
  ["a plan that goes on", "flows-plan", "return { goal, scout, cut, attack }", "await agent('One pass, then stop. Read-only: again', { label: 'again', schema: ATTACK })\nreturn { goal, scout, cut, attack }"],
]) {
  assert.equal(sources[name].split(from).length, 2, `${name}: the planted edit applies once: ${label}`);
  const wrong = { ...sources, [name]: sources[name].replace(from, () => to) };
  assert.ok((await problems(wrong)).length > 0, `PLANTED WRONG BUILD PASSED: ${label}`);
  planted++;
}

console.log(`✓ agent-workflows: ${checks} groups hold over ${names.length} workflows, ${planted} planted wrong builds fail`);
