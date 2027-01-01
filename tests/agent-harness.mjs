import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, trackedFiles, globMatches } from "./lib/suite-registry.mjs";
import * as guardReal from "../scripts/dev/guard.mjs";
import * as briefReal from "../scripts/dev/brief.mjs";
import * as docReal from "../scripts/dev/doc.mjs";
import * as whereReal from "../scripts/dev/where.mjs";
import * as redReal from "../scripts/dev/red.mjs";
import * as usageReal from "../scripts/dev/usage.mjs";
import * as joinReal from "../scripts/dev/join.mjs";
import * as regenReal from "../scripts/dev/regen.mjs";
import * as lookReal from "./lib/look-page.mjs";

let checks = 0, planted = 0;
const none = (list, m) => { assert.deepEqual(list, [], m); checks++; };
const some = (list, m) => { assert.ok(list.length > 0, `PLANTED WRONG BUILD PASSED: ${m}`); planted++; };
const disk = (f) => readFileSync(path.join(ROOT, f), "utf8");
const tracked = [...new Set(trackedFiles(ROOT))];

async function mutant(file, edits) {
  let text = disk(file);
  const real = pathToFileURL(path.join(ROOT, file)).href;
  for (const [from, to] of edits) {
    assert.equal(text.split(from).length, 2, `${file}: the planted edit applies once: ${from.slice(0, 60)}`);
    text = text.replace(from, () => to);
  }
  text = text.replaceAll("import.meta.url", JSON.stringify(real)).replace(/from "(\.[^"]+)"/g, (_, rel) => `from "${new URL(rel, real).href}"`);
  return import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`);
}

const verdict = (table) => table.filter(([, pass]) => !pass).map(([label]) => label);

async function hold(name, file, judge, real, edits) {
  none(verdict(judge(real)), name);
  for (const [label, ...pairs] of edits) some(verdict(judge(await mutant(file, pairs))), `${name}: ${label}`);
}

const SIZES = { "AGENTS.md": [70, 5600], "CLAUDE.md": [20, 1600], "docs/handoff.md": [60, 6000], "docs/harness.md": [60, 6000], "docs/work.json": [80, 9000] };
const SMALL = { ".claude/rules/": [30, 2200], ".claude/skills/": [60, 4200] };
const MUST = ["only when the owner asks or turns ultracode on","`docs/work.json`", "\"the feed\"", "14 words", "30,000 neurons", "`claude/wip/<branch>`", "`SYA101`", "No comments in any source file", "push to `main`"];
const PATHLIKE = /^[\w.@-]+(?:\/[\w.@-]+)*\/?$/;
const FILE = /\.(?:md|m?js|css|html|json|toml|sql|ya?ml|py)$/;

export function front(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m) return null;
  const out = {};
  let list = null;
  for (const line of m[1].split("\n")) {
    const item = /^\s+- "([^"]+)"$/.exec(line), pair = /^([\w-]+):\s*(.*)$/.exec(line);
    if (item && list) out[list].push(item[1]);
    else if (pair) { if (pair[2]) out[pair[1]] = pair[2]; else { list = pair[1]; out[list] = []; } }
  }
  return out;
}

export function textProblems(world) {
  const out = [], { texts, files } = world;
  const has = (token) => (token.endsWith("/") ? files.some((f) => f.startsWith(token)) : files.includes(token) || files.some((f) => f.endsWith(`/${token}`)));
  for (const [name, text] of Object.entries(texts)) {
    const [lines, bytes] = SIZES[name] || SMALL[Object.keys(SMALL).find((k) => name.startsWith(k))] || [60, 6000];
    const n = text.replace(/\n$/, "").split("\n").length, b = Buffer.byteLength(text);
    if (n > lines || b > bytes) out.push(`${name} has ${n} lines and ${b} bytes; its room is ${lines} and ${bytes}`);
    if (!name.endsWith(".md")) continue;
    const plain = text.replace(/```[\s\S]*?```/g, "");
    for (const [, token] of plain.matchAll(/`([^`\n]+)`/g)) {
      const script = /^node ((?:scripts|tests)\/[\w./-]+\.mjs)/.exec(token);
      if (script && !has(script[1])) out.push(`${name} calls ${script[1]}, which is not in the repository`);
      if (!PATHLIKE.test(token) || /^(?:claude|origin)\//.test(token) || !(token.includes("/") || FILE.test(token))) continue;
      if (!has(token)) out.push(`${name} names ${token}, which is not in the repository`);
    }
  }
  const agents = texts["AGENTS.md"], claude = texts["CLAUDE.md"];
  if (!claude.startsWith("@AGENTS.md\n")) out.push("CLAUDE.md does not open by importing AGENTS.md");
  for (const rule of MUST) if (!agents.includes(rule)) out.push(`AGENTS.md lost a rule: ${rule}`);
  if (/\b\d+\.\d+\.\d+\b|\b20\d\d-\d\d-\d\d\b/.test(agents)) out.push("AGENTS.md carries a release or a date: state belongs in docs/work.json");
  for (const [name, text] of Object.entries(texts)) {
    const head = front(text);
    if (name.startsWith(".claude/rules/")) {
      if (!head || !Array.isArray(head.paths) || !head.paths.length) out.push(`${name} names no paths, so it would load in every session`);
      else for (const p of head.paths) if (!files.some((f) => globMatches(p, f))) out.push(`${name}: ${p} matches no file`);
    }
    if (name.startsWith(".claude/skills/")) {
      const folder = name.split("/")[2];
      if (!head || head.name !== folder) out.push(`${name} is not named ${folder}`);
      if (!head || !/\bUse\b/.test(head.description || "") || head.description.length > 320) out.push(`${name} does not say in short when to use it`);
      if (!agents.includes(name)) out.push(`AGENTS.md does not lead to ${name}`);
    }
  }
  return out;
}

export function settingsProblems(text, files) {
  const out = [];
  let s;
  try { s = JSON.parse(text); } catch { return ["the settings are not JSON"]; }
  if (s.disableWorkflows === true) out.push("workflows are turned off, against the owner's decision");
  if (!(s.bashOutputMaxChars >= 8000 && s.bashOutputMaxChars <= 16000)) out.push("a command's output is not capped between 8,000 and 16,000 characters");
  const commands = (event) => ((s.hooks || {})[event] || []).flatMap((h) => h.hooks.map((x) => ({ matcher: h.matcher || "", ...x })));
  if (!commands("SessionStart").some((h) => h.command.includes("scripts/dev/brief.mjs") && h.command.includes("--hook"))) out.push("no brief is printed at the start");
  if (!commands("PreToolUse").some((h) => h.command.includes("scripts/dev/guard.mjs") && /Bash/.test(h.matcher) && /Read/.test(h.matcher))) out.push("the guard does not stand before commands and reads");
  for (const h of [...commands("SessionStart"), ...commands("PreToolUse")]) {
    const file = (/\$CLAUDE_PROJECT_DIR\/([\w./-]+)/.exec(h.command) || [])[1];
    if (!file || !files.includes(file)) out.push(`a hook runs ${file || h.command}, which is not in the repository`);
    if (!(h.timeout > 0 && h.timeout <= 60)) out.push("a hook has no short time limit");
  }
  return out;
}

const names = tracked.filter((f) => /^\.claude\/(?:rules\/[\w-]+\.md|skills\/[\w-]+\/SKILL\.md)$/.test(f));
const texts = Object.fromEntries([...Object.keys(SIZES), ...names].map((f) => [f, disk(f)]));
const world = { texts, files: tracked };
assert.ok(names.filter((n) => n.includes("/rules/")).length >= 6 && names.filter((n) => n.includes("/skills/")).length >= 5, "the rules and the procedures are in the repository");
none(textProblems(world), "every text an agent reads fits its room, names only what exists and keeps the owner's rules");
const other = (file, edit) => { const text = edit(texts[file]); assert.notEqual(text, texts[file], `${file}: the planted edit changed it`); return { ...world, texts: { ...texts, [file]: text } }; };
for (const [label, wrong] of [
  ["a long AGENTS.md", other("AGENTS.md", (t) => t + "one more line\n".repeat(20))],
  ["a heavy AGENTS.md", other("AGENTS.md", (t) => `${t}${"x".repeat(2000)}\n`)],
  ["a heavy CLAUDE.md", other("CLAUDE.md", (t) => `${t}${"x".repeat(1000)}\n`)],
  ["a CLAUDE.md that does not import the rules", other("CLAUDE.md", (t) => t.replace("@AGENTS.md\n", ""))],
  ["a document that is gone", other("AGENTS.md", (t) => t.replace("`docs/harness.md`", "`docs/harnesses.md`"))],
  ["a tool that is gone", other("AGENTS.md", (t) => t.replace("`node scripts/dev/brief.mjs`", "`node scripts/dev/brief-me.mjs`"))],
  ["a folder that is gone", other("AGENTS.md", (t) => t.replace("`assets/css/pages/`", "`assets/css/page/`"))],
  ["workflows started unasked", other("AGENTS.md", (t) => t.replace("only when the owner asks or turns ultracode on", "whenever they would help"))],
  ["a release written into the rules", other("AGENTS.md", (t) => t.replace("## Never", "Newest release: 2.86.0.\n\n## Never"))],
  ["a rule that loads everywhere", other(".claude/rules/worker.md", (t) => t.replace(/^---[\s\S]*?---\n/, ""))],
  ["a rule for files that are gone", other(".claude/rules/worker.md", (t) => t.replace("\"server/**\"", "\"serving/**\""))],
  ["a procedure under another name", other(".claude/skills/ship/SKILL.md", (t) => t.replace("name: ship", "name: release"))],
  ["a procedure that does not say when", other(".claude/skills/join/SKILL.md", (t) => t.replace("Use when", "Good when"))],
  ["a procedure nobody is led to", other("AGENTS.md", (t) => t.replace("`.claude/skills/nightly/SKILL.md`", "the night"))],
]) some(textProblems(wrong), label);

const settings = disk(".claude/settings.json");
none(settingsProblems(settings, tracked), "the settings leave workflows on, cap output, print the brief and stand the guard before commands");
for (const [label, from, to] of [
  ["workflows turned off", "\"bashOutputMaxChars\"", "\"disableWorkflows\": true, \"bashOutputMaxChars\""],
  ["no cap", "\"bashOutputMaxChars\": 12000", "\"bashOutputMaxChars\": 128000"],
  ["no brief", "scripts/dev/brief.mjs", "scripts/dev/briefs.mjs"],
  ["a guard that never sees a command", "Bash|Read", "Write"],
  ["a guard that is gone", "scripts/dev/guard.mjs", "scripts/dev/guards.mjs"],
]) { assert.ok(settings.includes(from), label); some(settingsProblems(settings.replace(from, to), tracked), label); }

const NO = [
  "curl -s https://api.feed.example/x", "cd a && node -e \"fetch('https://api.feed.example')\"", "printenv UW_API_KEY", "echo $UW_API_KEY | head -c 3", "env", "FOO=1 echo \"${CLOUDFLARE_API_TOKEN}\"",
  "git push origin main", "git push origin HEAD:main", "git push origin HEAD:refs/heads/main", "git -C /tmp/x push -u origin main", "timeout 60 git push origin main", "git push -f origin claude/x", "git push origin +claude/x", "git push --force", "git stash", "git stash pop",
  "cat docs/index.md", "cat /srv/copy/docs/handbook.md", "cat docs/file-map.md 2>&1", "gh pr create --title x", "npx wrangler d1 execute iewt --remote --command \"UPDATE t SET a = 1\"", "wrangler d1 execute iewt --remote --file migrations/0001.sql", "./tests/node_modules/.bin/wrangler deploy", "true; (git push origin main)", "x=$(gh issue list)",
];
const YES = [
  "git push -u origin claude/x", "git push --force-with-lease=claude/x:abc origin claude/x", "git push origin claude/x:claude/wip/x", "git stash list", "echo \"git push origin main\"", "grep -rn \"feed.example\" scripts", "cat docs/index.md | wc -c", "cat docs/index.md 2>&1 | head -3", "cat a.txt > docs/handbook.md",
  "cat > notes.md <<'EOF'\ngit push origin main\necho $UW_API_KEY\ncat docs/index.md\nEOF\nls", "[ -n \"$CLOUDFLARE_API_TOKEN\" ] && echo set", "curl -H \"Authorization: Bearer $CLOUDFLARE_API_TOKEN\" https://api.other.example/", "echo ${CLOUDFLARE_API_TOKEN:+set}", "env | cut -d= -f1", "gh api repos/a/b/pulls -f title=\"gh pr\"",
  "npx wrangler d1 execute iewt --local --file schema.sql", "wrangler d1 execute iewt --remote --command \"SELECT updated_at, replace(a, 'b', 'c') FROM t\"", "npx wrangler deploy --dry-run --outdir x", "node scripts/dev/ship.mjs deploy", "git commit -m \"docs: say why main is never pushed\"", "for f in a b; do cat $f; done", "node tests/x.mjs 2>&1 | tail -5",
];
const guardTable = ({ judge }) => {
  const opts = { feed: "feed.example" }, bash = (command) => judge("Bash", { command }, opts);
  return [
    ...NO.map((c) => [`refuses ${c}`, typeof bash(c) === "string"]), ...YES.map((c) => [`allows ${c}`, bash(c) === null]),
    ["refuses a giant file whole", typeof judge("Read", { file_path: "/a/docs/index.md" }) === "string"], ["refuses the handbook whole", typeof judge("Read", { file_path: "/a/docs/handbook.md" }) === "string"],
    ["allows a part of it", judge("Read", { file_path: "/a/docs/handbook.md", offset: 10, limit: 40 }) === null], ["allows any other file", judge("Read", { file_path: "/a/docs/work.json" }) === null && judge("Write", { file_path: "/a/docs/index.md" }) === null],
  ];
};
await hold("the guard refuses what is never done and nothing else", "scripts/dev/guard.mjs", guardTable, guardReal, [
  ["main may be pushed", ["if (targets.includes(\"main\"))", "if (false)"]],
  ["a plain force-push passes", ["if (rest.includes(\"--force\") || rest.includes(\"-f\")", "if (rest.includes(\"--forced\")"]],
  ["the feed may be called", ["if (feed && NETWORK", "if (!feed && NETWORK"]],
  ["quoted words are read as commands", ["if (c === \"'\" || c === \"\\\"\") { quote = c; open = true; continue; }", "if (c === \"'\" || c === \"\\\"\") { endPart(\"end\"); continue; }"]],
  ["a document's text is read as commands", ["if (c === \"<\" && command[i + 1] === \"<\") {", "if (false) {"]],
  ["a write to the store passes", ["args.includes(\"--remote\") && args.some", "args.includes(\"--remotely\") && args.some"]],
  ["a reading of the store is refused", ["/(?:^|;)\\s*(?:insert|update", "/(?:insert|update"]],
  ["a secret may be printed", ["if (join !== \"pipe\" && (([\"echo\"", "if (join === \"never\" && (([\"echo\""]],
  ["a piped giant is refused", ["&& join !== \"pipe\") {\n      const file", ") {\n      const file"]],
]);

const plan = JSON.parse(disk("docs/work.json"));
const facts = { here: { branch: "claude/x", behind: 2, ahead: 1, dirty: 3 }, main: { sha: "a".repeat(40), release: "9.9.1", checks: "green" }, live: { release: "9.9.0", assets: "7", ok: true }, prs: [], nightly: "2026-12-22 23:51 UTC, success", tools: true };
const at = Date.parse("2026-12-23T08:00:00Z");
const briefTable = ({ planProblems, say, LIMIT, roomFor, failedOf }) => {
  const text = say(facts, plan, at), wide = { ...plan, later: [], work: Array.from({ length: 80 }, (_, i) => ({ ...plan.work[0], id: `w${i}`, state: "next", next: "n".repeat(210) })) };
  const long = say(facts, wide, at), edit = (f) => { const p = structuredClone(plan); if (p.work.length < 2) p.work.push({ ...p.work[0], id: "the-next", state: "next" }); f(p); return planProblems(p).length > 0; };
  return [
    ["the plan is sound", planProblems(plan).length === 0], ["two pieces at once are named", edit((p) => { p.work[0].state = "doing"; p.work[1].state = "doing"; })], ["the piece in hand stands first", edit((p) => { p.work[0].state = "next"; p.work[1].state = "doing"; })],
    ["a piece without an end is named", edit((p) => { p.work[0].done = ""; })], ["a double id is named", edit((p) => { p.work[1].id = p.work[0].id; })], ["an unknown state is named", edit((p) => { p.work[0].state = "soon"; })], ["a check without a time is named", edit((p) => { p.checks.push({ after: "soon", what: "a", how: "b" }); })],
    ["it says what is live and that a deploy is due", /Live: 9\.9\.0/.test(text) && /a deploy is due/.test(text)], ["it says when deploys are open", /Deploys: open until 12:00 UTC/.test(text) && /closed until 21:35/.test(say(facts, plan, Date.parse("2026-12-23T13:00:00Z")))],
    ["it gives the time twice", /08:00 UTC \(11:00 TRT\)/.test(text)], ["it names every piece in order", plan.work.every((w, i) => text.includes(`${i + 1}. [${w.state}] ${w.title}`))], ["a due check is said and a later one is not", /Checks that are due/.test(say(facts, { ...plan, checks: [{ after: "2026-12-01T00:00:00Z", what: "a", how: "b" }] }, at)) && !/Checks that are due/.test(say(facts, { ...plan, checks: [{ after: "2027-01-01T00:00:00Z", what: "a", how: "b" }] }, at))],
    ["it stays short", text.length <= LIMIT.chars && long.length <= LIMIT.chars && long.split("\n").length <= LIMIT.lines + 1], ["it works with nothing read", /Live: not read/.test(say({}, plan, at))],
    ["upkeep is said when there is any", say({ ...facts, upkeep: { failed: ["regression"], older: 3, bumps: 2, calendar: 200 } }, plan, at).includes("Upkeep: failing on main: regression · 3 older pull requests open (2 dependency) · the calendar ends in 200 days.")], ["and nothing when all is well", !/Upkeep:/.test(say({ ...facts, upkeep: { failed: [], older: 0, bumps: 0, calendar: null } }, plan, at))],
    ["a failure that was cured is not said", failedOf([{ name: "regression", status: "completed", conclusion: "success" }, { name: "regression", status: "completed", conclusion: "failure" }, { name: "flows-live", status: "completed", conclusion: "failure" }, { name: "night", status: "in_progress", conclusion: null }]).join() === "flows-live"],
    ["the room for the suites is set once", roomFor({}, () => true).PW_CHROMIUM_PATH.length > 0 && Object.keys(roomFor({ PW_CHROMIUM_PATH: "x", FLOWS_EMIT_DIR: "y" }, () => true)).length === 0 && !roomFor({}, () => false).PW_CHROMIUM_PATH],
  ];
};
await hold("the brief says the state in short", "scripts/dev/brief.mjs", briefTable, briefReal, [
  ["it does not stop", ["out.slice(0, LIMIT.lines)", "out.slice(0)"], ["return said.length > LIMIT.chars ?", "return said.length < 0 ?"]],
  ["two pieces at once pass", ["if (doing.length > 1)", "if (doing.length > 9)"]],
  ["a deploy that is due is not said", ["facts.live.release !== facts.main.release", "facts.live.release === facts.main.release"]],
  ["every check is due", ["Date.parse(c.after) <= now", "Date.parse(c.after) > 0"]],
  ["a cured failure is still said", ["&& !latest.has(r.name))", ")"]],
  ["the calendar is forgotten", ["if (Number.isFinite(keep.calendar))", "if (keep.calendar < 0)"]],
]);

const BOOK = "# Book\n\nintro quota\n\n## One\n\ntext one\n\n```\n## Not a heading\n```\n\n### Inner\n\ndeep quota\n\n## Two\n\ntext two\n";
const LONG = `# A\n\n## B\n\n${"y".repeat(20000)}\n`;
const docTable = ({ outline, section, find, pick }) => [
  ["headings are read, code is not", outline(BOOK).map((h) => h.title).join() === "Book,One,Inner,Two"], ["a section ends at the next of its rank", section(BOOK, "one").text.endsWith("deep quota") && !section(BOOK, "one").text.includes("text two")],
  ["a title is found by a part of it", section(BOOK, "inn").title === "Inner"], ["a missing title is null", section(BOOK, "three") === null], ["a word is found with its heading", find(BOOK, "quota").join("|") === "Book: intro quota|Inner: deep quota"],
  ["a long section comes in parts", section(LONG, "B").text.length === 12000 && section(LONG, "B").next === 12000 && section(LONG, "B", 12000).next === null],
  ["a document is found by its name", pick([{ file: "docs/wave-notes.md" }, { file: "docs/wave.md" }], "wave").file === "docs/wave.md"],
];
await hold("a document is read by section", "scripts/dev/doc.mjs", docTable, docReal, [
  ["code is read as headings", ["if (/^(?:```|~~~)/.test(line)) fence = !fence;", ""]],
  ["a section runs to the end", ["to: next ? next.from : source.length", "to: source.length"]],
  ["a long section comes whole", ["whole.slice(from, from + PAGE)", "whole.slice(from)"]],
]);

const MODULES = [{ paths: ["a/*.js"], role: "Every quiet thing.", domain: "x" }, { paths: ["a/curve.js"], role: "The curve of a name, fitted.", domain: "x" }, { paths: ["b/other.js"], role: "Fits nothing.", domain: "x" }];
const INDEX = "| `a/curve.js` | `a/curve.js#fit`, `a/curve.js#draw` | one, two and three |";
const whereTable = ({ rowOf, suitesOf, rank, answer }) => [
  ["the exact row wins", rowOf(MODULES, "a/curve.js").role.startsWith("The curve")], ["a pattern covers the rest", rowOf(MODULES, "a/z.js").role.startsWith("Every")], ["an unknown file has none", rowOf(MODULES, "c/z.js") === null],
  ["exports and suites are read", suitesOf(INDEX, "a/curve.js").names.join() === "fit,draw" && suitesOf(INDEX, "a/curve.js").suites.join() === "one,two,three"], ["all words must be there", rank(MODULES, ["curve", "fitted"]).length === 1 && rank(MODULES, ["curve", "nothing"]).length === 0],
  ["a file is answered in four lines", answer({ modules: MODULES, index: INDEX, tracked: ["a/curve.js"], query: ["curve.js"] }).length === 4],
];
await hold("a file is found with its suites", "scripts/dev/where.mjs", whereTable, whereReal, [
  ["a pattern beats the exact row", ["if (!best || exact || p.length > best.pattern.length)", "if (!best)"]],
  ["one word is enough", ["r.found === needles.length && r.score > 0", "r.score > 0"]],
]);

const LOG = ["2026-12-22T19:46:01.7585054Z ok desk (7.7 s)", "2026-12-22T19:46:01.7585054Z \u001b[31mFAIL tablet (6.7 s)\u001b[0m", "2026-12-22T19:46:01.7634595Z AssertionError [ERR_ASSERTION]: tablet", "2026-12-22T19:46:01.7634955Z + actual - expected", "2026-12-22T19:46:01.7635149Z ", "2026-12-22T19:46:01.7635268Z + [", "2026-12-22T19:46:01.7636243Z +   'a title is cut'", "2026-12-22T19:46:01.7637009Z + ]", "2026-12-22T19:46:01.7637222Z - []", "2026-12-22T19:46:01.7637798Z     at file:///x.mjs:329:17 {", "2026-12-22T19:46:01.7638393Z   generatedMessage: false,", "2026-12-22T19:46:02.0000000Z ✗ test:x failed (exit 1) after 24.1 s", "2026-12-22T19:46:02.0000000Z ##[error]Process completed with exit code 1."].join("\n");
const redTable = ({ failuresOf, together }) => {
  const said = failuresOf(LOG), many = failuresOf(Array.from({ length: 90 }, (_, i) => `✗ suite ${i} failed`).join("\n"));
  return [
    ["the cause is in the line", said.some((l) => l.includes("AssertionError") && l.includes("a title is cut"))], ["the suite is named", said.some((l) => l.startsWith("✗ test:x"))], ["what passed is not said", !said.some((l) => /ok desk|Process completed|generatedMessage/.test(l))],
    ["a cause that many jobs share is said once", together([{ name: "a", lines: ["x"] }, { name: "b", lines: ["x"] }, { name: "c", lines: ["y"] }]).map((g) => `${g.names.join("+")}:${g.lines.join()}`).join("|") === "a+b:x|c:y"],
    ["colours and times are gone", said.every((l) => !/\u001b|2026-12/.test(l))], ["it stays short", said.length <= 4 && many.length === 13],
  ];
};
await hold("a red log becomes its causes", "scripts/dev/red.mjs", redTable, redReal, [
  ["the cause is lost", ["if (/Error/.test(line)) for", "if (/Nothing/.test(line)) for"]],
  ["it does not stop", ["return out.length > MOST.lines ?", "return out.length < 0 ?"]],
  ["times stay", ["l.replace(STAMP, \"\")", "l"]],
  ["every job says the shared cause again", ["if (known) known.names.push(job.name);", "if (known && job.name === known.names[0]) known.names.push(job.name);"]],
]);

const usage = (id, u, content = []) => JSON.stringify({ type: "assistant", timestamp: "2026-12-22T17:00:00Z", message: { id, usage: u, content } });
const FIRST = { input_tokens: 100, cache_creation_input_tokens: 100000, cache_read_input_tokens: 0, output_tokens: 1000 };
const SAID = [usage("m1", FIRST, [{ type: "tool_use", id: "t1", name: "Bash" }]), usage("m1", FIRST), JSON.stringify({ type: "user", timestamp: "2026-12-22T17:05:00Z", message: { content: [{ type: "tool_result", tool_use_id: "t1", content: "z".repeat(10000) }] } }), usage("m2", { input_tokens: 0, cache_creation_input_tokens: 1000, cache_read_input_tokens: 100000, output_tokens: 500 }), "not json"];
const usageTable = ({ measure, report }) => {
  const m = measure(SAID);
  return [
    ["a call counts once", m.calls === 2 && m.tokens.write === 101000 && m.tokens.output === 1500], ["cost follows the price list", Math.abs(m.total - (0.0004 + 0.808 + 0.02 + 0.03)) < 1e-9], ["a miss is found", m.misses.count === 1 && m.misses.tokens === 100000],
    ["a tool is given its text", m.tools[0].tool === "Bash" && m.tools[0].chars === 10000], ["a cap's saving is right", Math.abs(m.capped[8000] - 0.2) < 1e-12 && m.capped[12000] === 0], ["the report prints no content", !report(m).includes("zzz")],
  ];
};
await hold("a session is measured", "scripts/dev/usage.mjs", usageTable, usageReal, [
  ["a repeated line counts twice", ["calls.set(m.id, m.usage)", "calls.set(m.id + calls.size, m.usage)"]],
  ["reading costs as much as input", ["read: 0.2", "read: 4"]],
]);

const row = (p, role) => ({ paths: [p], role, domain: "x" });
const DIFF = "--- a\n+++ b\n@@ -2,2 +2,2 @@\n-two\n-three\n+TWO\n+THREE\n@@ -5,0 +6 @@\n+more\n";
const joinTable = ({ settledByMain, heldByMain, sameVersions, sameRegions, mergeRows, nearest, hunksOf, carried, lossesOf, olderStates }) => {
  const base = [row("a", "1"), row("b", "1"), row("c", "1"), row("d", "1")], main = [row("a", "1"), row("b", "2"), row("c", "1"), row("d", "2"), row("m", "1")], copy = [row("a", "3"), row("b", "1"), row("d", "3"), row("n", "1")];
  const got = mergeRows(base, main, copy), role = (k) => (got.rows.find((r) => r.paths[0] === k) || {}).role;
  return [
    ["a page's version becomes main's and a font's stays", sameVersions("x.js?v=554 y.css?v=5541 f.woff2?v=120 data-asset-version=\"554\" ASSET_VERSION = \"554\"", "554", "555") === "x.js?v=555 y.css?v=5541 f.woff2?v=120 data-asset-version=\"555\" ASSET_VERSION = \"555\""],
    ["generated text becomes main's", sameRegions("a <!-- gen:x -->old<!-- /gen:x --> b", "<!-- gen:x -->new<!-- /gen:x -->") === "a <!-- gen:x -->new<!-- /gen:x --> b"],
    ["main settles what is generated and nothing else", settledByMain("assets/css/pages/a.css") && settledByMain("docs/index.md") && settledByMain("assets/js/x.bundle.js") && !settledByMain("assets/js/flows-some.js") && !settledByMain("docs/some.md")],
    ["a row changed on one side takes that side", role("a") === "3" && role("b") === "2"], ["a row dropped by the copy goes, a new one stays", role("c") === undefined && role("m") === "1" && role("n") === "1"], ["a row changed on both sides is named", got.clashes.join() === "d" && role("d") === "2"],
    ["a diff is read line by line", JSON.stringify(hunksOf(DIFF)) === JSON.stringify([{ at: 2, length: 1, lines: ["TWO"] }, { at: 3, length: 1, lines: ["THREE"] }, { at: 5, length: 0, lines: ["more"] }])],
    ["old state goes into the base and the copy's own work does not", carried("one\ntwo\nthree\nfour\nfive", hunksOf(DIFF), [{ at: 2, length: 1, lines: ["TWO"] }, { at: 5, length: 0, lines: ["more"] }]).text === "one\nTWO\nthree\nfour\nfive\nmore"],
    ["a suite's row and a written fixture stay as main has them", heldByMain("tests/suites/some.json") && heldByMain("tests/fixtures-flows-weight.json") && !heldByMain("tests/fixtures-some.json") && !heldByMain("tests/some.mjs")],
    ["a copy is held against the five states before its base, or against those that are named", olderStates(null, ["base", "a", "b", "c", "d", "e", "f"]).join() === "a,b,c,d,e" && olderStates("x,y", ["base", "a"]).join() === "x,y"],
    ["a place that only takes lines of main away is named", JSON.stringify(lossesOf([{ at: 2, length: 1, lines: ["x"] }, { at: 5, length: 0, lines: ["y"] }, { at: 9, length: 2, lines: [] }]).map((h) => h.at)) === "[9]"],
    ["the nearest main is the base", nearest([{ sha: "a", lines: 9 }, { sha: "b", lines: 3 }, { sha: "c", lines: 5 }]).sha === "b"],
  ];
};
await hold("a paused copy is joined on its true base", "scripts/dev/join.mjs", joinTable, joinReal, [
  ["a longer number is changed as well", ["(?!\\\\d)", ""]],
  ["a clash is silent", ["clashes.push(k);", ""]],
  ["a dropped row comes back", ["if (was && !theirs && said(row) === said(was)) continue;", ""]],
  ["the copy's own work is taken for old state", ["toCopy.filter((h) => old.has(said(h)))", "toCopy.filter(() => true)"]],
  ["an added line lands one place off", ["h.length ? h.at - 1 : h.at,", "h.at - 1,"]],
  ["the farthest main is taken", ["x.lines < best.lines", "x.lines > best.lines"]],
  ["a lost line is not told from a changed one", ["h.length > 0 && !h.lines.length", "h.length > 0"]],
  ["only the state just before the base is known", ["line.slice(1, 1 + BEHIND)", "line.slice(1, 2)"]],
  ["every fixture is main's", ["fixtures-(?:define-pages|flows-weight|pos-off-pages|pages-render-baseline|flows-sheets)", "fixtures-(?:.*)"]],
]);

const regenTable = ({ STEPS, stepsFor, moved }) => [
  ["every generator exists", STEPS.every((s) => tracked.includes(s.script))], ["the sheets come after the bundles, then the suites' rows, and the documents last", STEPS.slice(-3).map((s) => s.name).join() === "sheets,suites,docs"],
  ["the Lab is pressed only when it changed", !stepsFor(["assets/js/flows-some.js"]).some((s) => s.name === "lab") && stepsFor(["courses/ols/a.md"]).some((s) => s.name === "lab") && stepsFor([], true).length === STEPS.length],
  ["what moved is named", moved(new Map([["a", "1"], ["b", "1"]]), new Map([["a", "2"], ["b", "1"], ["c", "1"]])).join() === "a,c"], ["no bundle is forgotten", tracked.filter((f) => /^scripts\/build-flows-.*\.mjs$/.test(f)).every((f) => STEPS.some((s) => s.script === f))],
];
await hold("generated files are written in order", "scripts/dev/regen.mjs", regenTable, regenReal, [
  ["a bundle is forgotten", ["  { name: \"quant\", script: \"scripts/build-flows-quant-bundle.mjs\" },\n", ""]],
  ["the Lab is pressed every time", ["all || !s.when || changed.some((f) => s.when.test(f))", "true"]],
]);

const lookTable = ({ fileFor, nameOf, parseArgs, SIZES: S }) => {
  const has = (f) => ["index.html", "lab/index.html", "lab/course.html", "assets/a.css"].includes(f), refused = (argv) => { try { parseArgs(argv); return false; } catch { return true; } };
  return [
    ["an address becomes its file", fileFor("/", has) === "index.html" && fileFor("/lab/", has) === "lab/index.html" && fileFor("/lab/ordinary-least-squares/", has) === "lab/course.html" && fileFor("/assets/a.css", has) === "assets/a.css"],
    ["nothing outside is served", fileFor("/../x.css", () => true) === null && fileFor("/nothing/", has) === null], ["a picture has a name", nameOf("/") === "front" && nameOf("/flows/ticker/?t=SYA101") === "flows-ticker-t-SYA101"],
    ["the three sizes are the owner's", Object.values(S).map((s) => s.join("x")).join() === "2560x1440,1440x900,390x844"], ["a wrong size is refused", refused(["/lab/", "--sizes", "huge"]) && refused([]) && !refused(["/lab/", "--sizes", "phone"])],
  ];
};
await hold("a page is looked at in three sizes", "tests/lib/look-page.mjs", lookTable, lookReal, [
  ["the wide screen is forgotten", ["wide: [2560, 1440]", "wide: [1920, 1080]"]],
  ["a file outside is served", ["if (clean.split(\"/\").includes(\"..\")) return null;", ""]],
]);

console.log(`✓ agent-harness: ${checks} groups hold, ${planted} planted wrong builds fail; AGENTS.md ${Buffer.byteLength(texts["AGENTS.md"])} bytes, CLAUDE.md ${Buffer.byteLength(texts["CLAUDE.md"])}, ${names.length} rules and procedures, ${plan.work.length} pieces in the plan`);
