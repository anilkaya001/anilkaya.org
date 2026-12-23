import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BIG = { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 29 };
export const OURS = Object.freeze([
  /^assets\/css\/pages\//, /\.bundle\.js$/, /^docs\/(?:index|file-map|releases|handoff|work|harness)\.(?:md|json)$/, /^AGENTS\.md$/, /^CLAUDE\.md$/,
  /^shared\/flows-release\.js$/, /^assets\/(?:fonts-)?version\.txt$/, /^\.claude\//,
]);

const BEHIND = 5;

export const settledByMain = (file) => OURS.some((r) => r.test(file));
export const heldByMain = (file) => /^tests\/(?:suites\/|fixtures-(?:define-pages|flows-weight|pos-off-pages|pages-render-baseline|flows-sheets)\.json$)/.test(file);

export function sameVersions(text, from, to) {
  if (!from || from === to) return text;
  return text.replaceAll(new RegExp(`\\?v=${from}(?!\\d)`, "g"), `?v=${to}`)
    .replaceAll(`data-asset-version="${from}"`, `data-asset-version="${to}"`)
    .replaceAll(new RegExp(`(ASSET_VERSION\\s*=\\s*")${from}"`, "g"), `$1${to}"`);
}

export function sameRegions(text, main) {
  return text.replace(/<!-- gen:([\w-]+) -->[\s\S]*?<!-- \/gen:\1 -->/g, (whole, name) => {
    const theirs = new RegExp(`<!-- gen:${name} -->[\\s\\S]*?<!-- /gen:${name} -->`).exec(main);
    return theirs ? theirs[0] : whole;
  });
}

export function mergeRows(base, main, copy) {
  const key = (row) => row.paths[0], index = (rows) => new Map(rows.map((r) => [key(r), r])), said = JSON.stringify;
  const b = index(base), m = index(main), c = index(copy), clashes = [], out = [];
  for (const row of main) {
    const k = key(row), was = b.get(k), theirs = c.get(k);
    if (theirs && said(theirs) !== said(row) && (!was || said(theirs) !== said(was))) {
      if (was && said(row) === said(was)) { out.push(theirs); continue; }
      clashes.push(k);
      out.push({ ...row, paths: [...new Set([...row.paths, ...theirs.paths])] });
      continue;
    }
    if (was && !theirs && said(row) === said(was)) continue;
    out.push(row);
  }
  for (const row of copy) if (!m.has(key(row)) && !b.has(key(row))) out.push(row);
  return { rows: out, clashes };
}

export function hunksOf(diff) {
  const out = [];
  let now = null;
  for (const line of diff.split("\n")) {
    const head = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/.exec(line);
    if (head) { now = { at: Number(head[1]), length: head[2] === undefined ? 1 : Number(head[2]), lines: [] }; out.push(now); continue; }
    if (now && line.startsWith("+")) now.lines.push(line.slice(1));
  }
  return out.flatMap((h) => (h.length === h.lines.length ? h.lines.map((text, i) => ({ at: h.at + i, length: 1, lines: [text] })) : [h]));
}

export const lossesOf = (hunks) => hunks.filter((h) => h.length > 0 && !h.lines.length);

export function carried(base, toCopy, toOlder) {
  const said = (h) => `${h.at},${h.length}:${h.lines.join("\n")}`, old = new Set(toOlder.map(said)), lines = base.split("\n");
  const same = toCopy.filter((h) => old.has(said(h))).sort((x, y) => y.at - x.at);
  for (const h of same) lines.splice(h.length ? h.at - 1 : h.at, h.length, ...h.lines);
  return { text: lines.join("\n"), count: same.length };
}

export const olderStates = (named, line) => (named ? named.split(",") : line.slice(1, 1 + BEHIND));

export const nearest = (list) => list.reduce((best, x) => (!best || x.lines < best.lines ? x : best), null);

const git = (...args) => execFileSync("git", args, BIG).trim();
const show = (tree, file) => { const r = spawnSync("git", ["show", `${tree}:${file}`], BIG); return r.status === 0 ? r.stdout : null; };
const tree = (ref) => new Map(git("ls-tree", "-r", ref).split("\n").map((l) => { const [meta, file] = l.split("\t"), [mode, , sha] = meta.split(" "); return [file, { mode, sha }]; }));

function findBase(copy, onto) {
  const rows = git("log", "--first-parent", "--format=%H", "-n", "60", onto).split("\n");
  return nearest(rows.map((sha) => {
    const text = git("diff", "--shortstat", sha, copy, "--", ".", ":(exclude)assets/css/pages", ":(exclude)docs", ":(exclude)*.bundle.js", ":(exclude)assets/data");
    return { sha, lines: [...text.matchAll(/(\d+) (?:insertion|deletion)/g)].reduce((n, m) => n + Number(m[1]), 0) };
  }));
}

function rewrite(ref, changes, parent) {
  const index = path.join(os.tmpdir(), `join-${process.pid}.index`), env = { ...process.env, GIT_INDEX_FILE: index };
  execFileSync("git", ["read-tree", ref], { ...BIG, env });
  const lines = [];
  for (const [file, value] of changes) {
    if (value === null) { lines.push(`0 ${"0".repeat(40)}\t${file}`); continue; }
    const sha = value.sha || execFileSync("git", ["hash-object", "-w", "--stdin"], { ...BIG, input: value.text }).trim();
    lines.push(`${value.mode} ${sha}\t${file}`);
  }
  execFileSync("git", ["update-index", "--index-info"], { ...BIG, env, input: `${lines.join("\n")}\n` });
  const made = execFileSync("git", ["write-tree"], { ...BIG, env }).trim();
  rmSync(index, { force: true });
  return git("commit-tree", made, ...(parent ? ["-p", parent] : []), "-m", "join: a tree with the versions of main");
}

function alike(ref, main, mainTree, version) {
  const own = tree(ref), changes = new Map(), from = (show(ref, "assets/version.txt") || "").trim();
  for (const [file, at] of own) {
    const theirs = mainTree.get(file);
    if (theirs && theirs.sha === at.sha) continue;
    if (settledByMain(file)) { changes.set(file, theirs || null); continue; }
    if (theirs && heldByMain(file)) { changes.set(file, theirs); continue; }
    if (!/\.(?:html|css|js|md)$/.test(file)) continue;
    const text = show(ref, file);
    let next = sameVersions(text, from, version);
    if (theirs && /<!-- gen:/.test(next)) next = sameRegions(next, show(main, file) || "");
    if (next !== text) changes.set(file, { mode: at.mode, text: next });
  }
  for (const [file, at] of mainTree) if (settledByMain(file) && !own.has(file)) changes.set(file, at);
  return rewrite(ref, changes);
}

function withoutOldState(b, c, older) {
  const bt = tree(b), ct = tree(c), ot = tree(older), changes = new Map();
  let hunks = 0;
  for (const file of new Set([...bt.keys(), ...ct.keys()])) {
    const x = bt.get(file), y = ct.get(file), z = ot.get(file);
    if ((x && x.sha) === (y && y.sha)) continue;
    if ((y && y.sha) === (z && z.sha)) { changes.set(file, y || null); hunks++; continue; }
    if (!x || !y || !z || !/\.(?:m?js|css|html|md|json|svg)$/.test(file)) continue;
    const diff = (to) => hunksOf(git("diff", "-U0", "--no-color", x.sha, to));
    const got = carried(show(b, file), diff(y.sha), diff(z.sha));
    if (got.count) { changes.set(file, { mode: x.mode, text: got.text }); hunks += got.count; }
  }
  return { ref: changes.size ? rewrite(b, changes) : b, files: changes.size, hunks };
}

function main() {
  const args = process.argv.slice(2), take = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const onto = git("rev-parse", take("--onto") || "origin/main"), named = take("--base"), named2 = take("--older"), branch = take("--branch"), folder = take("--dir"), copy = git("rev-parse", `${args[0]}^{commit}`);
  const base = named ? { sha: git("rev-parse", named), lines: null } : findBase(copy, onto);
  console.log(`base ${git("log", "-1", "--format=%h %s", base.sha).slice(0, 110)}${base.lines === null ? "" : `, ${base.lines} lines from the copy`}`);
  const version = show(onto, "assets/version.txt").trim(), mainTree = tree(onto);
  const c = alike(copy, onto, mainTree, version), olders = olderStates(named2, git("rev-list", "--first-parent", "-n", "20", base.sha).split("\n"));
  let b = alike(base.sha, onto, mainTree, version);
  for (const older of olders) {
    const clean = withoutOldState(b, c, alike(older, onto, mainTree, version));
    b = clean.ref;
    if (clean.files) console.log(`${clean.hunks} place(s) in ${clean.files} file(s) only carry the state of ${git("log", "-1", "--format=%h", older)}: main's stay`);
  }
  const r = spawnSync("git", ["merge-tree", "--write-tree", "--name-only", "--no-messages", `--merge-base=${b}`, onto, c], BIG);
  if (r.status > 1) { console.error(r.stderr.slice(0, 1200)); process.exitCode = 1; return; }
  const [made, ...rest] = r.stdout.trim().split("\n"), clashing = [...new Set(rest.filter(Boolean))], settled = new Map();
  if (clashing.includes("docs/modules.json")) {
    const rows = (ref) => JSON.parse(show(ref, "docs/modules.json")), merged = mergeRows(rows(b), rows(onto), rows(c));
    settled.set("docs/modules.json", { mode: "100644", text: `[\n${merged.rows.map((row) => `  ${JSON.stringify(row)}`).join(",\n")}\n]\n` });
    if (merged.clashes.length) console.log(`docs/modules.json: read these rows again, both sides changed them: ${merged.clashes.join(", ")}`);
  }
  const done = settled.size ? git("rev-parse", `${rewrite(made, settled)}^{tree}`) : made;
  const left = clashing.filter((f) => !settled.has(f)), files = git("diff", "--name-status", onto, done).split("\n").filter(Boolean);
  const count = (letter) => files.filter((l) => l.startsWith(letter)).length, where = new Map();
  for (const l of files) { const top = l.split("\t").pop().split("/").slice(0, 2).join("/"); where.set(top, (where.get(top) || 0) + 1); }
  console.log(`against main: ${count("A")} new, ${count("M")} changed, ${count("D")} deleted: ${[...where].sort((x, y) => y[1] - x[1]).slice(0, 10).map(([k, n]) => `${k} ${n}`).join(", ")}`);
  if (count("D")) console.log(`deleted: ${files.filter((l) => l.startsWith("D")).map((l) => l.split("\t")[1]).slice(0, 12).join(", ")}`);
  const lost = files.filter((l) => l.startsWith("M")).map((l) => l.split("\t")[1]).filter((f) => !settledByMain(f) && !left.includes(f) && /\.(?:m?js|css|html|sql)$/.test(f))
    .flatMap((f) => lossesOf(hunksOf(git("diff", "-U0", "--no-color", `${onto}:${f}`, `${done}:${f}`))).map((h) => `${f}:${h.at}${h.length > 1 ? `+${h.length - 1}` : ""}`));
  if (lost.length) console.log(`${lost.length} place(s) only take lines of main away, read each on main: ${lost.slice(0, 30).join(", ")}`);
  console.log(left.length ? `${left.length} file(s) to settle by hand: ${left.slice(0, 40).join(", ")}` : "nothing to settle by hand");
  if (!branch) { console.log(`tree ${done}`); return; }
  const at = folder ? path.resolve(folder) : ROOT;
  if (folder && !existsSync(at)) git("worktree", "add", "-q", "-B", branch, at, onto); else execFileSync("git", ["switch", "-q", "-C", branch, onto], { ...BIG, cwd: at });
  execFileSync("git", ["read-tree", "-m", "-u", onto, done], { ...BIG, cwd: at });
  console.log(`on ${branch} in ${at}; next: settle the files, then node scripts/dev/regen.mjs --all`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
