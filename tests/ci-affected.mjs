import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { selectAffected, changedFiles, describeSelection, FULL_PATTERNS, SHARED_SHEETS, VERSION_SUITES, versionOnlyDiff, versionOnlyFile, versionNormal } from "./lib/affected.mjs";
import { parseArgs, chooseSuites, UsageError } from "./run.mjs";
import { designShell, deskPage, marketPage, watchPage } from "../shared/flows-pages.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const root = realpathSync(mkdtempSync(path.join(tmpdir(), "ci-affected-")));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
const files = {
  "shared/leaf.js": "export const leaf = 1;\n",
  "shared/mid.js": "import { leaf } from './leaf.js';\nexport const mid = leaf;\n",
  "shared/lazy.js": "export const lazy = 1;\n",
  "shared/lone.js": "export const lone = 1;\n",
  "tests/s1.mjs": "import { mid } from '../shared/mid.js';\nconsole.log(mid);\n",
  "tests/s2.mjs": "const m = await import('../shared/lazy.js');\nconsole.log(m);\n",
  "tests/s3.mjs": "console.log('pages');\n",
  "tests/f.mjs": "console.log('fast');\n",
  "pages/a.html": "<p>a</p>\n",
  "assets/css/flows-lux.css": "a{}\n",
  "docs/stray.txt": "x\n",
};
for (let i = 4; i <= 9; i++) files[`tests/s${i}.mjs`] = `console.log(${i});\n`;
for (const [f, text] of Object.entries(files)) {
  mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
  writeFileSync(path.join(root, f), text);
}
const suite = (name, extra = {}) => ({ name, group: "shard", command: `node ${name}.mjs`, covers: [], ...extra });
const suites = [
  suite("f", { group: "fast" }), suite("s1"), suite("s2"), suite("s3", { covers: ["pages/*.html", "assets/css/*.css"] }),
  ...[4, 5, 6, 7, 8, 9].map((i) => suite(`s${i}`)),
];
const tracked = Object.keys(files);
const pick = (changed, extra = {}) => selectAffected({ root, suites, changed, tracked, ...extra });
const names = (sel) => [...sel.names].sort();

deep(names(pick(["shared/leaf.js"])), ["f", "s1"], "a leaf selects its transitive dependant and the fast group");
deep(names(pick(["shared/mid.js"])), ["f", "s1"], "a middle module selects its dependant");
deep(names(pick(["shared/lazy.js"])), ["f", "s2"], "a literal dynamic import is followed");
deep(names(pick(["pages/a.html"])), ["f", "s3"], "a covers glob selects its suite");
deep(names(pick(["shared/leaf.js", "pages/a.html"])), ["f", "s1", "s3"], "two changes select the union");
deep(names(pick(["tests/s4.mjs"])), ["f", "s4"], "a suite's own script selects it");
deep(names(pick(["tests/suites/s5.json"])), ["f", "s5"], "a registry file selects its suite");

for (const [file, what] of [
  ["shared/lone.js", "an unmapped module"],
  ["docs/stray.txt", "an unmapped document"],
  ["tests/run.mjs", "the runner"],
  ["tests/lib/anything.mjs", "a test helper"],
  ["tests/package-lock.json", "the lockfile"],
  [".github/workflows/regression.yml", "a workflow"],
  ["wrangler.toml", "the Worker configuration"],
  ["worker.js", "the Worker"],
  ["shared/gone.js", "a deleted file"],
]) {
  const sel = pick([file]);
  ok(sel.full === true && sel.names === null && sel.reason, `${what} selects everything`);
  ok(pick(["shared/leaf.js", file]).full, `${what} among other changes still selects everything`);
}
ok(pick([]).full, "an empty diff selects everything");
ok(pick(null).full, "an unreadable diff selects everything");
ok(pick(["shared/leaf.js"], { fanOut: 0.05 }).full, "a change reaching most suites selects everything");
ok(!pick(["shared/leaf.js"], { fanOut: 1 }).full, "with the fan-out limit lifted the same change selects the suites it reaches, for a local run before a push");
ok(pick(["tests/lib/x.mjs"], { fanOut: 1 }).full, "a file shared by every suite still selects everything, whatever the limit");
ok(FULL_PATTERNS.every((p) => p instanceof RegExp), "the fallback table is patterns");

const noCovers = pick(["pages/a.html"], { honourCovers: false });
ok(noCovers.full === true, "mutant: a selector that ignores covers cannot place the file, so it is not the covers-aware answer");
ok(!noCovers.names, "mutant: a selector that ignores covers never reports s3");
const noClosure = pick(["shared/leaf.js"], { transitive: false });
ok(noClosure.full === true, "mutant: a selector that ignores transitive imports cannot place the leaf");
ok(!noClosure.names, "mutant: a selector that ignores transitive imports never reports s1");
ok(pick(["shared/lazy.js"], { transitive: false }).full, "mutant: no import walk cannot find a dynamic import");

deep(describeSelection(pick(["shared/leaf.js"]), suites), ["partial: 2 of 10 suites", "f", "s1"], "the list prints the selection");
ok(describeSelection(pick(["worker.js"]), suites)[0].startsWith("full: "), "the list prints the fallback and its reason");

const vcs = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
vcs("init", "-q", "-b", "main");
vcs("config", "user.email", "t@example.test");
vcs("config", "user.name", "t");
vcs("add", "-A");
vcs("commit", "-qm", "base");
const base = vcs("rev-parse", "HEAD").trim();
writeFileSync(path.join(root, "shared/leaf.js"), "export const leaf = 2;\n");
vcs("commit", "-qam", "change");
deep(changedFiles(root, base), ["shared/leaf.js"], "a diff against the base names the changed file");
writeFileSync(path.join(root, "shared/lone.js"), "export const lone = 2;\n");
writeFileSync(path.join(root, "shared/fresh.js"), "export const fresh = 1;\n");
deep(changedFiles(root, base, undefined, { worktree: true }).sort(), ["shared/fresh.js", "shared/leaf.js", "shared/lone.js"], "with the working tree read, an uncommitted edit and an untracked file are named beside the committed change");
ok(changedFiles(root, base, undefined, { worktree: true }).length === 3 && changedFiles(root, base).length === 1, "without it only the commit is named");
ok(changedFiles(root, "--output=x", undefined, { worktree: true }) === null, "a flag-shaped base is refused with the working tree read too");
writeFileSync(path.join(root, "pages/a.html"), '<link href="a.css?v=9">\n');
ok(versionOnlyFile(root, base, "pages/a.html", undefined, { worktree: true }) === false, "mutant: a file already changed for real is not version-only just because its tokens moved again");
vcs("checkout", "--", "pages/a.html", "shared/lone.js");
rmSync(path.join(root, "shared/fresh.js"));
ok(changedFiles(root, "no-such-ref") === null, "an unknown base is null, which selects everything");
ok(changedFiles(root, "--output=x") === null, "a flag-shaped base is refused");
ok(changedFiles(root, base, () => { throw new Error("boom"); }) === null, "a failing diff is null");

const o = parseArgs(["--affected", "origin/main", "--shard", "2/6"]);
ok(o.affected === "origin/main" && o.shard.index === 2, "--affected combines with --shard");
ok(parseArgs(["--affected", "x", "--affected-list", "--affected-reach"]).affectedReach === true, "--affected-reach rides --affected-list");
for (const bad of [["--affected-list"], ["--affected"], ["--affected", "--bail"], ["--affected", "x", "--only", "a"], ["--affected", "x", "--affected-reach"], ["--affected-reach"]]) {
  assert.throws(() => parseArgs(bad), UsageError);
  checks++;
}
const set = new Set(["f", "s1"]);
deep(chooseSuites(suites, parseArgs(["--affected", "x"]), set).map((s) => s.name), ["f", "s1"], "the selection filters the whole set");
deep(chooseSuites(suites, parseArgs(["--group", "fast", "--affected", "x"]), set).map((s) => s.name), ["f"], "the fast group is kept whole");
deep(chooseSuites(suites, parseArgs(["--group", "shard", "--affected", "x"]), new Set(["f"])).map((s) => s.name), [], "a shard with nothing affected runs nothing");
deep(chooseSuites(suites, parseArgs(["--affected", "x"]), null).length, suites.length, "a full fallback keeps every suite");

const diffOf = (a, b) => [...a.map((x) => "-" + x), ...b.map((x) => "+" + x)].join("\n");
ok(versionOnlyDiff(diffOf(['<link href="/assets/css/a.css?v=523">', '<script src="/assets/js/b.js?v=523"></script>'], ['<link href="/assets/css/a.css?v=524">', '<script src="/assets/js/b.js?v=524"></script>'])), "a diff that moves only ?v= tokens is a version diff");
ok(versionOnlyDiff(diffOf(['const ASSET_VERSION = "523";'], ['const ASSET_VERSION = "524";'])), "so is the asset version constant");
ok(versionOnlyDiff(diffOf(['export const RELEASE = "2.60.0";'], ['export const RELEASE = "2.61.0";'])), "so is the release constant");
ok(versionOnlyDiff(diffOf(['<main data-asset-version="523">'], ['<main data-asset-version="524">'])), "so is the shell's data attribute");
ok(!versionOnlyDiff(diffOf(['<link href="a.css?v=523">'], ['<link href="b.css?v=524">'])), "a token move that also renames the file is a real change");
ok(!versionOnlyDiff(diffOf(['<link href="a.css?v=523">', "<p>x</p>"], ['<link href="a.css?v=524">', "<p>y</p>"])), "a diff with a real line beside the tokens is a real change");
ok(!versionOnlyDiff(diffOf(['<link href="a.css?v=523">'], ['<link href="a.css?v=524">', "<p>new</p>"])), "an added line is a real change");
ok(!versionOnlyDiff(diffOf(["a", "b"], ["b", "a"])), "a reordering with no token change is not a version diff");
ok(!versionOnlyDiff(""), "an empty diff is not a version diff");
ok(versionNormal("x?v=1 y?v=22") === "x?v=# y?v=#", "every token on a line is normalised");

writeFileSync(path.join(root, "pages/a.html"), '<link href="a.css?v=1">\n');
vcs("commit", "-qam", "tokened");
const tokenBase = vcs("rev-parse", "HEAD").trim();
writeFileSync(path.join(root, "pages/a.html"), '<link href="a.css?v=2">\n');
vcs("commit", "-qam", "bumped");
ok(versionOnlyFile(root, tokenBase, "pages/a.html"), "a committed token bump is version-only through git");
ok(!versionOnlyFile(root, tokenBase, "shared/leaf.js"), "a file that did not change is not");
ok(!versionOnlyFile(root, "no-such-ref", "pages/a.html"), "an unknown base is not");
ok(!versionOnlyFile(root, "--output=x", "pages/a.html"), "a flag-shaped base is not");
ok(versionOnlyFile(root, tokenBase, "assets/version.txt"), "the version file is always version-only");
ok(!versionOnlyFile(root, tokenBase, "pages/a.html", () => { throw new Error("boom"); }), "a failing diff is not");
const bump = selectAffected({ root, suites: [...suites, suite("contracts"), suite("flows-features"), suite("flows-pos-route"), suite("flows-release"), suite("flows-public")], changed: ["pages/a.html"], tracked, versionOnly: () => true });
deep([...bump.names].sort(), ["contracts", "f", "flows-features", "flows-pos-route", "flows-public", "flows-release"], "a version-only file selects the versioning suites and the fast group, not the suites that cover it");
ok(VERSION_SUITES.includes("contracts"), "the versioning suites include the contract");
const mixed = selectAffected({ root, suites, changed: ["pages/a.html", "shared/leaf.js"], tracked, versionOnly: (f) => f === "pages/a.html" });
deep(names(mixed), ["f", "s1"], "a version-only file beside a real change leaves the real change's suites alone");
ok(!selectAffected({ root, suites, changed: ["worker.js"], tracked, versionOnly: () => true }).names, "a shared file stays full whatever its diff");

ok(pick(["assets/css/flows-lux.css"]).full, "a sheet every page loads selects every suite, though one suite names it");
deep(names(pick(["assets/css/flows-lux.css"], { versionOnly: () => true })), ["f"], "a shared sheet that only took a new number runs the versioning suites, not everything");
deep(names(pick(["assets/css/flows-lux.css"], { sheets: [] })), ["f", "s3"], "mutant: without the table of shared sheets only the suite that names the sheet runs");
const sheetsOf = (page) => [...designShell(page({ username: "sy" }), true).matchAll(/<link rel="stylesheet" href="\/(assets\/css\/[a-z0-9-]+\.css)\?v=/g)].map((m) => m[1]);
const loads = [deskPage, marketPage, watchPage].map(sheetsOf), common = loads[0].filter((s) => loads.every((l) => l.includes(s)));
ok(common.includes("assets/css/base.css") && common.includes("assets/css/flows-lux.css"), "the pages built here carry the shared sheets");
deep(common.filter((s) => !SHARED_SHEETS.some((p) => p.test(s))), [], "every sheet that every page loads is in the table");

console.log(`ci-affected: ${checks} checks`);
