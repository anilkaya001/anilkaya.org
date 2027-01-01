import { execFileSync } from "node:child_process";
import path from "node:path";
import { globMatches, scanSuite, trackedFiles } from "./suite-registry.mjs";

export const FULL_PATTERNS = [
  /^tests\/run\.mjs$/,
  /^tests\/lib\//,
  /^tests\/package(?:-lock)?\.json$/,
  /^\.github\//,
  /^wrangler[^/]*\.toml$/,
  /^worker\.js$/,
  /^\.assetsignore$/,
  /^_headers$/,
];
export const SHARED_SHEETS = [/^assets\/fonts\//, /^assets\/css\/(?:base|flows|flows-d2|flows-g2|flows-glass|flows-lux|flows-lux-glass)\.css$/];
export const FAN_OUT_LIMIT = 0.4;
const gitText = (run, root, args) => run("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
const safeBase = (base) => typeof base === "string" && base.length > 0 && !base.startsWith("-");

export const VERSION_SUITES = Object.freeze(["contracts", "flows-features", "flows-pos-route", "flows-release", "flows-public"]);
export const VERSION_FILES = Object.freeze(["assets/version.txt"]);
const VERSION_TOKENS = [[/\?v=\d+/g, "?v=#"], [/(data-asset-version=\\?")\d+/g, "$1#"], [/(ASSET_VERSION\s*=\s*\\?"?)\d+/g, "$1#"], [/(RELEASE\s*=\s*\\?")\d+\.\d+\.\d+/g, "$1#"]];
export const versionNormal = (line) => VERSION_TOKENS.reduce((text, [re, to]) => text.replace(re, to), line);

export function versionOnlyDiff(diff) {
  const removed = [];
  const added = [];
  for (const line of String(diff).split("\n")) {
    if (line.startsWith("---") || line.startsWith("+++")) continue;
    if (line[0] === "-") removed.push(line.slice(1));
    else if (line[0] === "+") added.push(line.slice(1));
  }
  if (!removed.length || removed.length !== added.length) return false;
  if ([...removed].sort().join("\n") === [...added].sort().join("\n")) return false;
  const a = removed.map(versionNormal).sort();
  const b = added.map(versionNormal).sort();
  return a.every((line, i) => line === b[i]);
}

export function versionOnlyFile(root, base, file, run = execFileSync, { worktree = false } = {}) {
  if (!safeBase(base)) return false;
  if (VERSION_FILES.includes(file)) return true;
  try {
    const from = worktree ? gitText(run, root, ["merge-base", base, "HEAD"]).trim() : null;
    const range = worktree ? from : `${base}...HEAD`;
    return versionOnlyDiff(gitText(run, root, ["diff", "-U0", "--no-color", range, "--", file]));
  } catch {
    return false;
  }
}

const SUITE_FILE = /^tests\/suites\/([^/]+)\.json$/;

export function changedFiles(root, base, run = execFileSync, { worktree = false } = {}) {
  if (!safeBase(base)) return null;
  try {
    if (!worktree) return gitText(run, root, ["diff", "--name-only", "-z", `${base}...HEAD`]).split("\0").filter(Boolean);
    const fork = gitText(run, root, ["merge-base", base, "HEAD"]).trim();
    const tracked = gitText(run, root, ["diff", "--name-only", "-z", fork]).split("\0").filter(Boolean);
    const fresh = gitText(run, root, ["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
    return [...new Set([...tracked, ...fresh])];
  } catch {
    return null;
  }
}

export function mapSuites(root, suites, tracked) {
  return suites.map((s) => {
    const got = scanSuite(root, s, s.command, tracked);
    return { name: s.name, group: s.group || "shard", files: got.scan.files, covers: Array.isArray(s.covers) ? s.covers : [] };
  });
}

const full = (reason) => ({ full: true, reason, names: null });

export function selectAffected({ root, suites, changed, tracked = trackedFiles(root), patterns = FULL_PATTERNS, sheets = SHARED_SHEETS, fanOut = FAN_OUT_LIMIT, honourCovers = true, transitive = true, versionOnly = () => false }) {
  if (!Array.isArray(changed)) return full("the changed files could not be read");
  if (!changed.length) return full("no changed file was found");
  const map = mapSuites(root, suites, tracked);
  if (!transitive) for (const m of map) m.files = new Set([...m.files].filter((f) => /^tests\/[^/]+\.mjs$/.test(f)));
  const names = new Set(map.filter((m) => m.group === "fast").map((m) => m.name));
  const known = new Set(map.map((m) => m.name));
  for (const f of changed) {
    if (patterns.some((p) => p.test(f))) return full(`${f} is shared by every suite`);
    if (versionOnly(f)) {
      for (const name of VERSION_SUITES) if (known.has(name)) names.add(name);
      continue;
    }
    if (sheets.some((p) => p.test(f))) return full(`${f} is loaded by every page`);
    const own = SUITE_FILE.exec(f);
    const hits = map.filter((m) => m.files.has(f) || (honourCovers && m.covers.some((c) => globMatches(c, f))));
    if (own && known.has(own[1])) hits.push(map.find((m) => m.name === own[1]));
    if (!hits.length) return full(`${f} maps to no suite`);
    if (hits.length > fanOut * map.length) return full(`${f} reaches ${hits.length} of ${map.length} suites`);
    for (const h of hits) names.add(h.name);
  }
  return { full: false, reason: null, names };
}

export function describeSelection(sel, suites) {
  if (sel.full) return [`full: ${sel.reason}`];
  const picked = suites.filter((s) => sel.names.has(s.name)).map((s) => s.name);
  return [`partial: ${picked.length} of ${suites.length} suites`, ...picked];
}

export const rootOf = (dir) => path.resolve(dir, "..");
