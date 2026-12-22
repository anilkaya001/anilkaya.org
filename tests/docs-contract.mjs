import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, trackedFiles } from "./lib/suite-registry.mjs";
import { buildAll, assign, exportsOf, replaceRegions, suiteMatrix, REGIONS, STATE_REGIONS, DOMAINS, HANDBOOK, GENERATED } from "../scripts/gen-docs.mjs";
import { auditText, makeResolver, summarise } from "../scripts/map/audit.mjs";
import { RELEASE, parseLog } from "../shared/flows-release.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const t0 = process.hrtime.bigint();

const disk = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const tracked = trackedFiles(ROOT);
const manifest = { suites: tracked.filter((f) => /^tests\/suites\/[^/]+\.json$/.test(f)).sort().map((f) => JSON.parse(disk(f))).sort((a, b) => (a.group === "fast" ? 0 : 1) - (b.group === "fast" ? 0 : 1) || (a.name < b.name ? -1 : 1)) };
const matrix = suiteMatrix(ROOT, manifest, new Set([...tracked, ...GENERATED]));
const real = buildAll({ root: ROOT, tracked, matrix });

deep(real.problems, [], "docs/modules.json names every tracked file, has no dead row, and the handbook and AGENTS.md carry every generated region");
eq(disk("AGENTS.md"), real.agents, "AGENTS.md equals what scripts/gen-docs.mjs writes; run node scripts/gen-docs.mjs");
eq(disk(HANDBOOK), real.handbook, "docs/handbook.md equals what scripts/gen-docs.mjs writes; run node scripts/gen-docs.mjs");
eq(disk("docs/index.md"), real.index, "docs/index.md equals what scripts/gen-docs.mjs writes; run node scripts/gen-docs.mjs");
eq(disk("docs/file-map.md"), real.fileMap, "docs/file-map.md equals what scripts/gen-docs.mjs writes; run node scripts/gen-docs.mjs");
eq(buildAll({ root: ROOT, tracked, matrix }).index, real.index, "the index is deterministic");

const overlay = (edits, extra = {}) => buildAll({
  root: ROOT,
  tracked: extra.tracked || tracked,
  matrix,
  withIndex: extra.withIndex === true,
  read: (rel) => (Object.hasOwn(edits, rel) ? edits[rel] : disk(rel)),
});

const handEdit = (label, edit, file = HANDBOOK, which = "handbook") => {
  const text = edit(disk(file));
  ok(text !== disk(file), `${label}: the edit changed ${file}`);
  const out = overlay({ [file]: text });
  ok(out.problems.length > 0 || out[which] !== text, `${label}: a hand edit to a generated region is not left standing`);
};
const inputMoves = (label, file, edit, which = "handbook") => {
  const text = edit(disk(file));
  ok(text !== disk(file), `${label}: the edit changed ${file}`);
  const out = overlay({ [file]: text }, { withIndex: which === "index" });
  ok(out.problems.length > 0 || out[which] !== real[which], `${label}: changing ${file} moves the generated ${which}, so a committed copy would be stale`);
};

const agents = disk("AGENTS.md");
const handbook = disk(HANDBOOK);
for (const [file, text, names] of [[HANDBOOK, handbook, REGIONS], ["AGENTS.md", agents, STATE_REGIONS]]) {
  for (const name of names) ok(new RegExp(`<!-- gen:${name} -->[\\s\\S]*<!-- /gen:${name} -->`).test(text), `${file} has the ${name} region`);
}

handEdit("review count 106 to 96", (t) => t.replace(/review bank holds \d+ items/, "review bank holds 96 items"));
handEdit("a course count", (t) => t.replace(/holds \d+ courses/, "holds 7 courses"));
handEdit("a global dropped from the allowlist", (t) => t.replace("`Lab`, ", ""));
handEdit("a suite name dropped from the list", (t) => t.replace(/^contracts( +)run/m, "run"));
const HOME = JSON.parse(disk("docs/modules.json")).find((row) => row.paths.includes("index.html")), HOME_ROW = JSON.stringify(HOME.role).slice(1, -1);
const mapEdit = (label, edit) => {
  const text = edit(disk("docs/file-map.md"));
  ok(text !== disk("docs/file-map.md"), `${label}: the edit changed docs/file-map.md`);
  ok(overlay({}).fileMap !== text, `${label}: a hand edit to the generated file map is not left standing`);
};
mapEdit("a file-map row removed", (t) => t.replace(/^\| `index\.html` \|.*\n/m, ""));
mapEdit("a file-map role reworded", (t) => t.replace(HOME.role, () => "The landing page."));
handEdit("a suite count", (t) => t.replace(/registers \d+ suites/, "registers 100 suites"));
handEdit("a region marker deleted", (t) => t.replace("<!-- gen:courses -->", ""));
handEdit("a region duplicated", (t) => t.replace("<!-- /gen:globals -->", "<!-- /gen:globals -->\n<!-- gen:globals --><!-- /gen:globals -->"));

inputMoves("a course renamed", "assets/js/course-catalog.js", (t) => t.replace("\"id\":\"ols\"", "\"id\":\"olsx\""));
inputMoves("a review item dropped", "assets/data/review-bank.json", (t) => { const j = JSON.parse(t); (j.items || j.courses).pop(); return JSON.stringify(j); });
inputMoves("a suite reclassified", "tests/suites/contracts.json", (t) => t.replace('"name": "contracts", "class": "N"', '"name": "contracts", "class": "W"'));
inputMoves("a global added", "docs/globals.json", (t) => t.replace('"Lab"', '"Lab","Zed"'));
handEdit("the newest release changed by hand", (t) => t.replace(`**${RELEASE}**`, "**9.9.9**"), "AGENTS.md", "agents");
inputMoves("a release cut", "docs/releases.md", (t) => t.replace("## 2.", "## 9.9.9 · 2099-01-01 · feature · A later release\n## 2."), "agents");
inputMoves("a suite reclassified leaves the state", "tests/suites/contracts.json", (t) => t.replace('"class": "N"', '"class": "W"'));
inputMoves("a role reworded", "docs/modules.json", (t) => t.replace(HOME_ROW, () => "Home page."), "index");
inputMoves("a file moved to another domain", "docs/modules.json", (t) => t.replace(`"role":"${HOME_ROW}","domain":"${HOME.domain}"`, () => `"role":"${HOME_ROW}","domain":"${HOME.domain === "lab" ? "site" : "lab"}"`), "index");

{
  const stray = overlay({}, { tracked: [...tracked, "shared/flows-stray.js"], withIndex: true });
  ok(stray.problems.some((p) => p.includes("shared/flows-stray.js")), "a tracked file with no row fails and is named");
  eq(stray.index, null, "no index is written while a file is unclassified");
}
{
  const rows = JSON.parse(disk("docs/modules.json"));
  rows.push({ paths: ["shared/flows-ghost.js"], role: "Nothing.", domain: "flows-server" });
  const dead = overlay({ "docs/modules.json": JSON.stringify(rows) });
  ok(dead.problems.some((p) => p.includes("shared/flows-ghost.js")), "a row that matches no file fails and is named");
}
{
  const rows = JSON.parse(disk("docs/modules.json"));
  rows[0].domain = "nowhere";
  const bad = overlay({ "docs/modules.json": JSON.stringify(rows) });
  ok(bad.problems.length > 0, "a row with an unknown domain fails");
}
{
  const rows = JSON.parse(disk("docs/modules.json"));
  const without = rows.filter((r) => !r.paths.includes("shared/flows-rt-hub.js"));
  const out = overlay({ "docs/modules.json": JSON.stringify(without) });
  ok(out.problems.some((p) => p.includes("shared/flows-rt-hub.js")), "removing a module's row fails");
}

{
  const rows = [
    { paths: ["a/*.js"], role: "r", domain: "tests" },
    { paths: ["a/b.js"], role: "r", domain: "tests" },
    { paths: ["a/b*.js"], role: "r", domain: "tests" },
    { paths: ["a/*.js"], role: "r", domain: "tests" },
  ];
  const files = new Set(["a/b.js", "a/bc.js", "a/z.js"]);
  const { best, dead, uncovered } = assign(rows, files);
  eq(best.get("a/b.js").row, 1, "an exact path beats every glob");
  eq(best.get("a/bc.js").row, 2, "the glob with more literal characters wins");
  eq(best.get("a/z.js").row, 0, "equal globs go to the earlier row");
  deep(dead, [], "no row is dead when each matches a file");
  deep(uncovered, [], "every file is covered");
  const part = assign([{ paths: ["a/b.js", "q/*.js"], role: "r", domain: "tests" }], new Set(["a/b.js", "a/c.js"]));
  deep(part.uncovered, ["a/c.js"], "an uncovered file is listed");
  eq(part.dead.length, 1, "a glob that matches nothing is dead");
  const reserved = assign([{ paths: ["a/b.js", "q/*.js"], role: "r", domain: "tests", optional: true }], new Set(["a/b.js", "a/c.js"]));
  deep(reserved.dead, [], "an optional row that matches nothing is reserved, not dead");
  deep(reserved.uncovered, ["a/c.js"], "an optional row covers only what it matches");
  const claimed = assign([{ paths: ["q/*.js"], role: "r", domain: "tests", optional: true }], new Set(["q/x.js"]));
  deep(claimed.dead, [], "an optional row that matches a file covers it");
  deep([...claimed.best.keys()], ["q/x.js"], "and the file is assigned to it");
  const strict = assign([{ paths: ["q/*.js"], role: "r", domain: "tests", optional: false }], new Set(["a/b.js"]));
  eq(strict.dead.length, 1, "only an optional of true reserves a glob; false or any other value leaves it dead");
}

{
  deep(exportsOf("export function a() {}\nexport async function b() {}\nexport const C = 1;\nexport class D {}\nexport { e, f as g };\nexport default x;\nconst h = 1;\n"), ["C", "D", "a", "b", "default", "e", "g"], "every export form is read");
  deep(exportsOf("const a = 1;\nfunction b() {}\n// export function c() {}\n"), [], "an unexported name and an indented mention are not exports");
}

{
  const globalsJson = JSON.parse(disk("docs/globals.json")).production;
  const para = handbook.match(/production globals are\s+deliberate:([\s\S]*?)The rail's browser/);
  ok(para, "docs/handbook.md states the allowlist where contracts.mjs reads it");
  const listed = [...para[1].matchAll(/`([A-Za-z_$][\w$]*)`/g)].map((m) => m[1]);
  deep(listed, globalsJson, "the allowlist paragraph lists exactly docs/globals.json, in order");
  eq(new Set(globalsJson).size, globalsJson.length, "no global is listed twice");
  const longest = Math.max(...handbook.split("\n").slice(handbook.split("\n").findIndex((l) => l.includes("<!-- gen:globals -->")), handbook.split("\n").findIndex((l) => l.includes("<!-- /gen:globals -->"))).map((l) => l.length));
  ok(longest <= 82, "the generated allowlist is wrapped");
}

{
  const rows = JSON.parse(disk("docs/modules.json"));
  const shown = rows.filter((r) => r.show);
  const table = disk("docs/file-map.md").split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Path"));
  eq(table.length, shown.length, "the file map has one line per row that carries a show cell");
  for (const r of rows) ok(!/\|/.test(r.role) && !(r.show && /\|/.test(r.show)), `row ${r.paths[0]} has no pipe in a cell`);
  for (const r of rows) eq(new Set(r.paths).size, r.paths.length, `row ${r.paths[0]} names no path twice`);
  const domains = new Set(DOMAINS.map(([d]) => d));
  for (const r of rows) ok(domains.has(r.domain) && r.role.endsWith("."), `row ${r.paths[0]} has a known domain and a sentence for a role`);
}

{
  const idx = real.index;
  const all = [...new Set([...tracked, ...GENERATED])];
  const modules = JSON.parse(disk("docs/modules.json")), { best } = assign(modules, new Set(all)), together = all.filter((f) => modules[best.get(f).row].together);
  for (const f of all) if (!together.includes(f)) ok(idx.includes(`| \`${f}\` |`), `the index lists ${f}`);
  const rows = idx.split("\n").filter((l) => l.startsWith("| `"));
  eq(rows.length, all.length - together.length, "the index lists every file once");
  ok(together.length > 0 && together.every((f) => /^assets\/data\/courses\/[\w-]+\/first\/[a-f0-9]{12}\b/.test(f)) && idx.includes(`| ${together.length} files |`), "and counts the pictures that are named by a hash in one line");
  ok(idx.includes("`shared/flows-rt-hub.js#RtHub`"), "an export is an anchor of the form file#symbol");
  const hubLine = idx.split("\n").find((l) => l.startsWith("| `assets/js/flows-fresh.js` |"));
  ok(/\| [^|]*\bflows-freshness\b[^|]*\|$/.test(hubLine), "the suites column names the suite that reaches assets/js/flows-fresh.js");
  const archLine = idx.split("\n").find((l) => l.startsWith("| `tests/architecture.mjs` |"));
  ok(archLine && archLine.includes("architecture"), "a suite file lists its own suite");
  ok(!/\*\*/.test(idx.split("\n").filter((l) => l.startsWith("| `")).join("\n")), "no ** cover leaks into a suites column");
  ok(!existsSync(path.join(ROOT, "map.md")), "the system map no longer sits at the repository root");
  ok(tracked.includes("docs/map-2026-10-05.md") && !tracked.includes("map.md"), "the frozen map is tracked under docs/ and map.md is not");
  ok(disk("docs/map-2026-10-05.md").startsWith("# anilkaya.org: system map"), "the frozen map keeps its title");
  ok(idx.includes("`docs/map-2026-10-05.md`"), "the index names the frozen map");
}

{
  const files = ["worker.js", "shared/a.js", "tests/lib/a.mjs", "docs/map-2026-10-05.md"];
  const lines = { "worker.js": 100, "shared/a.js": 10, "tests/lib/a.mjs": 5 };
  const lineCount = (f) => lines[f] ?? null;
  const text = [
    "see `worker.js:50` and worker.js:100",
    "range `shared/a.js:3-9` is fine, `shared/a.js:3-12` is not",
    "bare a.mjs:5 resolves by basename, a.mjs:6 is one past the end and allowed, a.mjs:7 is not",
    "`missing/file.js:4` names no file; version.txt:3 is not a path; `tests/lib/a.mjs:0` is not a line",
  ].join("\n");
  const r = auditText(text, { files, lineCount });
  eq(r.badFile.length, 1, "one reference names no file");
  eq(r.badLine.length, 3, "three references point past the end or before the start");
  eq(r.refs, 9, "the references counted");
  deep(r.badFile[0], { line: 4, ref: "`missing/file.js:4" }, "the missing file is reported with its line");
  const s = summarise([{ file: "x", ...r }, { file: "y", refs: 0, badFile: [], badLine: [] }]);
  eq(s.refs, 9, "the summary adds references");
  eq(s.stale, 4, "the summary adds stale references");
  ok(Math.abs(s.share - 4 / 9) < 1e-12, "the stale share is the ratio");
  eq(s.rows[1].stale, 0, "a document with no references is not stale");
  const resolve = makeResolver(["a/x.js", "b/x.js", "c/y.js"]);
  eq(resolve("c/y.js"), "c/y.js", "an exact path resolves");
  eq(resolve("y.js"), "c/y.js", "a unique basename resolves");
  eq(resolve("x.js"), null, "an ambiguous basename does not");
  eq(resolve("b/x.js"), "b/x.js", "a suffix disambiguates");
}

{
  const out = JSON.parse(execFileSync("node", ["scripts/map/audit.mjs", "--json", HANDBOOK, "docs/map-2026-10-05.md"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  ok(out.refs > 1000 && out.share >= 0 && out.share < 1, `the audit runs on the frozen map and reports a stale share (${(out.share * 100).toFixed(1)}% of ${out.refs} references)`);
  eq(out.details.length, 2, "the audit reports each document");
}

{
  const text = "<!-- gen:courses -->old<!-- /gen:courses -->";
  const out = replaceRegions(text, { courses: "NEW", globals: "", "suites-local": "", filemap: "", "suites-server": "" });
  eq(out.text, "<!-- gen:courses -->NEW<!-- /gen:courses -->", "a region's content is replaced and its markers kept");
  eq(out.problems.length, 4, "each missing region is reported");
}

const SHORT = { "AGENTS.md": { lines: 130, bytes: 10000 }, "CLAUDE.md": { lines: 40, bytes: 4000 } };
const PATHLIKE = /^[\w.@-]+(?:\/[\w.@-]+)*\/?$/;
const NAMES_A_FILE = /\.(?:md|m?js|css|html|json|toml|sql|ya?ml|py)$/;

export function shortProblems({ agentsText, claudeText, files, log }) {
  const out = [];
  for (const [name, text] of [["AGENTS.md", agentsText], ["CLAUDE.md", claudeText]]) {
    const lines = text.replace(/\n$/, "").split("\n").length;
    const bytes = Buffer.byteLength(text);
    if (lines > SHORT[name].lines) out.push(`${name} has ${lines} lines, over ${SHORT[name].lines}: move the detail to ${HANDBOOK}`);
    if (bytes > SHORT[name].bytes) out.push(`${name} has ${bytes} bytes, over ${SHORT[name].bytes}: move the detail to ${HANDBOOK}`);
    const resolve = makeResolver(files);
    for (const [, token] of text.matchAll(/`([^`\n]+)`/g)) {
      if (!PATHLIKE.test(token) || /^(?:claude|origin)\//.test(token) || !(token.includes("/") || NAMES_A_FILE.test(token))) continue;
      const found = token.endsWith("/") ? files.some((f) => f.startsWith(token)) : resolve(token) !== null;
      if (!found) out.push(`${name} names ${token}, which is not in the repository`);
    }
  }
  if (!claudeText.startsWith("@AGENTS.md\n")) out.push("CLAUDE.md does not open by importing AGENTS.md");
  const day = (/^### In flight, (\d{4}-\d{2}-\d{2})$/m.exec(agentsText) || [])[1];
  if (!day) out.push("AGENTS.md has no dated list of the work in flight");
  else if (day < log[0].day) out.push(`AGENTS.md lists the work in flight as of ${day}, before the newest release of ${log[0].day}: read the list again and date it`);
  return out;
}

{
  const log = parseLog(disk("docs/releases.md"));
  const files = [...new Set([...tracked, ...GENERATED])];
  const now = { agentsText: agents, claudeText: disk("CLAUDE.md"), files, log };
  deep(shortProblems(now), [], "AGENTS.md and CLAUDE.md are short, name only what exists and are as new as the newest release");
  ok(agents.includes(`**${RELEASE}**`), "AGENTS.md opens the state with the release the site says it is");
  const planted = [
    ["a long AGENTS.md", { agentsText: agents + "one more line\n".repeat(130) }],
    ["a heavy AGENTS.md", { agentsText: agents + "x".repeat(10000) + "\n" }],
    ["a long CLAUDE.md", { claudeText: now.claudeText + "one more line\n".repeat(40) }],
    ["a CLAUDE.md that does not import AGENTS.md", { claudeText: now.claudeText.replace("@AGENTS.md\n", "") }],
    ["a document that is gone", { agentsText: agents.replace("`docs/surface.md`", "`docs/surfaces.md`") }],
    ["a script that is gone", { agentsText: agents.replace("`scripts/build-flows-glass.mjs`", "`scripts/build-flows-glas.mjs`") }],
    ["a folder that is gone", { agentsText: agents.replace("`schema.sql`, `migrations/`", "`schema.sql`, `migration/`") }],
    ["work in flight older than the newest release", { log: [{ ...log[0], day: "2099-01-01" }, ...log.slice(1)] }],
    ["no list of the work in flight", { agentsText: agents.replace(/^### In flight, .*$/m, "### In flight") }],
  ];
  for (const [label, edit] of planted) {
    const world = { ...now, ...edit };
    ok(world.agentsText !== now.agentsText || world.claudeText !== now.claudeText || world.log !== now.log, `${label}: the edit changed something`);
    ok(shortProblems(world).length > 0, `PLANTED WRONG STATE FAILS: ${label}`);
  }
}

const ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log(`✓ docs: ${checks} assertions - the generated parts of AGENTS.md, the handbook, the file map and the index equal the generator, AGENTS.md and CLAUDE.md are short and current, every tracked file has a row, ${real.modules.length} rows, the reference audit, in ${Math.round(ms)} ms`);
