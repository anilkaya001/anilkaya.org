import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RELEASE, RELEASE_KINDS, nextRelease, parseLog, logProblems } from "../shared/flows-release.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEAF = path.join(ROOT, "shared/flows-release.js");
const LOG = path.join(ROOT, "docs/releases.md");
const [kind, ...rest] = process.argv.slice(2);
const title = rest.join(" ").trim();

if (kind === "--check") {
  const problems = logProblems(parseLog(fs.readFileSync(LOG, "utf8")));
  console.log(problems.length ? "release: " + problems.join("; ") : "release: " + RELEASE + ", log in order");
  process.exit(problems.length ? 1 : 0);
}
if (!Object.hasOwn(RELEASE_KINDS, kind) || !title || /[\n\r]/.test(title)) {
  console.error('usage: node scripts/release.mjs <feature|performance> "<one line saying what a reader gets>"\n       node scripts/release.mjs --check');
  process.exit(2);
}
const next = nextRelease(RELEASE, kind);
const day = process.env.RELEASE_DAY || new Date().toISOString().slice(0, 10);
const leaf = fs.readFileSync(LEAF, "utf8");
const line = `export const RELEASE = "${RELEASE}";`;
if (leaf.split(line).length !== 2) { console.error("release: the leaf does not hold the current number once"); process.exit(1); }
const log = fs.readFileSync(LOG, "utf8");
const at = log.indexOf("\n## ");
if (at < 0) { console.error("release: the log has no entry to write above"); process.exit(1); }
fs.writeFileSync(LEAF, leaf.replace(line, `export const RELEASE = "${next}";`));
fs.writeFileSync(LOG, log.slice(0, at + 1) + `## ${next} · ${day} · ${kind} · ${title}\n` + log.slice(at + 1));
console.log(`release: ${RELEASE} -> ${next} (${kind})`);
